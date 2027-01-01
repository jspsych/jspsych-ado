import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

const sidebars: SidebarsConfig = {
  guides: [
    "guides/how-it-works",
    "guides/writing-a-model",
    "guides/response-times",
    "guides/recipes",
    "guides/browsers-and-hosting",
    "guides/moving-from-0.3",
  ],
  reference: ["reference/create-ado", "reference/data", "reference/models"],
};

export default sidebars;
