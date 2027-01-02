// The "compile the model" trial: waits until the procedure is ready, or shows why it is not.
export const VERSION = "0.5.1";

/** What a participant sees when the experiment cannot go on. */
export const failure = (title, error) =>
  `<p>${title}</p><pre style="text-align:left;white-space:pre-wrap">${error.message.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</pre>`;

const message = { default: "<p>Preparing the experiment&hellip;</p>" };

export const makePreloadPlugin = (jsPsych, ready) =>
  class AdoPreloadPlugin {
    static info = { name: "ado-preload", version: VERSION, parameters: { message }, data: {} };
    // Returns a promise instead of calling finishTrial(), which could end a later trial if this one was cut short.
    async trial(display, trial, on_load, simulated) {
      const running = jsPsych.getCurrentTrial();
      display.innerHTML = trial.message;
      on_load();
      try {
        await ready(simulated);
      } catch (error) {
        console.error(error);
        if (jsPsych.getCurrentTrial() !== running) return; // the author did not wait any longer
        const title = "The experiment could not be prepared. Please reload the page to try again.";
        jsPsych.abortExperiment(failure(title, error), { ado_error: error.message });
      }
    }
    // Only a simulated run needs the simulated participant, so only it can fail on one.
    simulate(trial, mode, options, on_load) {
      return this.trial(jsPsych.getDisplayElement(), trial, on_load, true);
    }
  };
