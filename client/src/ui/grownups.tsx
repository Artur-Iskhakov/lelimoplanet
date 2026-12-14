// VS-19: the "For grown-ups" page. Plain words, short. Every sentence here is checked against the code (see the PR body).
import { useEffect, useRef } from 'preact/hooks';
import { ui, useUI } from './store';

export const PRIVACY_EMAIL = 'privacy@thetimeofheroes.com';

/** Close the page. From the login screen there is no game to go back to, so only the game gives the mouse back. */
export function closeGrownUps() {
  ui.set({ grownupsOpen: false });
  if (!document.getElementById('hud')?.classList.contains('hidden')) ui.onClose();
}

export function GrownUps() {
  const s = useUI();
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!s.grownupsOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    // On the login screen the game's key handler is off, so Esc is handled here (in game, main.ts handles it).
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' && !document.getElementById('login')?.classList.contains('hidden')) closeGrownUps(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); if (opener?.isConnected && opener.offsetParent) opener.focus(); };
  }, [s.grownupsOpen]);
  if (!s.grownupsOpen) return null;
  return (
    <div class="overlay dim" id="grownups">
      <div class="panel lab grownups" role="dialog" aria-modal="true" aria-labelledby="gu-title">
        <div class="lab-head"><div class="lab-title"><h2 id="gu-title">For grown-ups</h2><small>What we keep, where, and how to have it deleted</small></div>
          <div class="lab-right"><button class="x" aria-label="Close" ref={closeBtn} onClick={closeGrownUps}>✕</button></div></div>
        <p>Leo Planet is a free game with science inside. This page is short on purpose.</p>

        <h3>What we keep</h3>
        <ul>
          <li>A nickname and a secret PIN (4 to 6 digits). The PIN is kept only in scrambled form, not as digits.</li>
          <li>Game progress: coins, buildings, the hero look, stars, and which tasks were answered right or wrong (so your child can see their own progress).</li>
          <li>Small play counts, such as how long a session lasted or which lab was opened. Never the words a child typed.</li>
          <li>Feedback, if someone sends it from the Esc menu: a face and, for older players, a short note.</li>
          <li>Your device keeps a few settings (nickname, hero look, sound). We use no cookies.</li>
        </ul>

        <h3>What we do not keep or do</h3>
        <ul>
          <li>No ads. No analytics or tracking tools. We do not sell or share data for marketing.</li>
          <li>No photos, voices, real names, e-mails or birthdays. Please do not use a real name as a nickname.</li>
          <li>Chat messages are shown to players who are online. We do not save them.</li>
        </ul>

        <h3>Where it lives</h3>
        <p>One game server run by Fly.io in Frankfurt, Germany. A nightly safety copy is also kept at Cloudflare.</p>

        <h3>How long</h3>
        <ul>
          <li>Play counts: 90 days.</li>
          <li>Feedback notes: 30 days. The face rating follows the 90 days.</li>
          <li>Safety copies: 30 days.</li>
          <li>Progress: until you ask us to delete it.</li>
        </ul>

        <h3>The Claude helper (optional)</h3>
        <p>In the full Neuro Lab, older players can type one short sentence about what the fly should do. When the helper is switched on, only that sentence goes to Anthropic (the company that makes Claude), only to pick one of our fixed goal cards. We do not store it and do not link it to a player. Children never chat with an AI in Leo Planet. The little path has no typing at all. Anthropic handles the sentence under its own rules.</p>

        <h3>Chat</h3>
        <p>Leo Planet has a short text chat for players who are online. For now the game is open to family and friends, so a grown-up should be nearby.</p>

        <h3>Delete your child&rsquo;s data</h3>
        <p>Write to us with your child&rsquo;s nickname. We remove everything for that nickname from the game at once: progress, buildings, play counts, answers and feedback. Our safety copies lose it within 30 days. We answer within 7 days.</p>
        <p class="gu-contact"><b>Contact:</b> <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a></p>

        <h3>Science label</h3>
        <p>The fly brain in Neuro Lab is a model of a real fruit-fly brain, not the real thing.</p>
      </div>
    </div>
  );
}
