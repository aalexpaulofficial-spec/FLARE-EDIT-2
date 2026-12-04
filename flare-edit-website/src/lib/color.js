/** Convert "#RRGGBB" + alpha to an rgba() string. */
export function rgba(hex, a = 1) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Build a CSS gradient from a list of hex colours, evenly spaced. */
export function gradient(colors, angle = '90deg', alpha = 1) {
  const stops = colors.map((c, i) => `${rgba(c, alpha)} ${colors.length === 1 ? 0 : (i / (colors.length - 1)) * 100}%`);
  return `linear-gradient(${angle}, ${stops.join(', ')})`;
}

/**
 * Figma-style radial glow: stops are [position 0..1, hex, alpha].
 * Rendered as an ellipse that touches the element's sides.
 */
export function radial(stops) {
  return `radial-gradient(ellipse closest-side, ${stops.map(([p, c, a]) => `${rgba(c, a)} ${p * 100}%`).join(', ')})`;
}

/** Stable, valid SVG id from React's useId output. */
export function svgId(id) {
  return 'u' + id.replace(/[^a-zA-Z0-9]/g, '');
}
