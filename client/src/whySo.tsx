// "Why so?" cards (VS-15, spec U14 + U19). A small "?" chip next to a science string opens ONE card for that claim id.
// Rules: only a click, Enter or Space opens it; it never pops up by itself; it is NOT modal (no scrim, no focus trap),
// so the next-step button stays clickable; Esc closes it and focus goes back to the chip; no quiz.
// Layout: label (icon + word + shape), one sentence, the "for grown-ups" fold with
// the registry text, the simplification and the source. Claim text comes from science/claims.json (loaded on first open).
// Used by Neuro Lab (neurolab.html) and by the plaza (main game).
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export type Lang = 'en' | 'ru';
export type ClaimLabel = 'REAL' | 'MODEL' | 'FICTION' | 'GAME_RULE';
interface Entry { id: string; claim: string; label: ClaimLabel; source_url: string | null; source_title: string; simplification: string | null; fiction_justification: string | null }

/** What one card shows. `line` is the sentence that is already on screen (or the kid line of a world card). */
export interface WhyOpen {
  claims: readonly string[];          // registry ids, first = main one (label + source come from the registry)
  line: string;
  more?: string;                      // optional longer text (world cards), shown in the fold
  label?: ClaimLabel;                 // overrides the registry label of the main id (world cards)
  lang: Lang;
  links: boolean;                     // false = sources as plain text (little path / plaza)
}

// label = icon + word + shape (a shape, so it does not rely on colour alone)
export const LABELS: Record<ClaimLabel, { icon: string; shape: string; en: string; ru: string }> = {
  REAL: { icon: '🔬', shape: '●', en: 'real', ru: 'настоящее' },
  MODEL: { icon: '🧮', shape: '▲', en: 'model', ru: 'модель' },
  FICTION: { icon: '✨', shape: '◆', en: 'made-up', ru: 'выдумано' },
  GAME_RULE: { icon: '✨', shape: '◆', en: 'game rule', ru: 'правило игры' },
};
const NEUTRAL = { icon: '?', shape: '', en: '', ru: '' };
/** Label for a card; a missing or unknown label is neutral, never REAL. */
export const labelFor = (l: ClaimLabel | undefined) => (l && LABELS[l]) || NEUTRAL;
const TX = {
  en: { why: 'Why so?', close: 'Close', grown: 'For grown-ups', source: 'Source', simp: 'Simplified', out: '↗ leaves Leo Planet', loading: '…' },
  ru: { why: 'Почему так?', close: 'Закрыть', grown: 'Для взрослых', source: 'Источник', simp: 'Упрощено', out: '↗ уводит из Leo Planet', loading: '…' },
};

/** The registry also keeps notes for the authors (review dates, translation checks, file names). They always come after
 *  the science, so the card shows the text up to the first such sentence. */
const NOTE = /DECISIONS|\b[Dd]ecided 20|\bRU\b|[Ss]cience-gate|[Ss]cheduled|\bfix\b|§|VS-\d|\bU\d+\b|\bE\d\b|\.(ts|md)\b|CREDITS|LESSON\[|NEURO_LABEL|i18n|[Dd]rafted|strings?:|Text fix|Needs a human|\bOpen:|to be added|for kids/;
export function publicNote(s: string | null): string {
  const out: string[] = [];
  for (const x of (s ?? '').split(/(?<=[.!?])\s+(?=[A-ZА-Я0-9'"«])/)) { if (NOTE.test(x)) break; out.push(x); }
  return out.join(' ');
}

let registry: Promise<Map<string, Entry>> | null = null;
const loadRegistry = () => registry ??= import('../../science/claims.json').then(m => new Map((m.default as Entry[]).map(e => [e.id, e])));

let current: WhyOpen | null = null;
let lastChip: HTMLElement | null = null;
const subs = new Set<() => void>();
const notify = () => { for (const f of subs) f(); };

export function openWhy(w: WhyOpen, chip: HTMLElement | null) {
  current = w; lastChip = chip; ensureHost(); notify();
}
export function closeWhy() {
  if (!current) return;
  current = null; notify();
  const c = lastChip; lastChip = null;
  if (c?.isConnected) c.focus();
}
/** For tests and for the plaza: is a card open? */
export const whyIsOpen = () => current !== null;

const CSS = `
.why-chip{all:unset;pointer-events:auto;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;margin:0 2px;cursor:pointer;vertical-align:middle;font:800 16px/1 system-ui,sans-serif;color:#fff;-webkit-tap-highlight-color:transparent}
.why-chip>span{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#3b6df0;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.why-chip:hover>span{background:#5a85ff}
.why-chip:focus-visible{outline:3px solid #ffd54a;outline-offset:-4px;border-radius:12px}
.why-card{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;width:min(420px,calc(100vw - 24px));max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding:14px 16px 12px;border-radius:16px;background:#101a33;color:#fff;border:2px solid #7aa2ff;box-shadow:0 6px 24px rgba(0,0,0,.6);font:16px/1.4 system-ui,sans-serif;pointer-events:auto}
.why-card:focus{outline:none}
.why-card h3{margin:0;font-size:14px;letter-spacing:.3px;color:#9fb8ff}
.why-card .why-label{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:12px;background:#22305a;font-weight:700;font-size:14px}
.why-card .why-line{margin:8px 0;font-size:18px}
.why-card .why-row{position:sticky;top:-14px;margin:-14px -16px 6px;padding:8px 10px 6px 16px;background:#101a33;display:flex;gap:8px;align-items:center}
.why-card button{min-width:44px;min-height:44px;border-radius:12px;border:2px solid #7aa2ff;background:#1b2a52;color:#fff;font:700 16px system-ui,sans-serif;cursor:pointer}
.why-card button:focus-visible,.why-card summary:focus-visible,.why-card a:focus-visible{outline:3px solid #ffd54a;outline-offset:2px}
.why-card .why-x{margin-left:auto}
.why-card summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700;color:#9fb8ff}
.why-card details p{margin:4px 0;font-size:14px}
.why-card a{color:#8fd0ff}
`;

function WhyHost() {
  const [, force] = useState(0);
  const [reg, setReg] = useState<Map<string, Entry> | null>(null);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => force(n => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { loadRegistry().then(setReg, () => setReg(new Map())); }, []);
  // focus moves to the card when it opens (so Esc and Tab start there); the page behind it stays usable
  useEffect(() => { if (current) card.current?.focus(); }, [current]);
  const w = current;
  if (!w) return null;
  const t = TX[w.lang];
  const main = reg?.get(w.claims[0]);
  // never guess a label: until the registry answers (or if the id is missing) show a neutral "?" instead of REAL
  const label = labelFor(w.label ?? main?.label);
  const entries = w.claims.map(id => reg?.get(id)).filter((e): e is Entry => !!e);
  return (
    <div class="why-card" role="dialog" aria-modal="false" aria-label={t.why} tabIndex={-1} ref={card} data-testid="why-card" data-claim={w.claims[0]}>
      <div class="why-row">
        <h3>{t.why}</h3>
        <button type="button" class="why-x" onClick={closeWhy} aria-label={t.close}>✕</button>
      </div>
      <span class="why-label" data-label={w.label ?? main?.label ?? 'unknown'}>{label.icon} {label[w.lang]} {label.shape}</span>
      <p class="why-line">{w.line}</p>
      <details>
        <summary>{t.grown}</summary>
        {w.more && <p>{w.more}</p>}
        {!reg && <p>{t.loading}</p>}
        {entries.map(e => (
          <div key={e.id}>
            <p>{e.claim}</p>
            {publicNote(e.simplification) && <p><b>{t.simp}:</b> {publicNote(e.simplification)}</p>}
            <p><b>{t.source}:</b> {e.source_title}{' '}
              {w.links && e.source_url && /^https:\/\//.test(e.source_url)
                && <a href={e.source_url} target="_blank" rel="noopener noreferrer">{t.out}</a>}
            </p>
          </div>
        ))}
      </details>
    </div>
  );
}

// the chip is styled from the first render (not only when a card opens)
if (typeof document !== 'undefined') { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
let host: HTMLElement | null = null;
let escWired = false;
function ensureHost() {
  if (host?.isConnected) return;
  // Esc is wired right now, not in an effect: effects run after the next paint, and a fast Esc (or a slow machine) must still close the card
  if (!escWired) { escWired = true; addEventListener('keydown', e => { if (e.key === 'Escape' && current) { e.stopPropagation(); closeWhy(); } }, true); }
  host = document.createElement('div'); host.id = 'why-host'; document.body.appendChild(host);
  render(<WhyHost />, host);
}

/** The "?" chip. `line` = the sentence it belongs to (shown in the card). */
export function WhyChip({ claims, line, lang, more, label, links = true, name }: { claims: readonly string[]; line: string; lang: Lang; more?: string; label?: ClaimLabel; links?: boolean; name?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const t = TX[lang];
  return (
    <button type="button" ref={ref} class="why-chip" aria-label={name ? `${t.why} ${name}` : t.why} aria-haspopup="dialog" data-claim={claims[0]}
      onClick={e => { e.stopPropagation(); openWhy({ claims, line, lang, more, label, links }, ref.current); }}>
      <span aria-hidden="true">?</span>
    </button>
  );
}

// ---------------------------------------------------------------- the world cards (docs/specs/why-cards-world.md, living-land.md)
export interface WorldCard { id: string; claims: readonly string[]; label: ClaimLabel; kid: Record<Lang, string>; more: Record<Lang, string> }
export const WORLD_CARDS: Record<string, WorldCard> = {
  'why-suit-uv': {
    id: 'why-suit-uv', claims: ['hero-sealed-suit-outdoors', 'plaza-sky-blue'], label: 'FICTION',
    kid: { en: 'The air here has no oxygen. Suits give us air.', ru: 'Здесь в воздухе нет кислорода. Костюм даёт нам воздух.' },
    more: {
      en: 'No oxygen means no ozone layer. So the sun\'s strong UV light reaches the ground and burns skin and eyes much faster than on Earth. Suits cover all skin and have lightly tinted UV-filter visors.',
      ru: 'Нет кислорода — нет и озонового слоя. Поэтому сильный ультрафиолет солнца доходит до земли и жжёт кожу и глаза гораздо быстрее, чем на Земле. Костюмы закрывают всю кожу, а стёкла шлемов слегка затемнены и не пропускают ультрафиолет.',
    },
  },
  'why-giant-fixed': {
    id: 'why-giant-fixed', claims: ['sky-ringed-planet-fixed', 'plaza-sky-blue'], label: 'FICTION',
    kid: { en: 'The big planet stays in one spot in our sky.', ru: 'Большая планета всегда на одном месте в нашем небе.' },
    more: {
      en: 'Our moon always shows one face to the giant, like Iapetus at Saturn. So the giant stays in one spot. Its lit part changes: a thin crescent near noon, almost full at night.',
      ru: 'Наша луна всегда повёрнута к гиганту одной стороной, как Япет у Сатурна. Поэтому гигант стоит на месте. Меняется его освещённая часть: тонкий серп около полудня, почти полный круг ночью.',
    },
  },
  'why-land-asleep': {
    id: 'why-land-asleep', claims: ['land-native-plants', 'land-sleeping-trees', 'land-greenhouse-care', 'land-dust-sky'], label: 'FICTION',
    kid: { en: 'The land is asleep. Your pump and greenhouse wake it up.', ru: 'Земля спит. Её будят твой насос и теплица.' },
    more: {
      en: 'These wild plants are made up. They belong to this planet and live without oxygen. Real plants need oxygen to live, but some real bacteria do not. Some real trees drop their leaves in a dry season and grow new ones after heavy rain. Here, rain dries up before it reaches the roots. Dust makes the sky look orange-brown, as on Mars.',
      ru: 'Эти дикие растения выдуманы. Они родом с этой планеты и живут без кислорода. Настоящим растениям кислород нужен, а некоторым настоящим бактериям — нет. Некоторые настоящие деревья в засуху сбрасывают листья, а после сильных дождей отращивают новые. Здесь дождь высыхает раньше, чем дойдёт до корней. Из-за пыли небо кажется оранжево-коричневым, как на Марсе.',
    },
  },
  'why-barbara-limbs': {
    id: 'why-barbara-limbs', claims: ['hero-animal-astronauts', 'bee-six-legs-four-wings'], label: 'FICTION',
    kid: { en: 'Barbara is a cartoon. A real bee has six legs.', ru: 'Барбара — мультяшная. У настоящей пчелы шесть лапок.' },
    more: {
      en: 'A real bee has 6 legs and 4 wings. Our heroes are cartoon characters, drawn to be fun, not to teach bee bodies. Their talking is made up too.',
      ru: 'У настоящей пчелы 6 лапок и 4 крыла. Наши герои — мультяшные персонажи, их нарисовали для радости, а не как урок про тело пчелы. Их речь тоже выдумана.',
    },
  },
  'why-saved-fly-paused': {
    id: 'why-saved-fly-paused', claims: ['neuro-saved-fly-memory', 'neuro-fact-one-trial-learning', 'neuro-fact-sugar-memory-days'], label: 'GAME_RULE',
    kid: { en: 'Your saved fly is paused, like a photo.', ru: 'Твоя сохранённая мушка на паузе, как фото.' },
    more: {
      en: 'A real fly forgets a one-time \'danger\' lesson in about a day, and a \'treat\' lesson in a few days. Your saved fly is paused, like a photo.',
      ru: 'Настоящая мушка забывает урок „опасно“ примерно за день, а урок „вкусно“ — за несколько дней. Твоя сохранённая мушка на паузе, как фото.',
    },
  },
};

/** A chip for one world card. */
export function WorldWhyChip({ card, lang, links = false, name }: { card: keyof typeof WORLD_CARDS; lang: Lang; links?: boolean; name?: string }) {
  const c = WORLD_CARDS[card];
  return <WhyChip claims={c.claims} line={c.kid[lang]} more={c.more[lang]} label={c.label} lang={lang} links={links} name={name} />;
}
