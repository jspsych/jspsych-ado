import { cpSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Config } from "@docusaurus/types";
import { defineJspsychConfig } from "@jspsych/docusaurus-preset";
import { themes } from "prism-react-renderer";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { version } from "../package.json";

// The demos and the library that they load, served as they are in the repository.
for (const folder of ["core", "demos", "src"])
  cpSync(`${__dirname}/../${folder}`, `${__dirname}/static/${folder}`, { recursive: true });
// The style sheet and the fonts of the formulas.
const katex = dirname(require.resolve("katex/dist/katex.min.css"));
for (const part of ["katex.min.css", "fonts"])
  cpSync(`${katex}/${part}`, `${__dirname}/static/katex/${part}`, { recursive: true });

/** Browsers that translate a page would translate the formulas, too: I(d) becomes an identity card in German. */
const keepFormulas = () =>
  function keep(node: any) {
    if (node.properties?.className?.includes("katex")) node.properties.translate = "no";
    node.children?.forEach(keep);
  };

const read = (path: string) => readFileSync(`${__dirname}/../${path}`, "utf8");
// The cache on the disk would keep showing the old text after a change in a file that is read like this.
process.env.DOCUSAURUS_NO_PERSISTENT_CACHE = "true";
const github = "https://github.com/jspsych/jspsych-ado";
const baseUrl = "/jspsych-ado/";

// The code colors of the other sites of the family, except for those that are too pale to read.
const readable: Record<string, string> = {
  "#999988": "#5e6561",
  "#36acaa": "#007077",
  "#00a4db": "#006ba1",
  "#d73a49": "#c42a3a",
  "#e3116c": "#c40d5c",
  "rgb(98, 114, 164)": "#97a4cc",
  "rgb(189, 147, 249)": "#c199f9",
};
const codeTheme = (theme: object) =>
  JSON.parse(
    JSON.stringify(theme).replace(/#\w{6}|rgb\(.+?\)/g, (color) => readable[color] ?? color),
  );

const config: Config = defineJspsychConfig({
  title: "jspsych-ado",
  tagline: "Adaptive experiments that run entirely in the browser",
  url: "https://jspsych.github.io",
  baseUrl,
  organizationName: "jspsych",
  projectName: "jspsych-ado",
  githubUrl: github,
  favicon: "img/mark.svg",
  customCss: "./src/site.css",
  image: "img/social-card.png",
  docs: {
    sidebarPath: "./sidebars.ts",
    routeBasePath: "/",
    editUrl: `${github}/tree/main/docs/`,
    // Formulas are LaTeX between $$ and $$. A single $ is money.
    remarkPlugins: [[remarkMath, { singleDollarTextMath: false }]],
    rehypePlugins: [rehypeKatex, keepFormulas],
  },
  navbar: {
    title: "jspsych-ado",
    items: [
      { to: "/getting-started", label: "Getting started", position: "left" },
      { to: "/demos", label: "Demos", position: "left" },
      { type: "docSidebar", sidebarId: "guides", label: "Guides", position: "left" },
      { type: "docSidebar", sidebarId: "reference", label: "Reference", position: "left" },
    ],
  },
  footerLinks: [
    {
      title: "Docs",
      items: [
        { label: "Getting started", to: "/getting-started" },
        { label: "Writing a model", to: "/guides/writing-a-model" },
        { label: "Reference", to: "/reference/create-ado" },
      ],
    },
    {
      title: "Community",
      items: [
        { label: "Discussions", href: "https://github.com/jspsych/jsPsych/discussions" },
        { label: "Issues", href: `${github}/issues` },
      ],
    },
    {
      title: "More",
      items: [
        { label: "GitHub", href: github },
        { label: "npm", href: "https://www.npmjs.com/package/jspsych-ado" },
        { label: "How to cite", href: `${github}/blob/main/CITATION.cff` },
        { label: "jsPsych", href: "https://www.jspsych.org" },
      ],
    },
  ],
  themeConfig: {
    // The index that the jsPsych sites share does not know this one yet: every result would lead to a missing page.
    algolia: undefined,
    prism: {
      theme: codeTheme(themes.github),
      darkTheme: codeTheme(themes.dracula),
      additionalLanguages: ["stan", "diff"],
    },
  },
  extraConfig: {
    trailingSlash: true,
    stylesheets: [`${baseUrl}katex/katex.min.css`],
    // What the repository already says is not written again: in the pages, %VERSION% is the version of the package,
    // %QUICK_START% the example of the README, which the tests run, %CHANGES% what is new in 0.4, %FILE path% a file, and
    // %MODEL path% the Stan program in a demo.
    markdown: {
      preprocessor: ({ fileContent }) =>
        fileContent
          .replaceAll("%VERSION%", version)
          .replace("%QUICK_START%", () => read("README.md").match(/```html\n[^]*?```/)![0])
          .replace("%CHANGES%", () =>
            read("CHANGELOG.md")
              .split("\n## [0.4.0]")[1]
              .split("\n## [")[0]
              .split("\n")
              .slice(1)
              .join("\n")
              .replaceAll("### ", "## "),
          )
          .replace(/%MODEL (.+?)%/g, (_, path) =>
            read(path)
              .match(/const model = `\n([^`]+)`/)![1]
              .replace(/^ {4}/gm, ""),
          )
          .replace(/%FILE (.+?)%/g, (_, path) =>
            read(path)
              .trim()
              .replace(
                /"..\/..\/src\/index.js".*/,
                `"https://unpkg.com/jspsych-ado@${version}/src/index.js";`,
              ),
          ),
    },
  },
});

export default config;
