import { radial } from '../lib/color.js';

/**
 * Background lighting layer. Glows are given in the Figma frame's coordinates
 * ([x, y, w, h] in a `design` sized frame) and converted to percentages so the
 * composition scales with the section.
 */
export default function Lighting({ design: [DW, DH], glows = [], beams = [], grid = true, seam = false, children }) {
  return (
    <div className="lighting" aria-hidden="true">
      {glows.map(({ box: [x, y, w, h], stops, className = '' }, i) => (
        <div
          key={i}
          className={`glow ${className}`}
          style={{
            left: `${(x / DW) * 100}%`,
            top: `${(y / DH) * 100}%`,
            width: `${(w / DW) * 100}%`,
            height: `${(h / DH) * 100}%`,
            background: radial(stops),
          }}
        />
      ))}
      {beams.map(({ x, rotate, opacity = 1 }, i) => (
        <div
          key={`b${i}`}
          className="beam"
          style={{
            position: 'absolute',
            left: `${(x / DW) * 100}%`,
            top: '-18%',
            width: `${(220 / DW) * 100}%`,
            height: '130%',
            transform: `rotate(${rotate}deg)`,
            opacity,
            filter: 'blur(60px)',
            background: 'linear-gradient(90deg, rgba(185,198,255,0) 0%, rgba(185,198,255,0.09) 50%, rgba(185,198,255,0) 100%)',
          }}
        />
      ))}
      {grid && <div className="grid-lines" />}
      {seam && <div className="seam-light" />}
      {children}
    </div>
  );
}
