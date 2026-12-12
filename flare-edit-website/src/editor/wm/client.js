/*
 * Main-thread side of FLARE CLEAN: one worker per workspace, promise-based requests with
 * progress callbacks, and a real cancel (the worker stops decoding / encoding immediately).
 */
import { isDesktop, WEB_ORIGIN } from '../../lib/platform.js';

let worker = null;
let seq = 0;
const pending = new Map();

function ensure() {
  if (worker) return worker;
  worker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module', name: 'flare-clean' });
  worker.onmessage = (e) => {
    const { id, type } = e.data;
    const p = pending.get(id);
    if (!p) return;
    if (type === 'progress') return p.onProgress?.(e.data);
    pending.delete(id);
    if (type === 'result') p.resolve(e.data.result);
    else {
      const err = new Error(e.data.message);
      err.cancelled = !!e.data.cancelled;
      p.reject(err);
    }
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'The FLARE CLEAN engine stopped unexpectedly.'));
    pending.clear();
    worker = null;
  };
  return worker;
}

export function request(type, payload = {}, onProgress) {
  const w = ensure();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    w.postMessage({ id, type, modelBase: isDesktop() ? `${WEB_ORIGIN}/models/flare-clean/` : undefined, ...payload });
  });
}

/** Stop whatever the engine is doing (the running request rejects with err.cancelled). */
export function cancel() {
  worker?.postMessage({ type: 'cancel' });
}

/** Free the engine's memory (models, sessions) when the workspace closes. */
export function shutdown() {
  if (!worker) return;
  worker.terminate();
  for (const p of pending.values()) {
    const e = new Error('Closed');
    e.cancelled = true;
    p.reject(e);
  }
  pending.clear();
  worker = null;
}
