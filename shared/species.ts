// 🐸 Who is inside the space suit: the classic astronaut or an animal astronaut (Lev's idea).
// Animal astronauts are CC0 models by Quaternius (Ultimate Space Kit), shown on Medium and High graphics;
// Low graphics always shows the classic hand-made astronaut.
export const SPECIES = [
  { name: 'Astronaut', icon: '🧑‍🚀', file: '' },
  { name: 'Finn the Frog', icon: '🐸', file: 'astro_frog.glb' },
  { name: 'Fernando the Flamingo', icon: '🦩', file: 'astro_flamingo.glb' },
  { name: 'Barbara the Bee', icon: '🐝', file: 'astro_bee.glb' },
  { name: 'Rae the Red Panda', icon: '🦊', file: 'astro_panda.glb' },
] as const;
export const speciesOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < SPECIES.length;
