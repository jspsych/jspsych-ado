import React, { useState } from "react";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import useBrokenLinks from "@docusaurus/useBrokenLinks";
import CodeBlock from "@theme/CodeBlock";
import Layout from "@theme/Layout";
import TabItem from "@theme/TabItem";
import Tabs from "@theme/Tabs";
import Demos from "@site/src/components/Demos";
import LiveExperiment from "@site/src/components/LiveExperiment";
import Loop from "@site/src/components/Loop";
import PrecisionChart from "@site/src/components/PrecisionChart";
import QuestionField from "@site/src/components/QuestionField";
import styles from "./index.module.css";

const EXPERIMENT = `const ado = createADO(jsPsych, {
  model: model,
  designs: { delay: [7, 30, 90, 365], amount: [15, 20, 30, 45, 70] },
  stop: { trials: 40 },
});

const choice = {
  type: jsPsychHtmlButtonResponse,
  stimulus: () =>
    \`$10 now, or $\${ado.design.amount} in \${ado.design.delay} days?\`,
  choices: ["Now", "Later"],
  on_finish: (data) => ado.update(data.response),
};

const adaptive_trials = {
  timeline: [choice],
  loop_function: () => !ado.done,
};

jsPsych.run([ado.preload(), adaptive_trials]);`;

const MODEL = `data {
  int<lower=0> N;                      // trials
  vector[N] delay;                     // what you vary
  vector[N] amount;
  array[N] int<lower=0, upper=1> y;    // 1 = chose later
}
parameters {
  real<lower=0> k;
  real<lower=0> tau;
}
transformed parameters {
  vector[N] log_lik;
  for (n in 1:N) {
    real value = amount[n] / (1 + k * delay[n]);
    real log_odds = tau * (value - 10);
    log_lik[n] = bernoulli_logit_lpmf(y[n] | log_odds);
  }
}
model {
  k ~ lognormal(-4, 2);
  tau ~ lognormal(-1, 1.5);
  target += sum(log_lik);
}`;

export default function Home(): React.ReactElement {
  const [paused, setPaused] = useState(false);
  useBrokenLinks().collectAnchor("precision"); // "How it works" links to it
  return (
    <Layout description="Adaptive design optimization for jsPsych: after every response, the participant's browser refits a Stan model and picks the next question.">
      <main data-paused={paused || undefined}>
        <header className={styles.hero}>
          <QuestionField from={0.02} to={0.5} paused={paused} />
          <div className={styles.heroColumns}>
            <div className={styles.copy}>
              <h1>Ask each participant the questions that teach you the most</h1>
              <p>
                jspsych-ado adds adaptive design optimization to jsPsych experiments. After every
                response, the participant's browser fits your model again and picks the next
                question. There is no server to set up and nothing to install.
              </p>
              <div className={styles.actions}>
                <Link className="button button--primary" to="/getting-started">
                  Get started
                </Link>
                <Link className="button button--outline button--primary" to="/demos">
                  Try the demos
                </Link>
              </div>
              <p className={styles.key}>
                The dots are questions for a simulated participant. The larger a dot, the more its
                answer would teach you. The one being asked turns <span>orange</span>.{" "}
                <button type="button" className="clean-btn" onClick={() => setPaused(!paused)}>
                  {paused ? "Resume the motion" : "Pause the motion"}
                </button>
              </p>
            </div>
            <LiveExperiment />
          </div>
        </header>

        <section className={styles.tinted}>
          <div className={styles.column}>
            <h2>What happens after every answer</h2>
            <Loop />
            <p className={styles.more}>
              <Link to="/guides/how-it-works">Try it step by step, with the math</Link>
            </p>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sideBySide}>
            <div>
              <h2 id="precision">14 adaptive questions do the work of 40 random ones</h2>
              <p>
                We let 1,000 simulated participants, some patient and some not, choose between money
                now and more money later. After 14 adaptive questions, the estimates were as precise
                as after 40 random questions from the same list.
              </p>
              <p>
                That is time you can give back to your participants, or spend on a second task.{" "}
                <Link to="https://github.com/jspsych/jspsych-ado/blob/main/docs/scripts/precision.mjs">
                  See the simulation
                </Link>
              </p>
            </div>
            <PrecisionChart />
          </div>
        </section>

        <section className={styles.tinted}>
          <div className={styles.sideBySide}>
            <div>
              <h2>You write a model and an ordinary trial</h2>
              <p>
                The model is a Stan program, the same one you would use to analyze one participant's
                data. It is compiled in the participant's browser while they read your instructions.
              </p>
              <p>
                The trial can use any jsPsych plugin. It shows <code>ado.design</code> and hands the
                response to <code>ado.update()</code>.
              </p>
              <Link className="button button--primary" to="/getting-started">
                Build it step by step
              </Link>
              <div className={styles.stan}>
                <a href="https://mc-stan.org">
                  <img src={useBaseUrl("/img/stan-logo.png")} alt="Stan" width="76" height="76" />
                </a>
                <p>
                  Stan is a free, <a href="https://github.com/stan-dev">open-source</a> language for
                  statistical models. If you have not used it yet,{" "}
                  <a href="https://mc-stan.org">its website</a> is the place to start.
                  <small>
                    The Stan name and logo are trademarks of NumFOCUS. jspsych-ado is not affiliated
                    with or endorsed by the Stan project.
                  </small>
                </p>
              </div>
            </div>
            <div className={styles.code}>
              <Tabs>
                <TabItem value="The experiment">
                  <CodeBlock language="js">{EXPERIMENT}</CodeBlock>
                </TabItem>
                <TabItem value="The model">
                  <CodeBlock language="stan">{MODEL}</CodeBlock>
                </TabItem>
              </Tabs>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.column}>
            <h2>Nine experiments to try and to copy</h2>
            <Demos />
          </div>
        </section>

        <section className={styles.tinted}>
          <div className={styles.facts}>
            <div>
              <h2>What you need</h2>
              <dl>
                <dt>jsPsych 8.4 or newer</dt>
                <dd>With any of its plugins, and your usual way to host and save data.</dd>
                <dt>A current browser</dt>
                <dd>Chrome 103, Firefox 100, Safari 16.4, or newer.</dd>
                <dt>3 MB on the first visit</dt>
                <dd>
                  For Stan itself. The browser keeps it, so the next visit is ready in less than a
                  second. <Link to="/guides/browsers-and-hosting">Browsers and hosting</Link>
                </dd>
              </dl>
            </div>
            <div>
              <h2>Built-in models</h2>
              <dl>
                <dt>
                  <Link to="/reference/models#hyperbolic">
                    <code>hyperbolic</code>
                  </Link>
                </dt>
                <dd>Money now or more money later, with hyperbolic discounting.</dd>
                <dt>
                  <Link to="/reference/models#weber_dots">
                    <code>weber_dots</code>
                  </Link>
                </dt>
                <dd>Which color has more dots? One parameter, the Weber fraction.</dd>
                <dt>
                  <Link to="/reference/models#magnitude_estimation">
                    <code>magnitude_estimation</code>
                  </Link>
                </dt>
                <dd>
                  How large does it feel? The answer is a number, and the model is Stevens's power
                  law.
                </dd>
              </dl>
              <p>
                For everything else, <Link to="/guides/writing-a-model">write your own</Link>.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.band}>
          <QuestionField from={0.6} to={0.98} paused={paused} />
          <div className={styles.column}>
            <h2>Run your first adaptive experiment</h2>
            <p>Copy one HTML file, open it in your browser, and answer the first question.</p>
            <Link className="button button--secondary" to="/getting-started">
              Get started
            </Link>
          </div>
        </section>
      </main>
    </Layout>
  );
}
