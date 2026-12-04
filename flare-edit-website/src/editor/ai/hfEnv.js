/*
 * transformers.js keeps one global `env`. FLARE EDIT loads two kinds of models:
 *   · the FLARE 1.0 prompt model — bundled with the site (/models), local only;
 *   · Whisper (captions) — downloaded from the Hugging Face hub, remote only.
 * Setting the flags globally from each loader made them fight (both ended up
 * disabled). Here every model load gets its own settings, applied right before
 * it starts, and loads run one at a time so they can't overlap.
 */
let chain = Promise.resolve();

export function loadPipeline({ local }, create) {
  const run = chain.then(async () => {
    const tf = await import('@huggingface/transformers');
    const { env } = tf;
    env.allowLocalModels = !!local;
    env.allowRemoteModels = !local;
    if (local) env.localModelPath = '/models/';
    // The WebAssembly runtime is served by this site for every model.
    const base = new URL('/ort/', location.href).href;
    env.backends.onnx.wasm.wasmPaths = {
      mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`,
      wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm`,
    };
    return create(tf);
  });
  chain = run.catch(() => {});
  return run;
}
