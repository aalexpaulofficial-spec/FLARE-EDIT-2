/*
 * Clip Settings (top toolbar) — the selected clip's properties.
 * Shows the full Inspector for whatever is selected on the timeline (video, audio, image,
 * title, effect…), and the project settings when nothing is selected. It follows the
 * selection automatically; AI tools live in the AI Tools panel.
 */
import { useUI, useProject, setUI } from '../store.js';
import Inspector from './Inspector.jsx';

const KIND = { video: 'Video', audio: 'Audio', image: 'Image', text: 'Title', effect: 'Effect layer', mograph: 'Motion graphic', split: 'Split screen', generated: 'Generated', color: 'Colour' };

export default function PropertiesPanel() {
  const selectedId = useUI((u) => u.selectedId);
  const clip = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const aiCapable = clip && (clip.kind === 'video' || clip.kind === 'image');
  return (
    <div className="panel panel--props aix">
      <div className="aix-props props-panel">
        <div className="aix-props__head">
          <span>{clip ? `${KIND[clip.kind] || 'Clip'} properties` : 'Project properties'}</span>
          {clip && <b>{(clip.name || clip.kind).replace(/\.[a-z0-9]{2,4}$/i, '')}</b>}
          {aiCapable && (
            <button type="button" className="props-panel__ai" onClick={() => setUI({ panel: 'ai' })} title="Open AI Tools for this clip (Object Remover, Portrait Cutout, Relight, Face Mosaic…)">
              AI Tools ›
            </button>
          )}
        </div>
        <Inspector />
      </div>
    </div>
  );
}
