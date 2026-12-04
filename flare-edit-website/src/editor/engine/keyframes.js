/**
 * Keyframe interpolation. frames: [{t, v, ease?}] sorted by t (clip-local seconds).
 * A keyframe's `ease` shapes the segment that starts at it (Keyframe Curve menu):
 * linear (default) · curve (ease in-out) · smooth (continuous curve through the neighbours) ·
 * hold (freeze until the next keyframe) · in (ease in: starts slow) · out (ease out: ends slow).
 */
export function kfValue(frames, t, base) {
  if (!frames || !frames.length) return base;
  if (t <= frames[0].t) return frames[0].v;
  for (let i = 1; i < frames.length; i++) {
    if (t <= frames[i].t) {
      const a = frames[i - 1];
      const b = frames[i];
      const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)));
      switch (a.ease) {
        case 'hold':
          return k >= 1 ? b.v : a.v;
        case 'curve':
          return a.v + (b.v - a.v) * (k * k * (3 - 2 * k));
        case 'in':
          return a.v + (b.v - a.v) * k * k * k;
        case 'out':
          return a.v + (b.v - a.v) * (1 - (1 - k) ** 3);
        case 'smooth': {
          // Catmull-Rom through the neighbouring keyframes: no sudden change of speed at the keyframe.
          const p0 = (frames[i - 2] || a).v;
          const p3 = (frames[i + 1] || b).v;
          const k2 = k * k;
          const k3 = k2 * k;
          return 0.5 * (2 * a.v + (-p0 + b.v) * k + (2 * p0 - 5 * a.v + 4 * b.v - p3) * k2 + (-p0 + 3 * a.v - 3 * b.v + p3) * k3);
        }
        default:
          return a.v + (b.v - a.v) * k;
      }
    }
  }
  return frames[frames.length - 1].v;
}
