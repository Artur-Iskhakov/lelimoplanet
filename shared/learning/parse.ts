// ✏️ Read what a child typed as a number — kindly. "1,5", "1.5", "18 000", "3 panels", "25 %", "½", "3/4", "−2" all work.
// (Competitor research: the most-hated bug in tutoring apps is a RIGHT answer marked wrong because of its format.)
const FRAC: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅕': 0.2, '⅒': 0.1 };
export function parseNumberInput(text: string): number | null {
  const s = text.trim().replace(/[−–]/g, '-').replace(/[\s  ']/g, '');
  if (!s) return null;
  const f = s.match(/^(-?\d*)([½¼¾⅓⅔⅕⅒])/);
  if (f) return (f[1] && f[1] !== '-' ? Math.abs(parseInt(f[1], 10)) : 0) * (f[1].startsWith('-') ? -1 : 1) + (f[1].startsWith('-') ? -1 : 1) * FRAC[f[2]];
  const fr = s.match(/^(-?\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)/);
  if (fr) { const a = Number(fr[1].replace(',', '.')), b = Number(fr[2].replace(',', '.')); return b ? a / b : null; }
  const m = s.match(/^[-+]?[\d.,]+/);
  if (!m) return null;
  let n = m[0];
  if (n.includes(',') && n.includes('.')) n = n.lastIndexOf(',') > n.lastIndexOf('.') ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  else if (n.includes(',')) n = n.match(/,/g)!.length > 1 || /^[-+]?[1-9]\d{0,2},\d{3}$/.test(n) ? n.replace(/,/g, '') : n.replace(',', '.'); // 1,5 = 1.5 (Poland, Russia); 18,000 and 1,234,567 = thousands
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}
