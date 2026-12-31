// 🚪 Neuro Lab, Worm Lab and Space Map open here, inside the game, not in a new browser tab. The player stays at the
// Institute (still shielded, still online); closing the lab shows the same Institute page again.
import { useEffect, useRef, useState } from 'preact/hooks';
import { LAB_CLOSE, LAB_READY } from './embed';
import { ui, useUI } from './store';
import { stopVoice } from './voice';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export const LAB_PAGES = {
  neurolab: { icon: '🪰', title: 'Neuro Lab' },
  wormlab: { icon: '🪱', title: 'Worm Lab' },
  spacemap: { icon: '🚀', title: 'Space Map' },
} as const;
export type LabPageId = keyof typeof LAB_PAGES;

/** The page's address: the little path for a little astronaut, and low graphics when the game itself runs on Low. */
export function labUrl(id: LabPageId, little = read('leo.little') === '1', low = read('leo.preset') === 'low') {
  const q = new URLSearchParams();
  if (little && id !== 'neurolab') q.set('path', 'little'); // the Neuro Lab asks the game itself (BroadcastChannel)
  if (id === 'neurolab') q.set('view', 'easy'); // simple words first; the full lab is one button away and is remembered (neuro/easy.ts)
  if (low) q.set('quality', 'low');
  return `/${id}.html${q.size ? `?${q}` : ''}`;
}
export const openLabPage = (id: LabPageId) => { stopVoice(); ui.set({ labPage: { id, url: labUrl(id) } }); }; // the lab may speak itself: never two voices at once
export const closeLabPage = () => ui.set({ labPage: null });

export function LabFrame() {
  const p = useUI().labPage;
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(''), [own, setOwn] = useState(''); // own = the lab shows its own house button
  useEffect(() => {
    if (!p) { setLoaded(''); setOwn(''); return; }
    const from = document.activeElement as HTMLElement | null;
    const on = (e: MessageEvent) => { 
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.t === LAB_CLOSE) closeLabPage(); else if (e.data?.t === LAB_READY) setOwn(p.url);
    };
    window.addEventListener('message', on);
    return () => { window.removeEventListener('message', on); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, [p]);
  if (!p) return null;
  const { icon, title } = LAB_PAGES[p.id], ready = loaded === p.url;
  return (
    <div id="labframe" role="dialog" aria-label={title}>
      <iframe ref={frame} key={p.url} src={p.url} title={title} allow="autoplay; fullscreen"
        onLoad={() => { setLoaded(p.url); frame.current?.contentWindow?.focus(); }} />
      {/* the door: at once on the click, gone when the page has its own loading picture */}
      <div class={`lf-door${ready ? ' open' : ''}`} aria-hidden={ready}>
        <span class="lf-ic" aria-hidden="true">{icon}</span><b>{title}</b>
      </div>
      {/* the way out while the lab loads, and when it did not load at all */}
      {own !== p.url && <button class="pill lf-out" onClick={closeLabPage}>← Molly Institute</button>}
    </div>
  );
}
