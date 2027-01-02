// Runs createADO() in plain Node: something in the place of jsPsych, and the engine's browser worker as a thread, with
// the worker globals that the engine uses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

/** jsPsych with these data. A row that is added later belongs to the trial that is running. */
export const jsPsych = (rows = []) => ({
  adaptive: {},
  version: () => "8.5.0",
  getInitSettings: () => ({}),
  getStartTime: () => rows.length > 0, // also after the experiment
  abortExperiment: () => assert.ok(rows.length > 0, "no experiment to end"),
  data: { getLastTrialData: () => ({ values: () => rows.slice(-1) }) },
});

if (isMainThread) {
  globalThis.origin = "null"; // that of a file: address
  globalThis.Worker = class extends Worker {
    constructor(url) {
      super(new URL(import.meta.url), { workerData: url.href });
      this.on("error", (error) => this.onerror(error));
      this.on("message", (data) => {
        if (data.done || data.error) this.unref(); // an idle worker must not keep the tests from ending
        this.onmessage?.({ data });
      });
    }
    postMessage(...args) {
      this.ref();
      super.postMessage(...args);
    }
  };
} else {
  Object.assign(globalThis, {
    self: globalThis,
    onmessage: null,
    addEventListener: parentPort.addEventListener.bind(parentPort),
    postMessage: parentPort.postMessage.bind(parentPort),
    importScripts: (url) => runInThisContext(readFileSync(new URL(url), "utf8"), { filename: url }),
    require: createRequire(import.meta.url),
    __dirname: "",
  });
  importScripts(workerData);
  addEventListener("message", (event) => onmessage(event));
}
