// 🐸 Who is inside the space suit: the classic astronaut or an animal astronaut (Lev's idea).
// Finn and Barbara are the project's own accepted hero models (art/models/*, v2, Quaternius CC0 clips); the others are CC0 models by Quaternius (Ultimate Space Kit). Shown on Medium and High graphics;
// Low graphics always shows the classic hand-made astronaut.
export const SPECIES = [
  { name: 'Astronaut', icon: '🧑‍🚀', file: '' },
  { name: 'Finn the Frog', icon: '🐸', file: 'hero/finn_v2.glb' },
  { name: 'Fernando the Flamingo', icon: '🦩', file: 'astro_flamingo.glb' },
  { name: 'Barbara the Bee', icon: '🐝', file: 'hero/barbara_v2.glb' },
  { name: 'Rae the Red Panda', icon: '🦊', file: 'astro_panda.glb' },
] as const;
export const speciesOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < SPECIES.length;
