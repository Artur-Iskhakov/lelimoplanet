// 🐚 The shell button of the HUD and the Shore page (docs/specs/glowside.md, slice 1). Only with the NEW_LANDS switch on.
// Pictures first: a thing not found yet is the same shape in grey. Almost no text; every word is in SHORE_TEXT below.
import './shore.css';
import { useEffect, useRef } from 'preact/hooks';
import { NEW_LANDS, POOL_COUNT, SHELL_COUNT, SHORE_ANIMALS, shoreExplorer, type ShoreAnimal, type ShoreKind } from '../../../shared/shore';
import { isCalm } from '../calm';
import { LABELS } from '../whySo';
import { ui, useUI } from './store';

/** The key that opens and closes the page (the mouse is locked while playing). */
export const SHORE_KEY = 'Digit5';
/** Every word of the button and the page. The animals have WORKING names (Lev picks the final ones): change them here only. */
export const SHORE_TEXT = {
  title: 'Tide Shore', button: 'Shore page', close: 'Close',
  pools: 'Pools', shells: 'Shells', animals: 'Animals', arch: 'Sea Arch', stamp: 'Shore Explorer',
  pool: 'Pool', shell: 'Shell', found: 'found', notYet: 'not found yet', unknown: '?', tick: '✓',
  /** the science label beside "Animals" (science/claims.json `shore-animals-local` is FICTION) */
  madeUp: 'Made-up animals',
  animalNames: { sidewalker: 'Side-walker', poolflower: 'Pool flower', rockhat: 'Rock hat', shellwalker: 'Shell-walker' } as Record<ShoreAnimal, string>,
};
type IconName = 'pool' | 'shell' | 'arch' | 'stamp' | ShoreAnimal;

export function openShore() { if (!NEW_LANDS || !ui.state.you || ui.state.intro >= 0) return; ui.set({ shoreOpen: true }); if (document.pointerLockElement) document.exitPointerLock(); }
/** the page was just closed: the shell button takes the focus back when it is drawn again */
let focusBack = false;
export function closeShore() { if (!ui.state.shoreOpen) return; focusBack = true; ui.set({ shoreOpen: false }); ui.onClose(); }
/** With the mouse locked the child is playing, and the button may still hold the focus (it gets it back when the page closes):
 *  Enter and Space belong to the game then (talk, jump) and must not press the button. Key 5 opens the page while playing. */
function gameKeys(e: KeyboardEvent) { if (document.pointerLockElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }
export function toggleShore() { if (ui.state.shoreOpen) closeShore(); else openShore(); }

/** The pictures (48 px drawings; `a`, `b`, `c` are the three colours of a picture, all grey while it is not found). */
function Icon({ k }: { k: IconName }) {
  const body = (() => {
    switch (k) {
      case 'pool': return <><ellipse class="c" cx="24" cy="27" rx="21" ry="14" /><ellipse class="a" cx="24" cy="27" rx="16" ry="10" /><path class="b" d="M14 26 q4 -3 8 0 t8 0" fill="none" stroke-width="2" /></>;
      case 'shell': return <><path class="a" d="M24 42 L6 22 A19 19 0 0 1 42 22 Z" /><path class="b" d="M24 40 L12 15 M24 40 L24 9 M24 40 L36 15" fill="none" stroke-width="2.5" /><rect class="c" x="18" y="38" width="12" height="6" rx="2" /></>;
      case 'arch': return <><path class="a" d="M4 44 V22 Q4 5 25 5 Q44 5 44 22 V44 H33 V26 Q33 17 24 17 Q15 17 15 26 V44 Z" /><path class="b" d="M6 30 H14 M34 20 H43 M10 14 H22" fill="none" stroke-width="2" /></>;
      case 'sidewalker': return <><path class="b" d="M10 30 L3 36 M12 34 L6 42 M38 30 L45 36 M36 34 L42 42 M17 20 V11 M31 20 V11" fill="none" stroke-width="2.5" /><ellipse class="a" cx="24" cy="28" rx="14" ry="9" /><circle class="a" cx="7" cy="20" r="5" /><circle class="a" cx="41" cy="20" r="5" /><circle class="c" cx="17" cy="10" r="3.2" /><circle class="c" cx="31" cy="10" r="3.2" /></>;
      case 'poolflower': return <><path class="b" d="M24 26 L8 10 M24 26 L16 5 M24 26 L24 3 M24 26 L32 5 M24 26 L40 10 M24 26 L5 20 M24 26 L43 20" fill="none" stroke-width="4" stroke-linecap="round" /><path class="a" d="M16 44 Q14 26 24 24 Q34 26 32 44 Z" /><ellipse class="c" cx="24" cy="26" rx="6" ry="3" /></>;
      case 'rockhat': return <><ellipse class="c" cx="24" cy="38" rx="21" ry="7" /><path class="a" d="M7 36 L26 9 L42 36 Z" /><path class="b" d="M26 9 L16 36 M26 9 L25 36 M26 9 L34 36" fill="none" stroke-width="2" /></>;
      case 'shellwalker': return <><path class="b" d="M12 36 L5 43 M18 38 L14 45 M9 30 V20 M15 30 V20" fill="none" stroke-width="2.5" /><circle class="c" cx="9" cy="19" r="3" /><circle class="c" cx="15" cy="19" r="3" /><ellipse class="c" cx="14" cy="33" rx="8" ry="5" /><circle class="a" cx="29" cy="26" r="15" /><path class="b" d="M29 26 m0 -9 a9 9 0 1 1 -9 9 a6 6 0 1 1 6 6 a3 3 0 1 1 3 -3" fill="none" stroke-width="2.5" /></>;
      default: return <><circle class="a" cx="24" cy="24" r="21" /><path class="c" d="M24 9 L28 19 L39 20 L31 27 L33 38 L24 32 L15 38 L17 27 L9 20 L20 19 Z" /></>;
    }
  })();
  return <svg class={`shoreicon i-${k}`} viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">{body}</svg>;
}
const iconOf = (kind: ShoreKind, i: number): IconName => (kind === 'seen' ? SHORE_ANIMALS[i] : kind === 'chest' ? 'arch' : kind);

/** The HUD shell button (64 px). The newest find flies into it (in Calm lights it just lands there). */
export function ShoreDock() {
  const s = useUI(), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { // after the page closes: the focus goes back to where it came from
    if (!focusBack || s.shoreOpen) return;
    focusBack = false;
    btn.current?.focus({ preventScroll: true });
  });
  if (!NEW_LANDS || !s.you || s.intro >= 0) return null;
  if (s.shoreOpen || s.glowOpen || s.labOpen || s.libraryOpen || s.rulesOpen || s.journalOpen || s.clanOpen || s.toyGame || s.toyAlbum || s.toyMenu || s.progressOpen || s.newsOpen || s.grownupsOpen || s.deleteOpen) return null;
  const sh = s.you.shore, n = (sh?.pools.length ?? 0) + (sh?.shells.length ?? 0) + (sh?.seen.length ?? 0) + (sh?.arch ? 1 : 0);
  return (
    <div class="shoredock" data-testid="shoredock" data-found={n}>
      {s.shoreNew && <span class={`shorefly${isCalm() ? ' calm' : ''}`} key={s.shoreNew.n} data-testid="shorefly"><Icon k={iconOf(s.shoreNew.kind, s.shoreNew.i)} /></span>}
      <button type="button" id="h-shore" class="shorebtn" ref={btn} aria-label={SHORE_TEXT.button} title={SHORE_TEXT.button} aria-haspopup="dialog" aria-keyshortcuts="5" onClick={openShore} onKeyDown={gameKeys}>
        <Icon k="shell" /><span class="key" aria-hidden="true" data-key="5" />
      </button>
    </div>
  );
}

function Tile({ k, on, label, name }: { k: IconName; on: boolean; label: string; name?: string }) {
  return (
    <li class={`shoretile ${on ? 'on' : 'off'}`} data-on={on ? '1' : '0'}>
      <span role="img" aria-label={`${label}: ${on ? SHORE_TEXT.found : SHORE_TEXT.notYet}`}><Icon k={k} /></span>
      {/* found or not is said by a mark with its own shape, never by colour alone: a tick in a disc, or a "?" in a square */}
      <i class="shoremark" aria-hidden="true" data-mark={on ? 'tick' : 'q'}>{on ? SHORE_TEXT.tick : SHORE_TEXT.unknown}</i>
      {name !== undefined && <small aria-hidden="true">{name || '\u00a0'}</small>}
    </li>
  );
}

export function ShorePage() {
  const s = useUI(), closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (s.shoreOpen) closeBtn.current?.focus(); }, [s.shoreOpen]);
  if (!NEW_LANDS || !s.shoreOpen) return null;
  const sh = s.you?.shore, pools = sh?.pools ?? [], shells = sh?.shells ?? [], seen = sh?.seen ?? [], stamp = shoreExplorer(sh);
  const T = SHORE_TEXT, list = (n: number) => Array.from({ length: n }, (_, i) => i);
  return (
    <div class="overlay dim shoreov">
      {/* the only control is Close: Tab stays on it */}
      <div id="shore-page" class="panel shorepage" role="dialog" aria-modal="true" aria-labelledby="shore-title" onKeyDown={e => { if (e.key === 'Tab') { e.preventDefault(); closeBtn.current?.focus(); } }}>
        <div class="shorehead">
          <h2 id="shore-title"><Icon k="shell" /> {T.title}</h2>
          <span class={`shorestamp ${stamp ? 'on' : 'off'}`} data-testid="shore-stamp" data-on={stamp ? '1' : '0'} role="img" aria-label={`${T.stamp}: ${stamp ? T.found : T.notYet}`}><Icon k="stamp" />{stamp && <b aria-hidden="true">{T.stamp}</b>}</span>
          <button type="button" class="shoreclose" ref={closeBtn} aria-label={T.close} title={T.close} onClick={closeShore}>✕</button>
        </div>
        <h3>{T.pools} <small>{pools.length} / {POOL_COUNT}</small></h3>
        <ul class="shoregrid" data-testid="shore-pools">{list(POOL_COUNT).map(i => <Tile k="pool" on={pools.includes(i)} label={`${T.pool} ${i + 1}`} />)}</ul>
        <h3>{T.shells} <small>{shells.length} / {SHELL_COUNT}</small></h3>
        <ul class="shoregrid" data-testid="shore-shells">{list(SHELL_COUNT).map(i => <Tile k="shell" on={shells.includes(i)} label={`${T.shell} ${i + 1}`} />)}</ul>
        <div class="shorerow">
          <div>
            <h3>{T.animals} <small>{seen.length} / {SHORE_ANIMALS.length}</small> <span class="shorelabel" data-testid="shore-fiction" data-label="FICTION">{LABELS.FICTION.icon} {T.madeUp} {LABELS.FICTION.shape}</span></h3>
            <ul class="shoregrid shorebig" data-testid="shore-animals">{SHORE_ANIMALS.map(a => <Tile k={a} on={seen.includes(a)} label={seen.includes(a) ? T.animalNames[a] : `${T.animals} ${SHORE_ANIMALS.indexOf(a) + 1}`} name={seen.includes(a) ? T.animalNames[a] : ''} />)}</ul>
          </div>
          <div>
            <h3>{T.arch}</h3>
            <ul class="shoregrid shorebig" data-testid="shore-arch"><Tile k="arch" on={!!sh?.arch} label={T.arch} name={sh?.arch ? T.arch : ''} /></ul>
          </div>
        </div>
      </div>
    </div>
  );
}
