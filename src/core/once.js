// src/core/once.js
// A once-per-visit download or setup: the first call starts it, every later
// call shares its answer. A failure is not kept: the call that failed
// reports it, and the next call tries again. Otherwise one dropped
// connection would fail every page that needs the file until a reload.

/** @template T @param {() => Promise<T>} f @returns {() => Promise<T>} */
export function once(f) {
  let pending = null;
  return () => (pending ??= Promise.resolve().then(f).catch((error) => { pending = null; throw error; }));
}
