import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const WatermarkStudio = lazy(() => import('./WatermarkStudio.jsx'));
import { useUI, setUI, useProject, projectDuration, ASPECTS, update, dismissToast } from '../store.js';
import { editionById, FEATURE_TIER } from '../features.js';
import { setVersion, tier, requireFeature } from '../actions.js';
import { engine, exportFormats } from '../engine/engine.js';
import { exportProject, canExportOffline, encodableVideoCodecs, CODEC_LABEL, videoBitrate, memoryBudget, sourceShortSide } from '../engine/exporter.js';
import { formatTC, FPS_OPTIONS } from '../timeStore.js';
import { gradient } from '../../lib/color.js';
import { FxPreviewModal, TitlePreviewModal, SplitPreviewModal } from './FxLibrary.jsx';
import { VfxPreviewModal } from './VfxLibrary.jsx';
import { PricingPanel } from './Pricing.jsx';
import ProjectsHome from './ProjectsHome.jsx';
import AboutUpdates from './AboutUpdates.jsx';

function Shell({ children, onClose, wide }) {
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal--wide' : ''}`} role="dialog" aria-modal="true">
        {onClose && (
          <button className="modal__x" onClick={onClose} aria-label="Close">
            ×
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function UpgradeModal({ modal }) {
  const e = editionById(modal.edition);
  const close = () => setUI({ modal: null });
  return (
    <Shell onClose={close} wide>
      <PricingPanel initial={e.id} title={`${modal.label} is part of ${e.name}`} sub={`Unlock ${e.name} (${e.v}) to use it — your project stays exactly as it is. Higher plans include everything below them.`} />
    </Shell>
  );
}

/** Export / project resolutions (id = short side). 2K needs PRO; 4K, 8K and 10K need ULTRA. */
export const RES = [
  { id: '720', label: '720p HD', long: 1280, tier: 1 },
  { id: '1080', label: '1080p Full HD', long: 1920, tier: 1 },
  { id: '1440', label: '1440p 2K', long: 2560, tier: 3, feature: 'export2k' },
  { id: '2160', label: '2160p 4K', long: 3840, tier: 4, feature: 'export4k' },
  { id: '4320', label: '4320p 8K', long: 7680, tier: 4, feature: 'export4k' },
  { id: '5760', label: '5760p 10K', long: 10240, tier: 4, feature: 'export4k' },
];
export const RES_SHORT = { 720: '720P', 1080: '1080P', 1440: '2K', 2160: '4K', 4320: '8K', 5760: '10K' };
export const planTag = (t) => (t >= 4 ? 'ULTRA' : t >= 3 ? 'PRO' : t >= 2 ? 'PLUS' : '');

const fmtDur = (s) => {
  const t = Math.max(0, Math.round(s));
  const m = Math.floor(t / 60);
  return m ? `${m}m ${t % 60}s` : `${t}s`;
};
const fmtSize = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1048576 ? `${Math.max(1, Math.round(b / 1048576))} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const BITRATES = [
  { id: 'high', label: 'Recommended', bpp: 0.23 },
  { id: 'draft', label: 'Low (smaller file)', bpp: 0.12 },
  { id: 'max', label: 'High (best quality)', bpp: 0.4 },
];

function Chev({ open }) {
  return (
    <svg className={`xp-chev ${open ? 'is-open' : ''}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10l4-4 4 4" />
    </svg>
  );
}
function XpSelect({ label, value, onChange, children, disabled }) {
  return (
    <label className="xp-field">
      <span className="xp-field__lab">{label}</span>
      <span className="xp-select">
        <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
          {children}
        </select>
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M4.5 6.5h7L8 10z" />
        </svg>
      </span>
    </label>
  );
}
const XIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

function ExportModal() {
  const p = useProject();
  const share = useUI((u) => !!u.modal?.share);
  const [shareMsg, setShareMsg] = useState('');
  const offline = useMemo(() => canExportOffline(), []);
  const recFormats = useMemo(() => (offline ? [] : exportFormats()), [offline]);
  // Export frame rate: 30 or 60 fps (independent of the editing frame rate).
  const [fps, setFps] = useState(() => ((p.fps || 30) >= 50 ? 60 : 30));
  const job = useRef(null);
  const [fmt, setFmt] = useState(offline ? 'mp4' : recFormats[0]?.id);
  // Resolution = the short side of the frame (16:9 → 1280×720 … 3840×2160 4K, 7680×4320 8K, 10240×5760 10K).
  // Starts at the sharpest clip's own resolution (4K footage → 4K), never below the project setting, as far
  // as the plan allows — so footage is never scaled down unless the user picks a smaller size.
  const need = useMemo(() => sourceShortSide(p, ASPECTS), []); // eslint-disable-line react-hooks/exhaustive-deps
  const srcRes = need ? RES.find((r) => Number(r.id) >= need) || RES[RES.length - 1] : null;
  const [res, setRes] = useState(() => {
    const allowed = RES.filter((r) => r.tier <= tier());
    const target = Math.max(RES.some((x) => x.id === p.resolution) ? Number(p.resolution) : 1080, srcRes ? Number(srcRes.id) : 0);
    return ([...allowed].reverse().find((r) => Number(r.id) <= target) || allowed[0]).id;
  });
  const [hwState, setHwState] = useState('checking'); // checking · ok · unsupported
  const [quality, setQuality] = useState('high');
  const [codec, setCodec] = useState('');
  const [codecs, setCodecs] = useState([]);
  const [channels, setChannels] = useState(2);
  const [openV, setOpenV] = useState(true);
  const [openA, setOpenA] = useState(true);
  const [name, setName] = useState(() => (p.name || 'FLARE EDIT Export').replace(/[^\w\- ]+/g, '').trim() || 'FLARE EDIT Export');
  const [saveHandle, setSaveHandle] = useState(null);
  const [state, setState] = useState({ phase: 'setup', progress: 0, url: null, size: 0 });
  // Poster: the frame currently in the player.
  const poster = useMemo(() => {
    try {
      return engine.canvas?.toDataURL('image/jpeg', 0.82) || null;
    } catch {
      return null;
    }
  }, []);
  const dur = projectDuration(p);
  const T = tier();
  const close = () => {
    if (state.phase === 'rendering') return;
    if (state.url) URL.revokeObjectURL(state.url);
    setUI({ modal: null });
  };
  const [aw, ah] = ASPECTS[p.aspect];
  const k = Number(res) / Math.min(aw, ah);
  const W = Math.round((aw * k) / 2) * 2;
  const H = Math.round((ah * k) / 2) * 2;
  const recF = recFormats.find((x) => x.id === fmt);
  const ext = offline ? fmt : recF?.ext || 'webm';
  const fileName = `${name || 'FLARE EDIT Export'}.${state.ext || ext}`;
  const br = BITRATES.find((b) => b.id === quality);
  const outFps = offline ? fps : 30;
  const estBytes = (videoBitrate(W, H, outFps, quality) * dur) / 8 + ((channels === 1 ? 64e3 : 128e3) * dur) / 8;

  // Codecs this browser can really encode for the chosen container and size.
  useEffect(() => {
    if (!offline) return undefined;
    let live = true;
    setHwState('checking');
    encodableVideoCodecs(fmt, W, H, videoBitrate(W, H, fps, quality), fps).then((list) => {
      if (!live) return;
      setCodecs(list);
      setCodec((c) => (list.some((x) => x.codec === c) ? c : list[0]?.codec || ''));
      setHwState(list.length ? 'ok' : 'unsupported');
    });
    return () => {
      live = false;
    };
  }, [offline, fmt, W, H, fps, quality]);

  const pickLocation = async () => {
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: `${name}.${ext}`,
        types: [{ description: `${ext.toUpperCase()} video`, accept: { [ext === 'mp4' ? 'video/mp4' : 'video/webm']: [`.${ext}`] } }],
      });
      setSaveHandle(h);
      setName(h.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      if (e?.name !== 'AbortError') setShareMsg(`Couldn’t choose a location: ${e.message}`);
    }
  };

  const canPick = typeof window.showSaveFilePicker === 'function';
  const tooBig = offline && estBytes > memoryBudget();
  const start = async () => {
    if (!offline && !recF) return;
    let handle = saveHandle;
    if (tooBig && !handle) {
      if (!canPick) return;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: `${name}.${ext}`,
          types: [{ description: `${ext.toUpperCase()} video`, accept: { [ext === 'mp4' ? 'video/mp4' : 'video/webm']: [`.${ext}`] } }],
        });
        setSaveHandle(handle);
      } catch {
        return;
      }
    }
    setState({ phase: 'rendering', progress: 0, label: 'Preparing…' });
    const onProgress = (pr, label) => setState((s) => ({ ...s, progress: pr, label: label || s.label }));
    try {
      let blob;
      let outExt = ext;
      let info = null;
      if (offline) {
        job.current = { cancelled: false };
        const stream = handle && handle.name.toLowerCase().endsWith(`.${fmt}`) ? await handle.createWritable() : null;
        const out = await exportProject({ width: W, height: H, fps, container: fmt, quality, videoCodec: codec || undefined, channels, writable: stream }, onProgress, job.current);
        blob = out.blob || (await handle.getFile());
        if (!out.blob) info = { ...out, streamed: handle.name };
        outExt = out.ext;
        info ||= out;
      } else {
        const bitrate = videoBitrate(W, H, 30, quality);
        blob = await engine.exportVideo({ width: W, height: H, fps: 30, mimeType: recF.mime, bitrate }, onProgress);
      }
      const url = URL.createObjectURL(blob);
      let savedTo = null;
      if (info?.streamed) {
        savedTo = info.streamed;
      } else if (handle && handle.name.toLowerCase().endsWith(`.${outExt}`)) {
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        savedTo = handle.name;
      } else if (!share) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${name || 'FLARE EDIT Export'}.${outExt}`;
        a.click();
      }
      setState({ phase: 'done', progress: 1, url, size: blob.size, ext: outExt, info, blob, savedTo });
    } catch (e) {
      setState({ phase: e.message === 'cancelled' ? 'setup' : 'error', progress: 0, error: e.message });
    }
  };
  const cancel = () => (offline ? job.current && (job.current.cancelled = true) : engine.cancelExport());

  const doShare = async () => {
    const file = new File([state.blob], fileName, { type: state.blob.type || 'video/mp4' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: p.name || 'FLARE EDIT video' });
        setShareMsg('Shared.');
      } else {
        const a = document.createElement('a');
        a.href = state.url;
        a.download = fileName;
        a.click();
        setShareMsg('This browser can’t share files directly — the video was downloaded so you can send it.');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setShareMsg(`Sharing failed: ${e.message}`);
    }
  };

  const codecLabel = offline ? CODEC_LABEL[codec] || 'Auto' : recF?.label || '—';
  const summary = [
    ['Video Name', name || 'FLARE EDIT Export'],
    ['Duration', fmtDur(dur)],
    ['Size', `about ${fmtSize(estBytes)}`],
    ['Resolution', `${RES_SHORT[res]} · ${W}×${H}`],
    ['Bit rate', br.label],
    ['Codec', codecLabel],
    ['Format', ext],
    ['Frame rate', `${outFps} fps`],
    ['Channel Selection', channels === 1 ? 'Mono' : 'Stereo'],
  ];

  /* ---------- success ---------- */
  if (state.phase === 'done') {
    const c = state.info?.codecs;
    return (
      <div className="modal-scrim xp-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
        <div className="xp-done" role="dialog" aria-modal="true" aria-label="Export complete">
          {poster && <img className="xp-done__bg" src={poster} alt="" />}
          <button className="xp-x xp-done__x" onClick={close} aria-label="Close">
            <XIcon />
          </button>
          <div className="xp-done__body">
            <span className="xp-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6.5 12.5l3.5 3.5 7.5-8" />
              </svg>
            </span>
            <h2 className="xp-done__title">Export success</h2>
            <p className="xp-done__sub">
              {state.savedTo ? `Saved as ${state.savedTo}` : `${fileName} downloaded`} · {fmtSize(state.size)} · {W}×{H}
              {state.info ? ` · ${state.info.fps} fps · ${fmtDur(state.info.duration)}` : ''}
              {c ? ` · ${CODEC_LABEL[c.video] || c.video}${c.hasAudio ? ` + ${CODEC_LABEL[c.audio] || c.audio}` : ' · no audio'}` : ''}
            </p>
            <div className="xp-done__actions">
              <a className="xp-btn xp-btn--dark" href={state.url} target="_blank" rel="noopener noreferrer">
                Open video
              </a>
              <button className="xp-btn xp-btn--lime" onClick={doShare}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11.5" cy="4" r="1.8" />
                  <circle cx="4.5" cy="8" r="1.8" />
                  <circle cx="11.5" cy="12" r="1.8" />
                  <path d="M6.1 7.1 9.9 4.9M6.1 8.9l3.8 2.2" />
                </svg>
                Share
              </button>
            </div>
            {shareMsg && <p className="xp-done__note">{shareMsg}</p>}
          </div>
        </div>
      </div>
    );
  }

  const rendering = state.phase === 'rendering';
  return (
    <div className="modal-scrim xp-scrim" onPointerDown={(e) => e.target === e.currentTarget && !rendering && close()}>
      <div className={`xp ${rendering ? 'xp--progress' : ''}`} role="dialog" aria-modal="true" aria-label="Export">
        <header className="xp__head">
          <strong>{share ? 'Share' : 'Export'}</strong>
          {!rendering && (
            <button className="xp-x" onClick={close} aria-label="Close">
              <XIcon />
            </button>
          )}
        </header>

        <div className="xp__body">
          <div className="xp__poster">{poster ? <img src={poster} alt="Current frame" /> : <span>No preview</span>}</div>

          {dur <= 0 ? (
            <div className="xp__form">
              <p className="xp-note">Your timeline is empty — add some clips first.</p>
            </div>
          ) : rendering ? (
            <dl className="xp-sum">
              {summary.map(([a, b]) => (
                <div key={a}>
                  <dt>{a}</dt>
                  <dd>{b}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="xp__form">
              {state.phase === 'error' && <p className="xp-err">Export failed: {state.error}</p>}
              <label className="xp-field">
                <span className="xp-field__lab">Name</span>
                <input className="xp-input" value={name} onChange={(e) => setName(e.target.value.replace(/[\\/:*?"<>|]+/g, ''))} spellCheck={false} />
              </label>
              <div className="xp-field">
                <span className="xp-field__lab">Export to</span>
                <div className="xp-input xp-input--path">
                  <span>{saveHandle ? saveHandle.name : 'Your Downloads folder'}</span>
                  {'showSaveFilePicker' in window && (
                    <button type="button" onClick={pickLocation} title="Choose where to save" aria-label="Choose where to save">
                      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <path d="M1.5 4A1.5 1.5 0 0 1 3 2.5h3l1.5 1.6H13A1.5 1.5 0 0 1 14.5 5.6v6.9A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5z" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              <button type="button" className="xp-sec" onClick={() => setOpenV(!openV)} aria-expanded={openV}>
                Video settings <Chev open={openV} />
              </button>
              {openV && (
                <>
                  <XpSelect
                    label="Resolution"
                    value={res}
                    onChange={(v) => {
                      const pick = RES.find((x) => x.id === v);
                      if (!pick) return;
                      if (pick.tier > T && !requireFeature(pick.feature, `${pick.label} export`)) return;
                      setRes(pick.id);
                    }}
                  >
                    {RES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {RES_SHORT[x.id]}
                        {x.tier > T ? ` — ${planTag(x.tier)}` : ''}
                      </option>
                    ))}
                  </XpSelect>
                  <XpSelect label="Bit rate" value={quality} onChange={setQuality}>
                    {BITRATES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </XpSelect>
                  <XpSelect label="Codec" value={offline ? codec : 'rec'} onChange={setCodec} disabled={!offline || !codecs.length}>
                    {!offline ? (
                      <option value="rec">{recF?.label || 'Browser default'}</option>
                    ) : codecs.length ? (
                      codecs.map(({ codec: c, hardware }) => (
                        <option key={c} value={c}>
                          {CODEC_LABEL[c]} · {hardware ? 'GPU' : 'CPU'}
                        </option>
                      ))
                    ) : (
                      <option value="">{hwState === 'checking' ? 'Checking this device…' : 'Not supported'}</option>
                    )}
                  </XpSelect>
                  <XpSelect label="Format" value={fmt} onChange={setFmt}>
                    {offline
                      ? ['mp4', 'webm'].map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))
                      : recFormats.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.ext}
                          </option>
                        ))}
                  </XpSelect>
                  <XpSelect label="Frame rate" value={outFps} onChange={(v) => setFps(Number(v))} disabled={!offline}>
                    {(offline ? [30, 60] : [30]).map((v) => (
                      <option key={v} value={v}>
                        {v} fps
                      </option>
                    ))}
                  </XpSelect>
                </>
              )}

              <button type="button" className="xp-sec" onClick={() => setOpenA(!openA)} aria-expanded={openA}>
                Audio settings <Chev open={openA} />
              </button>
              {openA && (
                <XpSelect label="Channel Selection" value={channels} onChange={(v) => setChannels(Number(v))} disabled={!offline}>
                  <option value={2}>Stereo out</option>
                  <option value={1}>Mono out</option>
                </XpSelect>
              )}
              {!offline && !recFormats.length && <p className="xp-err">This browser can’t record video. Use Chrome, Edge or Firefox.</p>}
              {!offline && recFormats.length > 0 && (
                <p className="xp-note">This browser has no WebCodecs encoder, so it records in real time at 30 fps only. For frame-accurate 60 fps exports at 720p–4K use Chrome, Edge or the FLARE EDIT desktop app.</p>
              )}
              {offline && hwState === 'unsupported' && (
                <p className="xp-err">
                  This computer’s video encoder can’t export {RES_SHORT[res]} ({W}×{H}) at {fps} fps as {fmt.toUpperCase()}. Choose a lower resolution or frame rate, or another format — FLARE EDIT never lowers your settings on its own.
                </p>
              )}
              {srcRes && Number(srcRes.id) > Number(res) && (
                <p className="xp-note">
                  Your sharpest clip is {RES_SHORT[srcRes.id]}. Exporting at {RES_SHORT[res]} scales it down — choose {RES_SHORT[srcRes.id]} to keep every detail
                  {srcRes.tier > T ? ` (FLARE EDIT ${planTag(srcRes.tier)})` : ''}.
                </p>
              )}
              {offline && hwState === 'ok' && (
                <p className="xp-note xp-note--quality">
                  <b>{RES_SHORT[res]} quality:</b> {W}×{H}, {(videoBitrate(W, H, fps, quality) / 1e6).toFixed(1)} Mb/s
                  {Number(res) > 720 ? ` — ${Math.round((W * H) / (1280 * 720))}× the pixels and ${Math.round(videoBitrate(W, H, fps, quality) / videoBitrate(1280, 720, fps, quality))}× the bit rate of 720p` : ''}. Higher
                  resolution always means more detail, never less.
                  {need && Number(res) >= need * 1.5
                    ? ` Your footage is ${need}p, so it is enlarged with sharpening; titles, effects and graphics render at full ${RES_SHORT[res]} detail.`
                    : ''}
                </p>
              )}
              {offline && hwState === 'ok' && Number(res) >= 4320 && !codecs.find((x) => x.codec === codec)?.hardware && (
                <p className="xp-note">
                  {RES_SHORT[res]} is encoded on the CPU as {CODEC_LABEL[codec] || codec} — it takes longer than 4K. Play it with VLC, a modern browser or the Windows Media Player app.
                </p>
              )}
              {offline && hwState === 'ok' && (
                <p className="xp-note">
                  Encoder: {codecs.find((x) => x.codec === codec)?.hardware ? 'GPU (hardware accelerated)' : 'CPU (software)'} · {navigator.hardwareConcurrency || '?'} CPU threads · {(videoBitrate(W, H, fps, quality) / 1e6).toFixed(1)} Mb/s video
                </p>
              )}
              {tooBig && (
                <p className="xp-note">
                  {canPick
                    ? `This export is about ${fmtSize(estBytes)} — more than this browser can safely hold in memory. It will be written straight to a file: you’ll be asked where to save it${saveHandle ? ` (now: ${saveHandle.name})` : ''}.`
                    : `This export is about ${fmtSize(estBytes)} — more than this browser can safely hold in memory. Use Chrome or Edge (which can write straight to disk), or choose a lower resolution or frame rate.`}
                </p>
              )}
              {shareMsg && <p className="xp-note">{shareMsg}</p>}
            </div>
          )}
        </div>

        <footer className="xp__foot">
          {rendering ? (
            <>
              <span className="xp-pct">{Math.round(state.progress * 100)} %</span>
              <div className="xp-bar" role="progressbar" aria-valuenow={Math.round(state.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={state.label || 'Exporting'}>
                <span style={{ width: `${state.progress * 100}%` }} />
              </div>
              <span className="xp-stage">{state.label}</span>
              <button className="xp-btn xp-btn--dark" onClick={cancel}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <span className="xp-meta">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                  <rect x="2" y="3" width="12" height="10" rx="1.6" />
                  <path d="M2 6h12" />
                </svg>
                Duration: {fmtDur(dur)} | Size: about {fmtSize(estBytes)}
              </span>
              <button className="xp-btn xp-btn--lime" onClick={start} disabled={dur <= 0 || (!offline && !recF) || (offline && !codecs.length) || (tooBig && !canPick)}>
                <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v4A1.5 1.5 0 0 1 11.5 14h-7A1.5 1.5 0 0 1 3 12.5v-4A1.5 1.5 0 0 1 4.5 7zm1.5 0h3V5a1.5 1.5 0 0 0-3 0z" />
                </svg>
                {share ? 'Export & share' : 'Export'}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

/** Every shortcut the editor actually handles (see useShortcuts in EditorApp.jsx), grouped Filmora-style. */
export const SHORTCUT_GROUPS = [
  {
    id: 'play',
    title: 'Playback',
    icon: <path d="M5 3.5v9l7.5-4.5z" />,
    items: [
      [['Space'], 'Play / pause'],
      [['←'], 'Previous frame (Alt+← with a clip selected)'],
      [['→'], 'Next frame (Alt+→ with a clip selected)'],
      [['Shift', '←'], 'Back 10 frames'],
      [['Shift', '→'], 'Forward 10 frames'],
      [['↑'], 'Previous cut (nothing selected)'],
      [['↓'], 'Next cut (nothing selected)'],
      [['Home'], 'Go to start'],
      [['End'], 'Go to end'],
    ],
  },
  {
    id: 'edit',
    title: 'Editing',
    icon: <path d="M10.5 3.2 12.8 5.5 6 12.3H3.7V10zM3 14h10" />,
    items: [
      [[MOD, 'B'], 'Split at playhead'],
      [['Delete'], 'Delete selected clip'],
      [['Shift', 'Delete'], 'Ripple delete'],
      [[MOD, 'D'], 'Duplicate clip'],
      [['←', '→', '↑', '↓'], 'Picked on the preview: move it on screen 1 px (Shift = 10 px)'],
      [['←', '→'], 'Picked on the timeline: move the clip 1 frame (Shift = 10)'],
      [['↑', '↓'], 'Picked on the timeline: move the clip to the track above / below'],
      [['Double-click'], 'Edit a title’s text (canvas or timeline)'],
      [[MOD, 'Z'], 'Undo'],
      [[MOD, 'Shift', 'Z'], 'Redo'],
      [[MOD, 'Y'], 'Redo'],
    ],
  },
  {
    id: 'timeline',
    title: 'Timeline',
    icon: (
      <>
        <rect x="2" y="3.5" width="12" height="3.5" rx="1" />
        <rect x="2" y="9" width="8" height="3.5" rx="1" />
      </>
    ),
    items: [
      [['V'], 'Select tool (default)'],
      [['C'], 'Cut tool (also S)'],
      [['Z'], 'Zoom tool'],
      [['H'], 'Hand tool'],
      [['A'], 'Arrow tool (select forward)'],
      [['M'], 'Add marker'],
      [['+'], 'Zoom in'],
      [['−'], 'Zoom out'],
      [['Esc'], 'Deselect / close'],
    ],
  },
  {
    id: 'view',
    title: 'View',
    icon: (
      <>
        <rect x="2" y="3" width="12" height="9" rx="1.5" />
        <path d="M6 14h4" />
      </>
    ),
    items: [
      [['F'], 'Full-screen preview'],
      [['Double-click'], 'Play / pause in the viewer'],
      [['?'], 'Show keyboard shortcuts'],
    ],
  },
];

function ShortcutsModal() {
  const close = () => setUI({ modal: null });
  return (
    <Shell onClose={close} wide>
      <div className="ksc">
        <header className="ksc__head">
          <span className="ksc__badge" aria-hidden="true">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1.5" y="4" width="13" height="8.5" rx="1.6" />
              <path d="M4 6.6h.01M6.3 6.6h.01M8.6 6.6h.01M10.9 6.6h.01M4.6 9.8h6.8" />
            </svg>
          </span>
          <div>
            <h3>Keyboard shortcuts</h3>
            <p>Work faster in FLARE EDIT. Press <kbd>?</kbd> any time to open this panel.</p>
          </div>
        </header>
        <div className="ksc__grid">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.id} className="ksc__group">
              <h4>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {g.icon}
                </svg>
                {g.title}
              </h4>
              <ul>
                {g.items.map(([keys, label]) => (
                  <li key={label + keys.join()}>
                    <span>{label}</span>
                    <span className="ksc__keys">
                      {keys.map((k, i) => (
                        <kbd key={i}>{k}</kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function Modals() {
  const modal = useUI((u) => u.modal);
  if (!modal) return null;
  if (modal.type === 'upgrade') return <UpgradeModal modal={modal} />;
  if (modal.type === 'export') return <ExportModal />;
  if (modal.type === 'shortcuts') return <ShortcutsModal />;
  if (modal.type === 'projects') return <ProjectsHome modal={modal} />;
  if (modal.type === 'about') return <AboutUpdates />;
  if (modal.type === 'watermark')
    return (
      <Suspense fallback={null}>
        <WatermarkStudio modal={modal} />
      </Suspense>
    );
  if (modal.type === 'vfxpreview') return <VfxPreviewModal modal={modal} />;
  if (modal.type === 'fxpreview') return modal.kind === 'title' ? <TitlePreviewModal modal={modal} /> : modal.kind === 'split' ? <SplitPreviewModal modal={modal} /> : <FxPreviewModal modal={modal} />;
  return null;
}

/** Tone from the message: errors, removals, additions/changes, or plain info. */
function toneOf(t) {
  if (t.kind === 'error') return 'error';
  if (t.kind === 'success') return 'success';
  const text = `${t.title} ${t.detail || ''}`;
  if (/\b(delet|remov|cleared|emptied)/i.test(t.title)) return 'remove';
  if (/\b(added|pasted|copied|detached|applied|renamed|saved|created|exported|arranged|restored|duplicated|split|ready|done)\b/i.test(text)) return 'success';
  return 'info';
}
const TOAST_ICON = {
  success: <path d="M3.5 8.4 6.6 11.4 12.5 5" />,
  remove: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5" />,
  error: <path d="M8 4.5v4.2M8 11.3v.1M8 1.8l6.4 11.4H1.6z" />,
  info: <path d="M8 7.3v4.2M8 4.6v.1M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4z" />,
};

/** Premium FLARE EDIT toast: tone icon · title / detail · optional action · close · countdown line. */
function Toast({ t }) {
  const tone = toneOf(t);
  return (
    <div className={`lzt lzt--${tone}`} key={t.key} role={tone === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ '--dur': `${t.duration || 3600}ms` }}>
      <span className="lzt__icon" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {TOAST_ICON[tone]}
        </svg>
      </span>
      <div className="lzt__text">
        <strong>{t.title}</strong>
        {t.detail && <span>{t.detail}</span>}
      </div>
      {t.action && (
        <button
          type="button"
          className="lzt__action"
          onClick={() => {
            t.action.run();
            dismissToast();
          }}
        >
          {t.action.label}
        </button>
      )}
      <button type="button" className="lzt__x" onClick={dismissToast} aria-label="Dismiss notification">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
      <i className="lzt__timer" aria-hidden="true" />
    </div>
  );
}

export function Toasts() {
  const t = useUI((u) => u.toast);
  const busy = useUI((u) => u.busy);
  return (
    <>
      {busy && (
        <div className="busy">
          <span className="busy__spin" />
          <div>
            <strong>{busy.label}</strong>
            {busy.progress != null && (
              <span className="busy__bar">
                <i style={{ width: `${Math.round(busy.progress * 100)}%` }} />
              </span>
            )}
          </div>
        </div>
      )}
      {t && <Toast key={t.key} t={t} />}
    </>
  );
}

export { FEATURE_TIER };
