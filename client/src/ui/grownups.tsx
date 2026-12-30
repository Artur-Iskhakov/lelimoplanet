// VS-19: the "For grown-ups" page. Plain words, short. Every sentence here is checked against the code (see the PR body).
import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, useUI } from './store';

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
  const inGame = !document.getElementById('hud')?.classList.contains('hidden');
  return (
    <div class="overlay dim" id="grownups">
      <div class="panel lab grownups" role="dialog" aria-modal="true" aria-labelledby="gu-title">
        <div class="lab-head"><div class="lab-title"><h2 id="gu-title">For grown-ups</h2><small>What we keep, where, and how to have it deleted</small></div>
          <div class="lab-right"><button class="x" aria-label="Close" ref={closeBtn} onClick={closeGrownUps}>✕</button></div></div>
        <p>Leo Planet is a free game with science inside. This page is short on purpose.</p>

        <h3>Who it is for</h3>
        <p>Leo Planet is for ages 5 and up. Young children should play with a grown-up nearby, who picks the nickname and PIN.</p>

        <h3>What we keep</h3>
        <ul>
          <li>A nickname and a secret PIN (4 to 6 digits). The PIN is kept only in scrambled form, not as digits.</li>
          <li>Game progress: coins, buildings, the hero look, stars, and the tasks and the answers given (right or wrong), so your child can see their own progress.</li>
          <li>Small play counts, such as how long a session lasted or which lab was opened. Never the words a child typed.</li>
          <li>Fly School: which lessons your child finished and the fly&rsquo;s look, on our server (deleted with the player). The lab fly&rsquo;s memory stays only in this browser.</li>
          <li>Feedback, if someone sends it from the Esc menu: a face and, for older players, a short note.</li>
          <li>The parent account your child linked, and this week&rsquo;s goal with its reward.</li>
          <li>When the player was made and when they last played.</li>
          <li>Clan names and tags that players make. A clan stays while it has other members.</li>
          <li>Your device keeps a few settings, such as nickname, hero look, sound, language, the room password and Neuro Lab saves and Worm Lab medals. We use no cookies.</li>
        </ul>

        <p>While someone plays, the server also sees their internet address (IP). It uses it to stop password guessing. We do not save it with the player.</p>

        <h3>What we do not keep or do</h3>
        <ul>
          <li>No ads. No analytics or tracking tools. We do not sell or share data for marketing.</li>
          <li>No photos, voices, real names, e-mails or birthdays. Please do not use a real name as a nickname.</li>
          <li>Quick chat phrases are shown to players who are online. We do not save them.</li>
        </ul>

        <h3>Where it lives</h3>
        <p>One game server run by Fly.io in Frankfurt, Germany. A nightly safety copy is also kept at Cloudflare.</p>

        <h3>How long</h3>
        <ul>
          <li>Play counts: 90 days.</li>
          <li>Feedback: the note 30 days, the face 90 days.</li>
          <li>Safety copies: 30 days.</li>
          <li>Progress: until you delete it.</li>
        </ul>

        <h3>The Claude helper (optional)</h3>
        <p>In the full Neuro Lab, older players can type one short sentence about what the fly should do. When the helper is switched on, only that sentence goes to Anthropic (the company that makes Claude), only to pick one of our fixed goal cards. We do not store it and do not link it to a player. Children never chat with an AI in Leo Planet. The little path has no typing at all. Anthropic is in the USA and may keep the sentence for a short time under its own privacy rules.</p>

        <h3>Chat</h3>
        <p>There is no typed chat. Players pick from 12 ready phrases, such as &ldquo;Follow me!&rdquo;. But players do choose their own nicknames and clan names, and other players see them, together with how many coins they have and the part of the planet they are in. A player can also send another player a trade offer or coins. If your child links a parent account (press P), that account sees your child&rsquo;s progress and can type a weekly reward, so link only your own. There is no word filter for names, so a grown-up should keep an eye on them.</p>

        <h3>See your child&rsquo;s data</h3>
        <p>Open the game, press Esc, choose <b>Download my data</b> and type the PIN. You get one file with everything we keep about that player. If &ldquo;Little astronaut&rdquo; is ticked, log in once without it: this and deleting are for a grown-up.</p>

        <h3>Delete your child&rsquo;s data</h3>
        <p>Open the game, press Esc, choose <b>Delete my player</b> and type the PIN. Everything for that nickname is removed from the game at once: progress, buildings, play counts, answers and feedback. Our safety copies lose it within 30 days.</p>
        <p>Without the PIN we cannot tell who the player belongs to, so please keep it safe. If it is lost, ask the grown-up who invited you to Leo Planet. Players who stop playing are not removed automatically.</p>
        {inGame && !s.toyMenu && <button class="ghost tap44 gu-del" onClick={() => { ui.set({ grownupsOpen: false, deleteOpen: true, deleteMsg: '', deleteBusy: false }); }}>Delete my player</button>}

        <h3>Science label</h3>
        <p>The fly brain in Neuro Lab is a model of a real fruit-fly brain, not the real thing.</p>
      </div>
    </div>
  );
}

export function closeDelete() {
  ui.set({ deleteOpen: false, deleteMsg: '', deleteBusy: false });
  ui.onClose();
}

/** VS-19: "Delete my player". PIN again, then a plain confirm step. Cancel is as big and as easy as Delete. */
export function DeleteMe() {
  const s = useUI();
  const [step, setStep] = useState<'pin' | 'confirm'>('pin');
  const [pin, setPin] = useState('');
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { if (s.deleteOpen) setTimeout(() => first.current?.focus(), 0); else { setStep('pin'); setPin(''); } }, [s.deleteOpen]); // reset when closed, never on open (a fast typist would lose the first digits)
  useEffect(() => { if (s.deleteMsg) { setStep('pin'); setPin(''); } }, [s.deleteMsg]); // wrong PIN: back to the first step with the message
  if (!s.deleteOpen) return null;
  const okPin = /^\d{4,6}$/.test(pin);
  return (
    <div class="overlay dim" id="delete-me">
      <div class="panel lab grownups delme" role="dialog" aria-modal="true" aria-labelledby="dm-title">
        <h2 id="dm-title">Delete my player</h2>
        {step === 'pin' ? (
          <>
            <p>Type your PIN to go on.</p>
            <label>PIN<input ref={first} type="password" inputMode="numeric" maxLength={6} autocomplete="off" value={pin}
              onInput={e => setPin((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
              onKeyDown={e => { if (e.key === 'Enter' && okPin) { ui.set({ deleteMsg: '' }); setStep('confirm'); } }} /></label>
            {s.deleteMsg && <p class="dm-err" role="alert">{s.deleteMsg}</p>}
            <div class="row2">
              <button class="ghost tap44" onClick={closeDelete}>Cancel</button>
              <button class="ghost tap44" disabled={!okPin} onClick={() => { ui.set({ deleteMsg: '' }); setStep('confirm'); }}>Next</button>
            </div>
          </>
        ) : (
          <>
            <p class="dm-warn" role="alert">This deletes your player, coins, buildings and answers forever. Ask a grown-up first.</p>
            <div class="row2">
              <button class="ghost tap44" autofocus onClick={closeDelete}>Cancel</button>
              <button class="ghost tap44 dm-del" disabled={s.deleteBusy} onClick={() => { ui.set({ deleteBusy: true }); ui.send({ t: 'deleteMe', pin }); }}>Delete</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function closeExport() {
  ui.set({ exportOpen: false, exportMsg: '', exportBusy: false });
  ui.onClose();
}
/** Save the answer as a file. It never leaves this device: no link, no upload. */
export function saveExport(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'leo-planet-my-data.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 📦 "Download my data": PIN again, then one JSON file. */
export function ExportMe() {
  const s = useUI();
  const [pin, setPin] = useState('');
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { if (s.exportOpen) setTimeout(() => first.current?.focus(), 0); else setPin(''); }, [s.exportOpen]);
  useEffect(() => { if (s.exportMsg) setPin(''); }, [s.exportMsg]);
  if (!s.exportOpen) return null;
  const ok = /^\d{4,6}$/.test(pin) && !s.exportBusy;
  const go = () => { ui.set({ exportBusy: true, exportMsg: '' }); ui.send({ t: 'exportMe', pin }); };
  return (
    <div class="overlay dim" id="export-me">
      <div class="panel lab grownups delme" role="dialog" aria-modal="true" aria-labelledby="ex-title">
        <h2 id="ex-title">Download my data</h2>
        <p>You get one file with everything the game keeps about this player. Type your PIN to go on.</p>
        <label>PIN<input ref={first} type="password" inputMode="numeric" maxLength={6} autocomplete="off" value={pin}
          onInput={e => setPin((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
          onKeyDown={e => { if (e.key === 'Enter' && ok) go(); }} /></label>
        {s.exportMsg && <p class="dm-err" role="alert">{s.exportMsg}</p>}
        <div class="row2">
          <button class="ghost tap44" onClick={closeExport}>Cancel</button>
          <button class="ghost tap44" disabled={!ok} onClick={go}>Download</button>
        </div>
      </div>
    </div>
  );
}
