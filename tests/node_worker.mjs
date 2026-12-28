// Runs the engine's browser worker in plain Node: a thread, plus the worker globals that the engine uses.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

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
