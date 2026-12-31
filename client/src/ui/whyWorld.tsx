// "Why so?" chips of the plaza and the hero picker (VS-15; cards: docs/specs/why-cards-world.md).
// Suit (WHY-01): hero picker + plaza. Giant planet (WHY-02): plaza. Barbara (WHY-03): hero picker while she is selected.
// The saved-fly card (WHY-04) lives in Neuro Lab. Plain-text sources only here (no outside links in the game).
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { WorldWhyChip } from '../whySo';

const BARBARA = 3; // index in shared/species.ts
let cur = 0;
let setSp: (i: number) => void = () => {};

function Barbara() {
  const [sp, set] = useState(cur);
  useEffect(() => { setSp = set; return () => { setSp = () => {}; }; }, []);
  return sp === BARBARA ? <WorldWhyChip card="why-barbara-limbs" lang="en" name="Barbara" /> : null;
}
function Plaza() {
  return (
    <>
      <span aria-hidden="true">🧑‍🚀</span><WorldWhyChip card="why-suit-uv" lang="en" name="suits" />
      <span aria-hidden="true">🪐</span><WorldWhyChip card="why-giant-fixed" lang="en" name="big planet" />
      <span aria-hidden="true">🌱</span><WorldWhyChip card="why-land-asleep" lang="en" name="bare ground" />
    </>
  );
}

export function mountWhyWorld() {
  const at = (id: string, n: preact.VNode) => { const el = document.getElementById(id); if (el) render(n, el); };
  at('why-suit', <WorldWhyChip card="why-suit-uv" lang="en" name="suits" />);
  at('why-barbara', <Barbara />);
  at('why-plaza', <Plaza />);
}
/** The hero picker tells which hero is selected (Barbara shows her card chip). */
export const whyWorldSpecies = (i: number) => { cur = i; setSp(i); };
