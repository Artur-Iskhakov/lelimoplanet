// 🧸 Toy Moon games for the youngest players (5–7): big pictures, big buttons, one short line — almost no reading.
import { useEffect } from 'preact/hooks';
import { HATS, STICKERS, TOY_GAMES, stickersOf } from '../../../shared/toymoon';
import { ui, useUI } from './store';
import { stopVoice, voice } from './voice';

const WELL_DONE = ['Great job!', 'Yes! Well done!', 'Super!'] as const;
const STICKER = 'Great job! A new sticker!', TURBO = "Great job! You charged your team's batteries!", ALMOST = "Almost! Let's try another one.";
/** What Molly says after an answer (the same is on the screen in pictures and words). */
export const TOY_PRAISE: readonly string[] = [...WELL_DONE, STICKER, TURBO, ALMOST];

const repeat = (n: number, s: string) => Array.from({ length: n }, () => s).join('');
const dots = (n: number) => repeat(n, '•');

export function openToyGame(game: import('../../../shared/toymoon').ToyGame) {
  ui.set({ toyGame: game, toyRound: null, toyResult: null, toyAlbum: false });
  ui.send({ t: 'toy', act: 'start', game });
}
export function closeToy() { ui.set({ toyGame: null, toyRound: null, toyResult: null, toyAlbum: false }); if (!ui.state.toyMenu) ui.onClose(); }

function Picture({ round }: { round: NonNullable<ReturnType<typeof useUI>['toyRound']> }) {
  const q = round.q as any;
  switch (round.game) {
    case 'count': return <div class="toy-pic"><div class="toy-big">{repeat(q.aliens, '👽')}</div><div class="toy-small">{q.food} ?</div></div>;
    case 'shapes': return <div class="toy-pic"><div class="toy-big">🚀</div><div class="toy-hole">{q.hole}</div></div>;
    case 'sort': return <div class="toy-pic"><div class="toy-huge">{q.item}</div></div>;
    case 'pattern': return <div class="toy-pic"><div class={`toy-big ${q.seq.length > 6 ? 'long' : ''}`}>{(q.seq as string[]).join(' ')} <span class="toy-q">❓</span></div></div>;
    case 'more': return <div class="toy-pic toy-piles">{(q.piles as number[]).map((n, i) => <button class="toy-pile" onClick={() => answer(i)}>{repeat(n, '⭐')}</button>)}</div>;
  }
}

function answer(a: number) {
  const s = ui.state;
  if (!s.toyRound || s.toyResult) return;
  ui.send({ t: 'toy', act: 'answer', id: s.toyRound.id, a });
}

export function ToyScreen() {
  const s = useUI();
  const round = s.toyRound, res = s.toyResult, game = TOY_GAMES.find(g => g.id === s.toyGame);
  useEffect(() => { if (round) voice(round.say); }, [round?.id]);
  useEffect(() => stopVoice, [s.toyGame]);
  useEffect(() => {
    if (!res) return;
    voice(!res.ok ? ALMOST : res.turbo ? TURBO : res.sticker ? STICKER : WELL_DONE[Math.floor(Math.random() * WELL_DONE.length)]);
    const t = setTimeout(() => { if (ui.state.toyGame) { ui.set({ toyRound: null, toyResult: null }); ui.send({ t: 'toy', act: 'start', game: ui.state.toyGame }); } }, !res.ok ? 2500 : res.turbo ? 3400 : res.sticker ? 2200 : 1700); // long enough for Molly's words
    return () => clearTimeout(t);
  }, [res]);
  const right = s.you?.junior?.right ?? 0;
  if (s.toyAlbum) return <Album right={right} hat={s.you?.junior?.hat ?? 0} />;
  if (!s.toyGame && s.toyMenu) return <Menu right={right} />;
  if (!s.toyGame) return null;
  return (
    <div class="overlay toy">
      <div class="toy-panel">
        <div class="toy-head">
          <span class="toy-title">{game?.icon} {game?.name}</span>
          <span class="toy-stars">🌟 {right}</span>
          <button class="toy-btn" title="Say it again" aria-label="Say it again" onClick={() => round && voice(round.say)}>🔊</button>
          <button class="toy-btn" title="My stickers" onClick={() => ui.set({ toyAlbum: true })}>📒</button>
          <button class="toy-btn" title="Close" onClick={closeToy}>✕</button>
        </div>
        {round ? (
          <>
            <p class="toy-say">{round.say}</p>
            <Picture round={round} />
            {round.game !== 'more' && (
              <div class="toy-choices">
                {round.choices.map((c, i) => (
                  <button class={`toy-choice ${res ? (i === res.answer ? 'right' : 'dim') : ''}`} onClick={() => answer(i)}>
                    <span>{c}</span>{round.game === 'count' && <small>{dots(Number(c))}</small>}
                    {round.game === 'sort' && <small>🛒</small>}
                  </button>
                ))}
              </div>
            )}
            {res && <div class={`toy-result ${res.ok ? 'ok' : 'no'}`}>{res.ok ? '⭐ GREAT!' : '🙂 Almost!'}
              {res.sticker && <div class="toy-new">New sticker: <b>{res.sticker}</b></div>}
              {res.hat !== undefined && <div class="toy-new">New hat: <b>{HATS[res.hat].icon} {HATS[res.hat].name}</b> — open 📒</div>}
              {res.turbo && <div class="toy-new">🔋 You charged your team's batteries!</div>}</div>}
          </>
        ) : <p class="toy-say">…</p>}
      </div>
    </div>
  );
}

/** 🧸 Little astronaut mode: big picture tiles — tap a game, no walking needed. */
function Menu({ right }: { right: number }) {
  return (
    <div class="overlay toy toy-menu">
      <div class="toy-panel">
        <div class="toy-head"><span class="toy-title">🧸 Toy Moon</span><span class="toy-stars">🌟 {right}</span>
          <button class="toy-btn" title="My stickers" onClick={() => ui.set({ toyAlbum: true })}>📒</button></div>
        <p class="toy-say">Tap a game!</p>
        <div class="toy-choices">
          {TOY_GAMES.map(g => <button class="toy-choice" onClick={() => openToyGame(g.id)}><span>{g.icon}</span><small>{g.name}</small></button>)}
        </div>
        <button class="toy-exit" onClick={() => { ui.set({ toyMenu: false }); ui.send({ t: 'toy', act: 'home' }); ui.onClose(); }}>🌍 Go to the big world (for big astronauts)</button>
      </div>
    </div>
  );
}

function Album({ right, hat }: { right: number; hat: number }) {
  const have = stickersOf(right);
  return (
    <div class="overlay toy">
      <div class="toy-panel">
        <div class="toy-head"><span class="toy-title">📒 My stickers</span><span class="toy-stars">🌟 {right}</span>
          <button class="toy-btn" onClick={() => ui.set({ toyAlbum: false })}>{ui.state.toyGame ? '⬅️' : '✕'}</button>
          {!ui.state.toyGame && <button class="toy-btn" onClick={closeToy}>✕</button>}</div>
        <div class="toy-album">{STICKERS.map((st, i) => <span class={i < have ? 'got' : 'locked'}>{i < have ? st : '❔'}</span>)}</div>
        <p class="toy-say">Hats for your astronaut:</p>
        <div class="toy-choices">{HATS.map((h, i) => (
          <button class={`toy-choice ${hat === i ? 'right' : ''} ${h.need > right ? 'dim' : ''}`} onClick={() => h.need <= right && ui.send({ t: 'toy', act: 'hat', hat: i })}>
            <span>{h.need > right ? '🔒' : h.icon}</span><small>{h.need > right ? `${h.need} 🌟` : h.name}</small>
          </button>))}
        </div>
      </div>
    </div>
  );
}
