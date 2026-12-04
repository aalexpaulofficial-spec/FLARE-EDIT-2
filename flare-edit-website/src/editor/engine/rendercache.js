/*
 * Render Preview cache, section by section.
 * The timeline is split into fixed sections (SEG seconds). Each rendered section stores a
 * signature of everything that can change its pixels; an edit only invalidates the sections
 * whose signature changed, and Render only renders sections that are missing or out of date.
 */
import { clipEnd, projectDuration } from '../store.js';

export const SEG = 2; // seconds per render section
const MARGIN = 1; // clips this close to a section can still reach it (transitions, offsets)
// Project fields that never change the preview picture.
const SKIP = new Set(['clips', 'markers', 'media', 'name', 'resolution', 'fps']);

/** [start, end] of every render section on the timeline. */
export function segRanges(p) {
  const d = projectDuration(p);
  const out = [];
  for (let a = 0; a < d - 1e-6; a += SEG) out.push([a, Math.min(d, a + SEG)]);
  return out;
}

function globalSig(p) {
  const g = {};
  for (const k of Object.keys(p)) if (!SKIP.has(k)) g[k] = p[k];
  return JSON.stringify(g);
}

/** One signature per section: project-wide look + every clip that touches the section. */
export function segSigs(p) {
  const g = globalSig(p);
  return segRanges(p).map(([a, b]) => {
    const clips = p.clips.filter((c) => c.start < b + MARGIN && clipEnd(c) > a - MARGIN);
    return `${g}|${(b - a).toFixed(4)}|${JSON.stringify(clips)}`;
  });
}

/** Signature of the mixed soundtrack (audio, video clips and track levels). */
export function audioSig(p) {
  return JSON.stringify([p.tracks, p.clips.filter((c) => c.kind === 'audio' || c.kind === 'video'), projectDuration(p).toFixed(4)]);
}
