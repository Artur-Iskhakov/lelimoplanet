// Tiny chemistry helper: count atoms in formulas like "H₂O", "C₆H₁₂O₆", "CO₂" (unicode or ascii digits).
const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };

export function atoms(formula: string): Record<string, number> {
  const f = formula.replace(/[₀-₉]/g, c => SUB[c]);
  const out: Record<string, number> = {};
  for (const m of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[m[1]] = (out[m[1]] ?? 0) + (m[2] ? parseInt(m[2], 10) : 1);
  return out;
}

/** Atom counts on one side of an equation for the given molecule counts. */
export function sideAtoms(molecules: string[], counts: number[]): Record<string, number> {
  const total: Record<string, number> = {};
  molecules.forEach((m, i) => { for (const [el, n] of Object.entries(atoms(m))) total[el] = (total[el] ?? 0) + n * (counts[i] ?? 0); });
  return total;
}
