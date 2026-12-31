// 🏛️ Molly Institute: the 8 labs split every discipline MECE — each tech node, topic and special card in exactly one lab.
import { describe, expect, it } from 'vitest';
import { LABS, LAB_BY_ID, PENDING_TECH, labOfSpecial, labOfTech, labPending, labTech, type LabSpecial } from '../../shared/learning/labs';
import { TECH, TECH_BY_ID } from '../../shared/learning/tech';
import { TOPICS } from '../../shared/learning/topics';

describe('Molly Institute labs', () => {
  it('has 8 labs with unique ids, names and icons', () => {
    expect(LABS).toHaveLength(8);
    for (const key of ['id', 'name', 'icon'] as const) expect(new Set(LABS.map(l => l[key])).size).toBe(LABS.length);
    for (const l of LABS) { expect(l.tagline.length).toBeGreaterThan(10); expect(l.color).toMatch(/^#[0-9a-f]{6}$/i); expect(l.name).toMatch(/Lab$/); }
  });

  it('every tech node is in exactly one lab', () => {
    for (const n of TECH) {
      const homes = LABS.filter(l => l.techIds.includes(n.id));
      expect(homes.map(l => l.id), n.id).toHaveLength(1);
      expect(labOfTech(n.id)).toBe(homes[0]);
    }
    expect(labOfTech('no-such-node')).toBeUndefined();
  });

  it('labs name no tech twice and no unknown tech (except nodes still landing)', () => {
    const all = LABS.flatMap(l => l.techIds);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(Object.hasOwn(TECH_BY_ID, id) || Object.hasOwn(PENDING_TECH, id), id).toBe(true);
  });

  it("'neuro' (How a Fly Learns) belongs to the Neuroscience Lab — before and after it lands in TECH", () => {
    expect(labOfTech('neuro')?.id).toBe('neuro');
    const landed = Object.hasOwn(TECH_BY_ID, 'neuro');
    expect(labPending(LAB_BY_ID.neuro)).toEqual(landed ? [] : ['neuro']);
    expect(labTech(LAB_BY_ID.neuro).map(n => n.id)).toEqual(landed ? ['neuro'] : []);
  });

  it('every topic is taught in exactly one lab (through its tech node)', () => {
    for (const t of TOPICS) {
      const homes = LABS.filter(l => labTech(l).some(n => n.topic === t.id));
      if (!homes.length && !TECH.some(n => n.topic === t.id) && Object.hasOwn(PENDING_TECH, t.id)) continue; // topic landed before its node
      expect(homes.map(l => l.id), t.id).toHaveLength(1);
    }
  });

  it('special cards: Neuro Lab in Neuroscience, Molly Arcade in Math & Engineering, each exactly once', () => {
    const specials = LABS.flatMap(l => l.special);
    expect(new Set(specials).size).toBe(specials.length);
    expect([...specials].sort()).toEqual(['arcade', 'neurolab', 'spacemap'] satisfies LabSpecial[]);
    expect(labOfSpecial('neurolab').id).toBe('neuro');
    expect(labOfSpecial('arcade').id).toBe('matheng');
  });

  it('no lab is empty (something to do today: a real tech node or a special card)', () => {
    for (const l of LABS) expect(labTech(l).length + l.special.length, l.id).toBeGreaterThan(0);
  });

  it('the agreed mapping', () => {
    const map = Object.fromEntries(LABS.map(l => [l.name, [...l.techIds, ...l.special]]));
    expect(map).toEqual({
      'Energy Lab': ['power', 'heat'],
      'Chemistry Lab': ['oxygen'],
      'Life Sciences Lab': ['plants'],
      'Neuroscience Lab': ['neuro', 'neurolab'],
      'Physics Lab': ['motion', 'shields'],
      'Math & Engineering Lab': ['area', 'arcade'],
      'Space Lab': ['fuel', 'pad', 'spacemap'],
      'Strategy & Invention Lab': ['teamwork', 'triz'],
    });
  });

  it('labTech keeps TECH order so prerequisites come first', () => {
    for (const l of LABS) {
      const ids = labTech(l).map(n => n.id);
      expect(ids).toEqual([...ids].sort((a, b) => TECH.findIndex(n => n.id === a) - TECH.findIndex(n => n.id === b)));
    }
  });
});
