import { useSyncExternalStore } from 'react';

/** High-frequency playhead state, kept out of the main store to avoid re-rendering the app at 60 fps. */
let state = { t: 0, playing: false };
const listeners = new Set();

export const timeStore = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export const useTime = () => useSyncExternalStore(timeStore.subscribe, () => state.t);
export const usePlaying = () => useSyncExternalStore(timeStore.subscribe, () => state.playing);

/** Project frame rate (Settings › Frame Rate). A live binding: importers always see the current value. */
export let FPS = 30;
export const FPS_OPTIONS = [24, 25, 30, 50, 60];
export function setFPS(v) {
  if (FPS_OPTIONS.includes(+v)) FPS = +v;
}
export function formatTC(sec, fps = FPS) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const f = Math.floor((s % 1) * fps + 1e-6);
  return [h, m, ss, f].map((n) => String(n).padStart(2, '0')).join(':');
}
export const formatShort = (sec) => {
  const s = Math.max(0, sec);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
