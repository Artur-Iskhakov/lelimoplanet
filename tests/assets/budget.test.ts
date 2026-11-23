// VS-03: the asset budget check. Passes on the shipped models, fails on an over-budget fixture.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs dev tooling
import { checkAll, limitsFor, measure, violations } from '../../tools/assets/measure.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const budgets = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/assets/budgets.json'), 'utf8'));

/** A fake hero with `tris` triangles, `mats` materials (one primitive each) and `morphs` morph targets. */
async function fixture(tris: number, mats: number, morphs: number): Promise<string> {
  const doc = new Document();
  const buf = doc.createBuffer();
  const mesh = doc.createMesh('Fixture_LOD0');
  const per = Math.floor(tris / mats);
  for (let i = 0; i < mats; i++) {
    const pos = new Float32Array(per * 9).map((_, k) => (k * 7919) % 13);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
      .setMaterial(doc.createMaterial(`m${i}`));
    for (let t = 0; t < morphs && i === 0; t++) {
      prim.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos.length)).setBuffer(buf)));
    }
    mesh.addPrimitive(prim);
  }
  doc.createScene().addChild(doc.createNode('n').setMesh(mesh));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'leo-asset-')), 'fixture.glb');
  await new NodeIO().write(file, doc);
  return file;
}

describe('asset budget (VS-03)', () => {
  it('passes on every model that ships or is staged', async () => {
    const res = await checkAll(ROOT);
    expect(res.length).toBeGreaterThan(30);
    const bad = res.filter((r: { problems: string[] }) => r.problems.length).map((r: { rel: string; problems: string[] }) => `${r.rel}: ${r.problems.join('; ')}`);
    expect(bad).toEqual([]);
  });

  it('checks the hero models against the STYLE_LOCK hero row', async () => {
    const res = await checkAll(ROOT);
    for (const name of ['finn/finn_v2.glb', 'barbara/barbara_v2.glb']) {
      const r = res.find((x: { rel: string }) => x.rel.endsWith(name));
      expect(r, name).toBeTruthy();
      expect(r.limits).toMatchObject({ maxTris: 10000, maxTrisLod1: 4000, maxMaterials: 3, maxDrawCalls: 3, maxMorphs: 8 });
      expect(r.m.tris).toBeLessThanOrEqual(10000);
      expect(r.m.tris1).toBeLessThanOrEqual(4000);
    }
  });

  it('fails on an over-budget fixture, naming each broken limit', async () => {
    const m = await measure(await fixture(12000, 4, 9));
    const limits = limitsFor(budgets, 'art/models/finn/x.glb');
    const v: string[] = violations(m, limits);
    expect(v.join('|')).toContain('tris 12000 > maxTris 10000');
    expect(v.join('|')).toContain('materials 4 > maxMaterials 3');
    expect(v.join('|')).toContain('drawCalls 4 > maxDrawCalls 3');
    expect(v.join('|')).toContain('morphs 9 > maxMorphs 8');
  });

  it('passes a within-budget fixture', async () => {
    const m = await measure(await fixture(5000, 3, 8));
    expect(violations(m, limitsFor(budgets, 'art/models/finn/x.glb'))).toEqual([]);
  });
});
