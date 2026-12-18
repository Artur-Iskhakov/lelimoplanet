// 🪰 The pet fly dock of the game tab (docs/specs/fly-pet.md §6-§7, FC-06 / FC-07).
// Shown only after the fly was released in the Lab. Buttons only: no text input anywhere. It never pulses, badges or
// shows a dot (safety S5), and no line here is a reminder. All strings come from the one table in ../flyPet.ts.
import './flypet.css';
import { bandAllowed } from '../../../shared/flypet';
import { BAND_COLORS, PET_TEXT, petText, type PetTextKey } from '../flyPet';
import { WhyChip } from '../whySo';
import { ui, useUI } from './store';

const GAP_MS = 1050; // the server takes one flypet message a second (FLY_MIN_GAP_S)
let lastSent = -1e9;
function send(m: Parameters<typeof ui.send>[0]) {
  const now = performance.now();
  if (now - lastSent < GAP_MS) return false;
  lastSent = now; ui.send(m);
  return true;
}
const pet = () => ui.state.you?.pet;
/** FC-06: the pet button and its key: send the fly home / call it back. */
export function petToggle() { const p = pet(); return !!p?.released && send({ t: 'flypet', act: p.out ? 'home' : 'out' }); }
/** FC-07: level 2: ask for the Moonwalk (it plays when the server says ok). */
export function petTrick() { const p = pet(); return !!p?.released && p.out && p.level >= 2 && send({ t: 'flypet', act: 'trick' }); }
export function petBand(band: number) { const p = pet(); return !!p?.released && bandAllowed(band, p.level) && p.band !== band && send({ t: 'flypet', act: 'band', band }); }

/** The band key: the next colour (no band -> teal -> orange -> violet -> no band). */
export function petBandNext() { const p = pet(); return !!p?.released && p.out && p.level >= 2 && petBand((p.band + 1) % BAND_COLORS.length); }

const isLittle = () => { try { return localStorage.getItem('leo.little') === '1'; } catch { return false; } };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function FlyPetDock() {
  const s = useUI(), p = s.you?.pet;
  if (!p?.released || s.intro >= 0) return null;
  // any panel but the little tap menu covers the field: the dock steps aside
  if (s.labOpen || s.libraryOpen || s.rulesOpen || s.journalOpen || s.clanOpen || s.toyGame || s.toyAlbum || s.progressOpen || s.newsOpen || s.grownupsOpen || s.deleteOpen) return null;
  const little = s.toyMenu || isLittle();
  const lvl2 = p.out && p.level >= 2;
  const more = `${petText('honest')} ${petText('levels')} ${petText('grown')}`;
  return (
    <div class={`petdock${little ? ' little' : ''}`} data-testid="petdock" data-out={p.out ? '1' : '0'} data-level={p.level}>
      <WhyChip claims={PET_TEXT.why.claims} line={petText('why')} more={more} label={PET_TEXT.why.label} lang="en" links={false} name="robot fly" />
      {lvl2 && (
        <fieldset class="petbands" aria-label={petText('band')}>
            <span class="key" aria-hidden="true">4</span>
            {[0, 1, 2, 3].map(b => (
              <button type="button" class="petband" data-band={b} aria-pressed={p.band === b} aria-label={petText(`band${b}` as PetTextKey)} title={petText(`band${b}` as PetTextKey)}
                style={b ? { background: hex(BAND_COLORS[b]) } : undefined} onClick={() => petBand(b)}>{b ? '' : '✕'}</button>
            ))}
        </fieldset>
      )}
      {lvl2 && (
        <button type="button" class="petbtn" data-testid="pet-trick" aria-label={petText('trick')} title={petText('trick')} onClick={() => petTrick()}>
          <span class="key">3</span><span aria-hidden="true">🌙</span>
        </button>
      )}
      <button type="button" class="petbtn" data-testid="pet-toggle" aria-pressed={p.out} aria-label={petText(p.out ? 'home' : 'call')} title={petText(p.out ? 'home' : 'call')} onClick={() => petToggle()}>
        <span class="key">2</span><span aria-hidden="true">🪰</span><span class="st" aria-hidden="true">{p.out ? '' : '🏠'}</span>
      </button>
    </div>
  );
}
