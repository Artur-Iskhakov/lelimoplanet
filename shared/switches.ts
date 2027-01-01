// 🌗 The two switches that can be turned off in a hurry, without a new build (docs/DEPLOY.md, "Выключатели").
// The server decides (LEO_GLOWSIDE, LEO_NEW_LANDS, else the default on `main`) and writes its values into the page it serves:
// <meta name="leo-switches" content="glowside=1 lands=0">. So one client build works with any value, and after a server restart
// a page that is still open sees the difference in `welcome` and reloads itself once.
export type SwitchName = 'glowside' | 'lands';
/** The value in the page's meta text, or undefined when it is not there (the server itself, tests, the vite dev server). */
export function switchIn(text: string | null | undefined, name: SwitchName): boolean | undefined {
  const m = new RegExp(`(?:^| )${name}=([01])(?: |$)`).exec(text ?? '');
  return m ? m[1] === '1' : undefined;
}
export const pageSwitch = (name: SwitchName): boolean | undefined =>
  typeof document === 'undefined' ? undefined : switchIn(document.querySelector('meta[name="leo-switches"]')?.getAttribute('content'), name);
/** The page as this server sends it. */
export const withSwitches = (html: string, on: Record<SwitchName, boolean>) =>
  html.replace('<head>', `<head>\n  <meta name="leo-switches" content="glowside=${on.glowside ? 1 : 0} lands=${on.lands ? 1 : 0}" />`);
