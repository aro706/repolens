import { Worker } from "node:worker_threads";

let worker = null;
let readyPromise = null;

let requestId = 0;

const pending = new Map();

export function startIndexWorker() {
  if (worker) {
    return readyPromise;
  }

  readyPromise = new Promise((resolve, reject) => {
    worker = new Worker(new URL("./indexWorker.js", import.meta.url), {
      type: "module",
    });

    worker.on("message", (message) => {
      if (message.type === "ready") {
        resolve();
        return;
      }

      if (message.type === "fatal") {
        reject(new Error(message.error));
        return;
      }

      const request = pending.get(message.id);

      if (!request) {
        return;
      }

      pending.delete(message.id);

      if (message.success) {
        request.resolve(message.result);
      } else {
        request.reject(new Error(message.error));
      }
    });

    worker.on("error", (error) => {
      reject(error);

      rejectAllPending(error);

      worker = null;
      readyPromise = null;
    });

    worker.on("exit", (code) => {
      if (code !== 0) {
        const error = new Error(`Index worker exited with code ${code}`);

        reject(error);

        rejectAllPending(error);
      }

      worker = null;
      readyPromise = null;
    });
  });

  return readyPromise;
}

export async function runIndexTask(type, payload) {
  await startIndexWorker();

  const id = ++requestId;

  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve,
      reject,
    });

    worker.postMessage({
      id,
      type,
      payload,
    });
  });
}

export async function stopIndexWorker() {
  if (!worker) {
    return;
  }

  await worker.terminate();

  worker = null;
  readyPromise = null;
}

function rejectAllPending(error) {
  for (const request of pending.values()) {
    request.reject(error);
  }

  pending.clear();
}
