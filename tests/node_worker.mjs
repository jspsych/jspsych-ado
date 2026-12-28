// Runs the engine's browser worker in plain Node: a thread, plus the worker globals that the engine uses.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import { Worker as Thread, isMainThread, parentPort, workerData } from "node:worker_threads";

if (isMainThread) {
  globalThis.origin = "null"; // that of a file: address
  globalThis.Worker = class {
    constructor(url) {
      this.thread = new Thread(new URL(import.meta.url), { workerData: url.href });
      this.thread.on("error", (error) =>
        this.onerror({ message: error.message, preventDefault() {} }),
      );
      this.thread.on("message", (data) => {
        if (data.done || data.error) this.thread.unref(); // an idle worker must not keep the tests from ending
        this.onmessage?.({ data });
      });
    }
    postMessage(message, transfer) {
      this.thread.ref();
      this.thread.postMessage(message, transfer);
    }
    terminate() {
      this.thread.terminate();
    }
  };
} else {
  const messages = new EventTarget();
  Object.assign(globalThis, {
    self: globalThis,
    onmessage: null,
    addEventListener: messages.addEventListener.bind(messages),
    postMessage: (message, transfer) => parentPort.postMessage(message, transfer),
    importScripts: (url) => runInThisContext(readFileSync(new URL(url), "utf8"), { filename: url }),
    require: createRequire(import.meta.url),
    __dirname: "",
  });
  importScripts(workerData);
  messages.addEventListener("message", (event) => onmessage(event));
  parentPort.on("message", (data) => messages.dispatchEvent(new MessageEvent("message", { data })));
}
