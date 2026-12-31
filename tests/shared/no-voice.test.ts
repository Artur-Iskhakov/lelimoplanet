// Artur, 2026-12-31: the mechanical voice is gone from every page. The browser's built-in speech must not come back, not even as a fallback.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('nothing in the client uses the browser speech voice', () => {
  const files = (readdirSync('client', { recursive: true }) as string[]).filter(f => /\.(tsx?|js|html)$/.test(f));
  expect(files.length).toBeGreaterThan(30);
  expect(files.filter(f => /speechSynthesis|SpeechSynthesisUtterance/i.test(readFileSync(join('client', f), 'utf8')))).toEqual([]);
});
