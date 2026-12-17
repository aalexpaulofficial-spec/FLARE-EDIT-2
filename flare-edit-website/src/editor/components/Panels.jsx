import { useCallback, useEffect, useRef, useState } from "react";
import StudioPanel from './StudioPanel.jsx';
import { createPortal } from "react-dom";
import Icon from "../../components/Icon.jsx";
import {
  useProject,
  useUI,
  setUI,
  toast,
  update,
  getProject,
  getUI,
  undo,
} from "../store.js";
import { formatShort, formatTC } from "../timeStore.js";
import { importFiles, recordVoiceover, importStock } from "../engine/media.js";
import {
  addMedia,
  addTitle,
  addGenerated,
  applyEffect,
  applyTransition,
  addSplitClip,
  applySplitLayout,
  clearSplitLayout,
  setTrack,
  tier,
  requireFeature,
  setClip,
  selectedClip,
} from "../actions.js";
import {
  EFFECTS,
  TRANSITIONS,
  TITLE_TEMPLATES,
  SPLIT_LAYOUTS,
  BACKGROUNDS,
  LUTS,
  GEN_PALETTES,
  STOCK_PHOTOS,
  STOCK_VIDEOS,
  STOCK_COLORS,
} from "../library.js";
import { MAIN_TOOLS, MORE_TOOLS } from "./ToolRail.jsx";
import { TRANSITION_REF_GROUPS, EFFECT_REF_GROUPS, TITLE_REF_GROUPS, applyCategoryPhotos } from "../refcats.js";
import { TierBadge, LockedBadge, Slider, Empty, PanelResizer } from "./ui.jsx";
import AIPanel from "./AIPanel.jsx";
import PropertiesPanel from "./PropertiesPanel.jsx";
import FiltersPanel from "./FiltersPanel.jsx";
import { buildChips, useLibVersion } from "./libcats.js";
import { FxCard, SplitCard } from "./FxLibrary.jsx";
import { SPLIT_TEMPLATES } from "../splits.js";
import { gradient } from "../../lib/color.js";

export const DRAG_TYPE = "application/x-flare-edit";
/** What is being dragged right now (dataTransfer can't be read during dragover). */
export const dragState = { current: null };
if (typeof window !== "undefined") {
  window.addEventListener("dragend", () => (dragState.current = null));
  window.addEventListener("drop", () =>
    setTimeout(() => (dragState.current = null), 0),
  );
}
const setDrag = (e, payload) => {
  dragState.current = payload;
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
  e.dataTransfer.effectAllowed = "copy";
};

function PanelHead({ title, children }) {
  return (
    <header className="panel__head">
      <h2>{title}</h2>
      {children}
    </header>
  );
}


// Themed licensed preview photos for each library category (see refcats.js).
applyCategoryPhotos({ TRANSITIONS, EFFECTS, TITLE_TEMPLATES });
/* ------------------------------------------------------------------ */
/* Media — reference layout: "Video" cards + "Music" rows              */
/* ------------------------------------------------------------------ */
const tcShort = (s) => formatTC(s || 0).slice(3); // mm:ss:ff
const MUSIC_TINTS = [
  "#e0a14a",
  "#3fbf8f",
  "#e06a6a",
  "#e0a14a",
  "#7aa7ff",
  "#c88bff",
];

function removeMedia(id) {
  const m = getProject().media.find((x) => x.id === id);
  const used = getProject().clips.filter((c) => c.mediaId === id).length;
  update((d) => {
    const gone = new Set(d.clips.filter((c) => c.mediaId === id).map((c) => c.id));
    d.media = d.media.filter((m) => m.id !== id);
    // clips using it, and titles attached to those clips
    d.clips = d.clips.filter((c) => !gone.has(c.id) && !gone.has(c.parentId));
  });
  if (getUI().selectedId && !getProject().clips.some((c) => c.id === getUI().selectedId)) setUI({ selectedId: null });
  if (m) toast('Removed from project', used ? `“${m.name.replace(/\.[^.]+$/, '')}” and its ${used} clip${used > 1 ? 's' : ''} on the timeline.` : `“${m.name.replace(/\.[^.]+$/, '')}”`, 'info', { action: { label: 'Undo', run: undo } });
}

function LibHead({ icon, title, onAdd, open, setOpen, addTitle }) {
  return (
    <div className="lib-head">
      <span className="lib-head__icon">{icon}</span>
      <span className="lib-head__title">{title}</span>
      {onAdd && (
        <button
          className="lib-head__btn"
          onClick={onAdd}
          title={addTitle}
          aria-label={addTitle}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </button>
      )}
      <button
        className="lib-head__btn"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Collapse" : "Expand"}
        aria-expanded={open}
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transform: open ? "none" : "rotate(-90deg)" }}
        >
          <path d="M4.5 6.5 8 10l3.5-3.5" />
        </svg>
      </button>
    </div>
  );
}

const FolderIcon = (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinejoin="round"
  >
    <path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.4 1.6H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" />
  </svg>
);

/** Media right-click menu — floats at the cursor (never clipped by the panel), premium FLARE EDIT menu style. */
function RowMenu({ m, x, y, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    const out = (e) => !ref.current?.contains(e.target) && onClose();
    const key = (e) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", out, true);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", onClose);
    const r = ref.current?.getBoundingClientRect();
    if (r)
      setPos({
        left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
        top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
      });
    return () => {
      window.removeEventListener("pointerdown", out, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose, x, y]);
  const go = (fn) => {
    fn();
    onClose();
  };
  return createPortal(
    <div className="tkm" ref={ref} style={pos} role="menu" aria-label={`${m.name} options`} onContextMenu={(e) => (e.preventDefault(), e.stopPropagation())} onDoubleClick={(e) => e.stopPropagation()} onDragStart={(e) => (e.preventDefault(), e.stopPropagation())}>
      <div className="tkm__head">{m.name.replace(/\.[^.]+$/, "")}</div>
      <button type="button" role="menuitem" className="tkm__item" onClick={() => go(() => addMedia(m.id))}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="9" width="12" height="4.5" rx="1" />
          <path d="M8 1.8v5M5.6 4.6 8 7l2.4-2.4" />
        </svg>
        <span>Add to Timeline</span>
      </button>
      <div className="tkm__sep" />
      <button type="button" role="menuitem" className="tkm__item is-danger" onClick={() => go(() => removeMedia(m.id))}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5M7 7v4.5M9 7v4.5" />
        </svg>
        <span>Remove from Project</span>
      </button>
    </div>,
    document.body,
  );
}

/** Filmora-style media card: 16:9 thumbnail, duration badge, readable name underneath. */
function MediaCard({ m, menu, setMenu, closeMenu }) {
  const audio = m.type === "audio";
  const name = m.name.replace(/\.[^.]+$/, "");
  return (
    <div
      className={`lib-card ${audio ? "lib-card--audio" : ""} ${menu?.id === m.id ? "is-menu" : ""}`}
      draggable
      onDragStart={(e) => setDrag(e, { type: "media", id: m.id })}
      onDoubleClick={() => addMedia(m.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ id: m.id, x: e.clientX, y: e.clientY });
      }}
      title={`${m.name} — drag to the timeline, double-click to append, right-click for options`}
    >
      <div className="lib-card__thumb" style={!audio && m.thumb ? { backgroundImage: `url(${m.thumb})` } : undefined}>
        {audio && (
          <>
            {m.waveform ? (
              <span className="lib-card__wave" style={{ WebkitMaskImage: `url(${m.waveform})`, maskImage: `url(${m.waveform})` }} />
            ) : (
              <svg className="lib-card__note" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 11.5V4l6.5-1.4v7.4" />
                <circle cx="4.6" cy="11.5" r="1.4" />
                <circle cx="11.1" cy="10" r="1.4" />
              </svg>
            )}
          </>
        )}
        <span className="lib-card__dur">{m.type === "image" ? "IMG" : tcShort(m.duration)}</span>
        <button
          className="lib-card__add"
          onClick={(e) => {
            e.stopPropagation();
            addMedia(m.id);
          }}
          title="Add to timeline"
          aria-label="Add to timeline"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </button>
      </div>
      <span className="lib-card__name">{name}</span>
      {menu?.id === m.id && <RowMenu m={m} x={menu.x} y={menu.y} onClose={closeMenu} />}
    </div>
  );
}

export function MediaPanel() {
  const media = useProject((p) => p.media);
  const [over, setOver] = useState(false);
  const [openV, setOpenV] = useState(true);
  const [openM, setOpenM] = useState(true);
  const [menu, setMenu] = useState(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const vIn = useRef(null);
  const aIn = useRef(null);
  const videos = media.filter((m) => m.type === "video" || m.type === "image");
  const music = media.filter((m) => m.type === "audio");
  return (
    <div
      className={`panel lib ${over ? "is-dropping" : ""}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        importFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={vIn}
        type="file"
        accept="video/*,image/*"
        multiple
        hidden
        onChange={(e) =>
          importFiles(e.target.files).then(() => (e.target.value = ""))
        }
      />
      <input
        ref={aIn}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) =>
          importFiles(e.target.files).then(() => (e.target.value = ""))
        }
      />

      <LibHead
        icon={FolderIcon}
        title="Images & Video"
        onAdd={() => vIn.current.click()}
        addTitle="Import images or video"
        open={openV}
        setOpen={setOpenV}
      />
      {openV &&
        (videos.length === 0 ? (
          <button className="lib-drop" onClick={() => vIn.current.click()}>
            <strong>Import images or video</strong>
            <span>Drop files here or click to browse</span>
          </button>
        ) : (
          <div className="lib-grid">
            {videos.map((m) => (
              <MediaCard key={m.id} m={m} menu={menu} setMenu={setMenu} closeMenu={closeMenu} />
            ))}
          </div>
        ))}

      <LibHead
        icon={FolderIcon}
        title="Music"
        onAdd={() => aIn.current.click()}
        addTitle="Import music"
        open={openM}
        setOpen={setOpenM}
      />
      {openM &&
        (music.length === 0 ? (
          <button
            className="lib-drop lib-drop--sm"
            onClick={() => aIn.current.click()}
          >
            <strong>Import music</strong>
            <span>MP3 · WAV · M4A</span>
          </button>
        ) : (
          <div className="lib-grid">
            {music.map((m) => (
              <MediaCard key={m.id} m={m} menu={menu} setMenu={setMenu} closeMenu={closeMenu} />
            ))}
          </div>
        ))}
    </div>
  );
}

/* Stock: generated motion backgrounds */
const PlusIco = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M8 3.5v9M3.5 8h9" />
  </svg>
);

function StockPanel() {
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState({ bg: true, ph: true, vid: true });
  const toggle = (k) => (v) => setOpen((o) => ({ ...o, [k]: typeof v === "function" ? v(o[k]) : v }));
  const input = useRef(null);
  const add = async (ph) => {
    setBusy(ph.id);
    try {
      const m = await importStock(ph, getProject);
      if (m) addMedia(m.id);
    } finally {
      setBusy(null);
    }
  };
  const addColor = (c) => addGenerated({ color: c.color }, { kind: "color", name: c.name, duration: 5 });
  const card = (ph, tag) => (
    <div
      key={ph.id}
      className={`lib-vcard ${busy === ph.id ? "is-busy" : ""}`}
      onDoubleClick={() => add(ph)}
      style={{ backgroundImage: `url(${ph.poster || ph.src})` }}
      title={`${ph.name} — double-click or + to add to the timeline`}
    >
      <span className="lib-vcard__name">{ph.name}</span>
      <span className="lib-vcard__dur">{tag}</span>
      <button className="lib-vcard__add" onClick={() => add(ph)} disabled={!!busy} title="Append to timeline" aria-label={`Add ${ph.name} to the timeline`}>
        <PlusIco />
      </button>
    </div>
  );
  return (
    <div className="panel lib">
      <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => importFiles(e.target.files).then(() => (e.target.value = ""))} />
      <LibHead icon={FolderIcon} title="Backgrounds" onAdd={() => input.current.click()} addTitle="Import your own photos or videos" open={open.bg} setOpen={toggle("bg")} />
      {open.bg && (
        <div className="stk-colors">
          {STOCK_COLORS.map((c) => (
            <button key={c.id} type="button" className="stk-color" onClick={() => addColor(c)} title={`${c.name} background — adds a 5 s colour clip at the playhead`}>
              <i style={{ background: c.color }} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}
      <LibHead icon={FolderIcon} title="Videos" open={open.vid} setOpen={toggle("vid")} />
      {open.vid && <div className="lib-videos">{STOCK_VIDEOS.map((v) => card(v, "VIDEO"))}</div>}
      <LibHead icon={FolderIcon} title="Photos" open={open.ph} setOpen={toggle("ph")} />
      {open.ph && <div className="lib-videos">{STOCK_PHOTOS.filter((ph) => !ph.hidden).map((ph) => card(ph, "IMG"))}</div>}
      <p className="stk-note">Free for commercial use — photos: Unsplash License, videos: Pexels License.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Library sections — reference categories + search                   */
/* ------------------------------------------------------------------ */
function LibrarySections({ groups, all, kind, renderCard, lead = [], extra = [], gridClass = "fxc-grid" }) {
  useLibVersion();
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("All");
  // Universal Search (Ctrl/Cmd+K) opens this panel on one item: show it by filtering to its name.
  const focus = useUI((u) => u.libFocus);
  useEffect(() => {
    if (focus?.kind !== kind) return;
    setQ(focus.q);
    setChip("All");
  }, [focus?.n, focus?.kind, focus?.q, kind]);
  const byId = new Map(all.map((x) => [x.id, x]));
  const needle = q.trim().toLowerCase();
  const chips = buildChips(kind, groups, all, extra);
  const cur = chips.find(([c]) => c === chip) || chips[0];
  const raw =
    cur[1] === null
      ? [["", lead], ...groups.map(([head, ids]) => [head, ids])]
      : cur[1] === "group"
        ? groups.filter(([h]) => h === cur[0])
        : [[cur[0], cur[1]]];
  const sections = raw
    .map(([head, list]) => [head, list.map((x) => (typeof x === "string" ? byId.get(x) : x)).filter(Boolean)])
    .map(([head, list]) => [head, needle ? list.filter((x) => x.name.toLowerCase().includes(needle) || head.toLowerCase().includes(needle)) : list])
    .filter(([, list]) => list.length);
  return (
    <>
      <input
        className="panel__search"
        type="search"
        placeholder={`Search ${kind}`}
        aria-label={`Search ${kind}`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <LibChips chips={chips} chip={cur[0]} setChip={setChip} />
      {!sections.length && (
        <p className="panel__hint">
          {chip === "Favorites" && !needle ? `No favourite ${kind} yet — tap the star on any card to add it here.` : `No ${kind} match${needle ? ` “${q}”` : ""}${chip !== "All" ? ` in ${chip}` : ""}.`}
        </p>
      )}
      {sections.map(([head, list]) => (
        <div key={head || "lead"}>
          {head && (
            <h3 className="panel__sub">
              {head} <span className="panel__count">{list.length}</span>
            </h3>
          )}
          <div className={gridClass}>{list.map((x, i) => renderCard(x, i))}</div>
        </div>
      ))}
    </>
  );
}

/** Rounded category chips (All selected by default). */
function LibChips({ chips, chip, setChip }) {
  return (
    <div className="lib-chips" role="tablist" aria-label="Categories">
      {chips.map(([c, ids]) => (
        <button key={c} type="button" role="tab" aria-selected={chip === c} className={`lib-chip ${chip === c ? "is-on" : ""}`} onClick={() => setChip(c)}>
          {c === "Favorites" && (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
            </svg>
          )}
          {c}
          {Array.isArray(ids) && c === "Favorites" && ids.length > 0 && <em>{ids.length}</em>}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Titles                                                             */
/* ------------------------------------------------------------------ */

function TitlesPanel() {
  const t = useUI((u) => u.version) && tier();
  return (
    <div className="panel">
      <PanelHead title="Titles" />
      <div className="acx-card" id="fe-titles-captions">
        <div>
          <b>Auto Captions</b>
          <span>Turn speech into editable captions · SRT import & export · free</span>
        </div>
        <button type="button" onClick={() => setUI({ panel: "ai", aiTab: "transcribe", mPane: "lib" })}>
          Open
        </button>
      </div>
      <p className="panel__hint">
        Drag a title onto the timeline — it lands on the video layer where you
        drop it, or on a new layer created above. Click to add at the playhead.
      </p>
      <LibrarySections
        kind="titles"
        groups={TITLE_REF_GROUPS}
        all={TITLE_TEMPLATES}
        lead={TITLE_TEMPLATES.filter((tp) => tp.id === "default")}
        renderCard={(tp) => (
          <FxCard key={tp.id} kind="title" item={tp} onApply={() => addTitle(tp.id)} dragPayload={{ type: "title", id: tp.id }} onDragStart={setDrag} />
        )}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audio                                                              */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Effects                                                            */
/* ------------------------------------------------------------------ */



// Effects-only chips, picked by what each effect does (name keywords).
const EFFECT_EXTRA = (() => {
  const ids = new Set(EFFECT_REF_GROUPS.flatMap(([, x]) => x));
  const pick = (re) => EFFECTS.filter((e) => ids.has(e.id) && re.test(e.name)).map((e) => e.id);
  return [
    ["Cinematic", pick(/cinema|film|movie|letterbox|vhs|grain|lens|bokeh|halation|anamorph|noir|retro|vintage|super ?8|scope|flare|teal/i)],
    ["Portrait", pick(/portrait|face|skin|beauty|soft|dream|glow|haze|bloom|blur|focus|tilt|vignette|spotlight/i)],
    ["Creative", pick(/glitch|kaleido|duotone|neon|comic|pixel|mirror|prism|art|sketch|cartoon|pop|halftone|mosaic|rgb|psyche|rainbow|split|color/i)],
  ];
})();

// Photo templates (fxpack/fxpack2/fxpack3) and frames & overlays, listed above the FLARE originals.
const PHOTO_TEMPLATE_IDS = EFFECTS.filter((e) => e.cat === "Templates" && e.compose && !e.hidden && !e.group && e.pack !== "frame")
  .sort((a, b) => (a.lib ? a.order ?? 0 : 1e3) - (b.lib ? b.order ?? 0 : 1e3))
  .map((e) => e.id);
const FRAME_IDS = EFFECTS.filter((e) => e.pack === "frame").map((e) => e.id);
const EFFECT_GROUPS = [["Photo Templates", PHOTO_TEMPLATE_IDS], ["Frames & Overlays", FRAME_IDS], ...EFFECT_REF_GROUPS].filter(([, ids]) => ids.length);

function EffectsPanel() {
  const sel = useUI((u) => u.selectedId);
  return (
    <div className="panel">
      <PanelHead title="Effects" />
      <p className="panel__hint">
        {sel
          ? "Click an effect to apply it to the selected clip, or drag it onto any clip."
          : "Select a clip on the timeline, or drag an effect onto a clip."}
      </p>
      <LibrarySections
        kind="effects"
        groups={EFFECT_GROUPS}
        all={EFFECTS}
        extra={EFFECT_EXTRA}
        renderCard={(e, i) => (
          <FxCard key={e.id} kind="effect" item={e} index={i} onApply={() => applyEffect(sel, e.id)} dragPayload={{ type: "effect", id: e.id }} onDragStart={setDrag} />
        )}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Transitions                                                        */
/* ------------------------------------------------------------------ */
// Extra transition sections above the FLARE originals: the new themed packs and the earlier studio picks.
const TR_PACKS = ["Split & Strobe", "Warp & Spin", "Valentine & Romance", "Anime Energy", "Light Leaks & Flash"].map((g) => [g, TRANSITIONS.filter((x) => x.pack === g).map((x) => x.id)]);
const STUDIO_PICKS = TRANSITIONS.filter((x) => x.fx && !x.group && !x.pack && !x.hidden && (x.cat === "Library" || x.cat === "Templates")).map((x) => x.id);
const TRANSITION_GROUPS = [...TR_PACKS, ["Studio Picks", STUDIO_PICKS], ...TRANSITION_REF_GROUPS].filter(([, ids]) => ids.length);

function TransitionsPanel() {
  const sel = useUI((u) => u.selectedId);
  const edge = "in";
  const dur = 0.8;
  return (
    <div className="panel">
      <PanelHead title="Transitions" />
      <LibrarySections
        kind="transitions"
        groups={TRANSITION_GROUPS}
        all={TRANSITIONS}
        renderCard={(tr, i) => (
          <FxCard
            key={tr.id}
            kind="transition"
            item={tr}
            index={i}
            onApply={() => applyTransition(sel, tr.id, edge, tr.dur && dur === 0.8 ? tr.dur : dur)}
            dragPayload={{ type: "transition", id: tr.id, duration: tr.dur && dur === 0.8 ? tr.dur : dur }}
            onDragStart={setDrag}
          />
        )}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Color                                                              */
/* ------------------------------------------------------------------ */
const COLOR_CONTROLS = [
  ["exposure", "Exposure", -1, 1],
  ["contrast", "Contrast", -1, 1],
  ["saturation", "Saturation", -1, 1],
  ["temperature", "Temperature", -1, 1],
  ["tint", "Tint", -1, 1],
  ["hue", "Hue", -180, 180],
  ["vignette", "Vignette", 0, 1],
];

export function ColorPanel({ embedded = false }) {
  useProject();
  const t = useUI((u) => u.version) && tier();
  useUI((u) => u.selectedId);
  const clip = selectedClip();
  const visual = clip && !["audio", "text"].includes(clip.kind);
  return (
    <div className={embedded ? "panel panel--embedded" : "panel"}>
      {!embedded && <PanelHead title="Color" />}
      {!visual ? (
        <Empty title="Select a visual clip">
          Choose a video, image or background clip on the timeline to grade it.
        </Empty>
      ) : (
        <>
          <div className={`panel__block ${t < 2 ? "is-locked" : ""}`}>
            <h3 className="panel__sub">
              Color grading {t < 2 && <LockedBadge tier={2} />}
            </h3>
            {COLOR_CONTROLS.map(([k, label, min, max]) => (
              <Slider
                key={k}
                label={label}
                value={clip.color[k] || 0}
                min={min}
                max={max}
                step={k === "hue" ? 1 : 0.01}
                disabled={t < 2}
                format={(v) =>
                  k === "hue"
                    ? `${Math.round(v)}°`
                    : `${v > 0 ? "+" : ""}${Math.round(v * 100)}`
                }
                onChange={(v) =>
                  setClip(clip.id, (c) => void (c.color[k] = v), {
                    history: false,
                  })
                }
              />
            ))}
            {t < 2 && (
              <button
                className="unlock-btn"
                onClick={() => requireFeature("colorGrading")}
              >
                Unlock colour grading
              </button>
            )}
            <button
              className="link-btn"
              onClick={() =>
                setClip(
                  clip.id,
                  (c) =>
                    void (c.color = {
                      exposure: 0,
                      contrast: 0,
                      saturation: 0,
                      temperature: 0,
                      tint: 0,
                      hue: 0,
                      vignette: 0,
                    }),
                )
              }
            >
              Reset adjustments
            </button>
          </div>
          <h3 className="panel__sub">
            Cinematic LUTs{" "}
            {t < 3 ? <LockedBadge tier={3} /> : <TierBadge tier={3} />}
          </h3>
          <div className="lut-grid">
            <button
              className={`lut-card ${!clip.lut ? "is-active" : ""}`}
              onClick={() => setClip(clip.id, (c) => void (c.lut = null))}
            >
              <span
                className="lut-card__sw"
                style={{ background: "#2a2a3a" }}
              />
              None
            </button>
            {LUTS.map((l) => (
              <button
                key={l.id}
                className={`lut-card ${clip.lut === l.id ? "is-active" : ""} ${t < 3 ? "is-locked" : ""}`}
                onClick={() =>
                  requireFeature("cinematicColor") &&
                  setClip(clip.id, (c) => void (c.lut = l.id))
                }
              >
                <span
                  className="lut-card__sw"
                  style={{ background: gradient(l.swatch, "135deg") }}
                />
                {l.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Split screen                                                       */
/* ------------------------------------------------------------------ */
function SplitPanel() {
  return (
    <div className="panel">
      <PanelHead title="Split Screen" />
      <ol className="steps">
        <li>Stack clips on V1, V2 (and V3, V4) at the same time.</li>
        <li>Move the playhead over them.</li>
        <li>Pick a layout — each layer fills a frame.</li>
      </ol>
      <div className="split-grid">
        {SPLIT_LAYOUTS.map((l) => (
          <button
            key={l.id}
            className="split-card"
            onClick={() => applySplitLayout(l.id)}
          >
            <span className="split-card__diagram">
              {l.slots.map((s, i) => (
                <i
                  key={i}
                  style={{
                    left: `${s.x * 100}%`,
                    top: `${s.y * 100}%`,
                    width: `${s.w * 100}%`,
                    height: `${s.h * 100}%`,
                  }}
                >
                  {i + 1}
                </i>
              ))}
            </span>
            {l.name}
          </button>
        ))}
      </div>
      <button className="link-btn" onClick={clearSplitLayout}>
        Reset layout at playhead
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* All tools                                                          */
/* ------------------------------------------------------------------ */
function ToolsPanel() {
  const t = useUI((u) => u.version) && tier();
  const all = [
    ...MAIN_TOOLS.map((x) => ({
      ...x,
      tier: 1,
      desc: {
        media: "Import and organise footage",
        titles: "Animated text & captions",
        audio: "Music, voice-over & mixer",
        effects: "Filters and looks",
        transitions: "Scene changes",
      }[x.id],
    })),
    ...MORE_TOOLS,
  ];
  const inspectorTools = [
    ["Trim & Split", "Drag clip edges · press S to split", 1],
    ["Speed", "Slow motion & time-lapse in the Inspector", 2],
    ["Keyframes", "Animate position, scale, rotation, opacity", 2],
    ["Masks", "Circle, rectangle, diamond masks", 2],
    ["Blend modes", "Screen, multiply, overlay compositing", 3],
    ["Pro audio", "Fades and 2-band EQ per clip", 3],
  ];
  return (
    <div className="panel">
      <PanelHead title="All Tools" />
      <div className="tools-grid">
        {all.map((x) => (
          <button
            key={x.id}
            className={`tool-tile ${x.tier > t ? "is-locked" : ""} ${x.id === "ai" ? "is-ai" : ""}`}
            onClick={() => setUI({ panel: x.id })}
          >
            <span className="tool-tile__icon">
              <Icon name={x.icon} size={18} strokeWidth={1.5} />
            </span>
            <strong>
              {x.label}{" "}
              {x.tier > t ? (
                <LockedBadge tier={x.tier} />
              ) : (
                <TierBadge tier={x.tier} />
              )}
            </strong>
            <span>{x.desc}</span>
          </button>
        ))}
      </div>
      <h3 className="panel__sub">In the Inspector & Timeline</h3>
      <ul className="tool-list">
        {inspectorTools.map(([n, d, tr]) => (
          <li key={n}>
            <strong>
              {n} {tr > t ? <LockedBadge tier={tr} /> : <TierBadge tier={tr} />}
            </strong>
            <span>{d}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Templates — split-screen layouts                                    */
/* ------------------------------------------------------------------ */
/** Split-screen templates by category (number of frames). Every template appears exactly once. */
const TEMPLATE_GROUPS = [
  ["Split Screen · 2 Frames", (n) => n === 2],
  ["Split Screen · 3 Frames", (n) => n === 3],
  ["Split Screen · 4 Frames", (n) => n === 4],
  ["Split Screen · 5+ Frames", (n) => n >= 5],
  ["Other", (n) => n < 2],
];

const isRectSlot = (pts) => pts.length === 4 && pts.every(([x, y]) => pts.filter(([a]) => Math.abs(a - x) < 1e-3).length === 2 && pts.filter(([, b]) => Math.abs(b - y) < 1e-3).length === 2);
const SHOW_GROUPS = ["Slideshow · 1 Photo", "Slideshow · 2 Photos", "Slideshow · 3 Photos", "Slideshow · 4 Photos", "Slideshow · Multi-Photo"];
const SPLIT_GROUPS = [
  ...SHOW_GROUPS.map((g) => [g, SPLIT_TEMPLATES.filter((t) => t.group === g).map((t) => t.id)]),
  ...TEMPLATE_GROUPS.map(([head, test]) => [head.replace("Split Screen · ", ""), SPLIT_TEMPLATES.filter((tpl) => !tpl.anim && test(tpl.slots.length)).map((t) => t.id)]),
].filter(([, ids]) => ids.length);
const SPLIT_EXTRA = [
  ["Photo Slideshows", SPLIT_TEMPLATES.filter((t) => t.anim).map((t) => t.id)],
  ["Grid", SPLIT_TEMPLATES.filter((t) => !t.anim && t.slots.length > 1 && t.slots.every(isRectSlot)).map((t) => t.id)],
  ["Diagonal & Shapes", SPLIT_TEMPLATES.filter((t) => !t.anim && t.slots.some((sl) => !isRectSlot(sl))).map((t) => t.id)],
];

function TemplatesPanel() {
  return (
    <div className="panel">
      <PanelHead title="Split Screen & Slideshows" />
      <LibrarySections
        kind="split screens"
        groups={SPLIT_GROUPS}
        all={SPLIT_TEMPLATES}
        extra={SPLIT_EXTRA}
        gridClass="fxc-grid spc-grid"
        renderCard={(tpl) => <SplitCard key={tpl.id} tpl={tpl} onApply={() => addSplitClip(tpl.id)} onDragStart={setDrag} />}
      />
    </div>
  );
}

function FiltersPanelHost() {
  return <FiltersPanel onDragStart={setDrag} />;
}

export default function ToolPanel() {
  const panel = useUI((u) => u.panel);
  const P =
    {
      media: MediaPanel,
      stock: StockPanel,
      titles: TitlesPanel,
      effects: EffectsPanel,
      filters: FiltersPanelHost,
      transitions: TransitionsPanel,
      templates: TemplatesPanel,
      ai: AIPanel,
      props: PropertiesPanel,
      tools: ToolsPanel,
      studio: StudioPanel,
    }[panel] || MediaPanel;
  return (
    <aside className="toolpanel">
      <div className="toolpanel__scroll">
        <P />
      </div>
      <PanelResizer side="left" />
    </aside>
  );
}

/** Ids each library panel actually lists (Universal Search only offers items you can find there). */
export function libraryVisibleIds() {
  const ids = (groups) => new Set(groups.flatMap(([, l]) => l.map((x) => (typeof x === "string" ? x : x.id))));
  return {
    transitions: ids(TRANSITION_GROUPS),
    effects: ids(EFFECT_GROUPS),
    titles: new Set([...ids(TITLE_REF_GROUPS), "default"]),
  };
}
