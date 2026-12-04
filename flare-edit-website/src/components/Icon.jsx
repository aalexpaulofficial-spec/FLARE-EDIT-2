/** Monoline icon set (16×16 grid), shared by every section. */
const PATHS = {
  arrowRight: 'M3 8h10M9 4l4 4-4 4',
  play: 'M5.6 3.4v9.2L12.6 8z',
  search: 'M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM14.5 14.5l-3.6-3.6',
  sparkle: 'M8 1.5l1.6 4.4 4.4 1.6-4.4 1.6L8 13.5 6.4 9.1 2 7.5l4.4-1.6z',
  check: 'M4.5 8.3l2.2 2.2 4.8-5',
  film: 'M3 2.5h10v11H3zM3 5.5h10M3 10.5h10M6.8 6.8v2.4l2.2-1.2z',
  layers: 'M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3',
  aiChip: 'M4 4h8v8H4zM8 1v3M8 12v3M1 8h3M12 8h3M6.3 10l1.7-4 1.7 4M6.8 8.8h2.4',
  timeline: 'M2 4h12M2 8h8M2 12h10',
  wand: 'M3 13L11 5M10 1.8v2.2M14.2 6H12M13 3l-1.4 1.4',
  filters: 'M6 10a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 6 10zM10 10a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 10 10zM8 13.6a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2z',
  transition: 'M2 3h7v7H2zM7 6h7v7H7z',
  split: 'M2 2h12v12H2zM8 2v12M2 8h12',
  audio: 'M2 9V7M5 12V4M8 14V2M11 11V5M14 9V7',
  title: 'M3 3h10M8 3v10M6 13h4',
  color: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8 1.5v13M2.4 4.8l11.2 6.4',
  chevronRight: 'M6 4l4 4-4 4',
  prev: 'M3 3v10M13 3L6 8l7 5V3z',
  next: 'M13 3v10M3 3l7 5-7 5V3z',
  back: 'M2 8h9M8 4l-4 4 4 4',
  fwd: 'M14 8H5M8 4l4 4-4 4',
  eye: 'M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z',
  lock: 'M4 7V5a4 4 0 0 1 8 0v2M3 7h10v7H3z',
  select: 'M4 2l8 6-4 1-2 4L4 2z',
  blade: 'M3 13L13 3M9 3h4v4',
  ripple: 'M2 8h12M5 5L2 8l3 3M11 5l3 3-3 3',
  lift: 'M8 2v12M4 6l4-4 4 4',
  compare: 'M6 5L3 8l3 3M10 5l3 3-3 3',
  menu: 'M2 4.5h12M2 8h12M2 11.5h12',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  folder: 'M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z',
  music: 'M6 12V3.5l7-1.5v8.5M6 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM13 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  gear: 'M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
  undo: 'M5 3.5L2 6.5l3 3M2 6.5h7a4 4 0 0 1 0 8H6',
  redo: 'M11 3.5l3 3-3 3M14 6.5H7a4 4 0 0 0 0 8h3',
  cloud: 'M4.5 12.5h7a3 3 0 0 0 .4-6 4 4 0 0 0-7.7 1A2.5 2.5 0 0 0 4.5 12.5z',
  share: 'M8 10V2M5 5l3-3 3 3M3 9v4.5h10V9',
  volume: 'M2 6h3l4-3v10l-4-3H2zM11.5 5.5a3.5 3.5 0 0 1 0 5M13.5 3.5a6.5 6.5 0 0 1 0 9',
  expand: 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4',
  magnet: 'M3 2v6a5 5 0 0 0 10 0V2M3 5h3M10 5h3M6 2v6a2 2 0 0 0 4 0V2',
  link: 'M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1',
  marker: 'M4 2h8v12l-4-3-4 3z',
  plus: 'M8 3v10M3 8h10',
  chevronDown: 'M4 6l4 4 4-4',
  mic: 'M8 1.5a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0v-4a2 2 0 0 1 2-2zM4 7.5a4 4 0 0 0 8 0M8 11.5v3',
  image: 'M2 3h12v10H2zM2 11l3.5-3.5L8 10l2.5-2.5L14 11',
  captions: 'M2 3.5h12v9H2zM5 8h2.5M9 8h2M5 10.5h6',
  reframe: 'M5.5 2h5v12h-5zM2 5v6M14 5v6',
  eraser: 'M9.5 2.5l4 4-7 7H3l-1-1 7.5-10zM6 5l5 5',
  keyframe: 'M8 2l6 6-6 6-6-6z',
  mask: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 2v12',
  speed: 'M2.5 11a5.5 5.5 0 1 1 11 0M8 11l3-4',
  crop: 'M4 1v11h11M1 4h11v11',
};

export default function Icon({ name, size = 16, color = 'currentColor', strokeWidth = 1.6, opacity = 1, fill = false, className, style }) {
  const d = PATHS[name];
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={d}
        stroke={fill ? 'none' : color}
        fill={fill ? color : 'none'}
        strokeOpacity={opacity}
        fillOpacity={opacity}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
