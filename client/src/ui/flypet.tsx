// 🪰 The pet fly dock of the game tab (docs/specs/fly-pet.md §6-§7, FC-06 / FC-07).
// Shown only after the fly was released in the Lab. Buttons only: no text input anywhere. It never pulses, badges or
// shows a dot (safety S5; S14: also not when a wing colour or the coat unlocks), and no line here is a reminder. It shows
// MY fly only: no level number, rank or list of other players' looks anywhere (S19). All strings come from the one table in ../flyPet.ts.
import './flypet.css';
import { FLY_BANDS, FLY_DANCE_GAP_S, bandAllowed, shellAllowed, tintAllowed } from '../../../shared/flypet';
import { BAND_COLORS, PET_TEXT, TINT_COLORS, petText, type PetTextKey } from '../flyPet';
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
/** FC-07: level 2: ask for a trick (it plays when the server says ok). Another player close by -> the Blue dance, at most once per 10 s; else the Moonwalk. */
let danceAt = -1e9, someoneNear: () => boolean = () => false;
export const setPetNear = (f: () => boolean) => { someoneNear = f; };
export function petTrick() {
  const p = pet(); if (!p?.released || !p.out || p.level < 2) return false;
  const now = performance.now();
  if (now - danceAt < FLY_DANCE_GAP_S * 1000 + 100 || !someoneNear()) return send({ t: 'flypet', act: 'trick' });
  if (!send({ t: 'flypet', act: 'dance' })) return false;
  danceAt = now; return true;
}
/** Band colours this fly has right now: 0-3 at level 2, more with practice at level 4. */
const bandsOf = (level: number, practice: number) => Array.from({ length: FLY_BANDS }, (_, b) => b).filter(b => b < BAND_COLORS.length && bandAllowed(b, level, practice));
export function petBand(band: number) { const p = pet(); return !!p?.released && bandAllowed(band, p.level, p.practice) && p.band !== band && send({ t: 'flypet', act: 'band', band }); }
/** Level 3: wing tint (0 = clear). Level 4: the lab-coat shell on / off. Pictures only, like the bands. */
export function petTint(tint: number) { const p = pet(); return !!p?.released && tintAllowed(tint, p.level) && p.tint !== tint && send({ t: 'flypet', act: 'tint', tint }); }
export function petShell(shell: number) { const p = pet(); return !!p?.released && shellAllowed(shell, p.level) && p.shell !== shell && send({ t: 'flypet', act: 'shell', shell }); }

/** The band key: the next colour this fly has (no band -> teal -> orange -> violet -> ... -> no band). */
export function petBandNext() {
  const p = pet(); if (!p?.released || !p.out || p.level < 2) return false;
  const have = bandsOf(p.level, p.practice);
  return petBand(have[(have.indexOf(p.band) + 1) % have.length]);
}

const isLittle = () => { try { return localStorage.getItem('leo.little') === '1'; } catch { return false; } };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function FlyPetDock() {
  const s = useUI(), p = s.you?.pet;
  if (!p?.released || s.intro >= 0) return null;
  // any panel but the little tap menu covers the field: the dock steps aside
  if (s.labOpen || s.libraryOpen || s.rulesOpen || s.journalOpen || s.clanOpen || s.toyGame || s.toyAlbum || s.progressOpen || s.newsOpen || s.grownupsOpen || s.deleteOpen || s.exportOpen) return null;
  const little = s.toyMenu || isLittle();
  const lvl2 = p.out && p.level >= 2;
  const lvl3 = p.out && p.level >= 3, lvl4 = p.out && p.level >= 4;
  // the "?" card also explains the field skills this fly has (game rules; lessons 4-7)
  const skills = `${p.stages.includes('sugar') ? `${petText('sniffWhy')} ` : ''}${p.stages.includes('danger') ? `${petText('carefulWhy')} ` : ''}`;
  const more = `${petText('honest')} ${skills}${petText('levels')} ${petText('grown')}`;
  return (
    <div class={`petdock${little ? ' little' : ''}`} data-testid="petdock" data-out={p.out ? '1' : '0'} data-level={p.level}>
      <WhyChip claims={PET_TEXT.why.claims} line={petText('why')} more={more} label={PET_TEXT.why.label} lang="en" links={false} name="robot fly" />
      {lvl2 && (
        <div class="petlooks">
          {lvl3 && (
            <fieldset class="petbands pettints" aria-label={petText('tint')}>
              {[0, 1, 2, 3].map(n => (
                <button type="button" class="petband pettint" data-tint={n} aria-pressed={p.tint === n} aria-label={petText(`tint${n}` as PetTextKey)} title={petText(`tint${n}` as PetTextKey)}
                  style={n ? { background: hex(TINT_COLORS[n]) } : undefined} onClick={() => petTint(n)}>{n ? '' : '✕'}</button>
              ))}
              {lvl4 && (
                <button type="button" class="petband petshell" data-testid="pet-shell" aria-pressed={p.shell === 1} aria-label={petText('shell')} title={petText('shell')}
                  onClick={() => petShell(p.shell === 1 ? 0 : 1)}>🥼</button>
              )}
            </fieldset>
          )}
          <fieldset class="petbands petcolors" aria-label={petText('band')}>
            <span class="key" aria-hidden="true">4</span>
            {bandsOf(p.level, p.practice).map(b => (
              <button type="button" class="petband" data-band={b} aria-pressed={p.band === b} aria-label={petText(`band${b}` as PetTextKey)} title={petText(`band${b}` as PetTextKey)}
                style={b ? { background: hex(BAND_COLORS[b]) } : undefined} onClick={() => petBand(b)}>{b ? '' : '✕'}</button>
            ))}
          </fieldset>
        </div>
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
