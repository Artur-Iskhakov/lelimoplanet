// 📨 Offers on the Clan panel: an old card must never say Yes to something else (an alliance card agreeing to a merge).
import { describe, expect, it } from 'vitest';
import type { ClanView, Rel } from '../../shared/clans';
import { offersThatFit } from '../../client/src/ui/clans';

const clan = (id: number, ...members: string[]): ClanView => ({ id, name: `Clan ${id}`, tag: `C${id}`, color: 0, leader: members[0], members });
const all = ['invite', 'ally', 'peace', 'merge'].map(kind => ({ kind, clan: 1 }));
const kinds = (name: string, clans: ClanView[], rels: [number, number, Rel][] = []) => offersThatFit(all, name, { clans, rels }).map(o => o.kind);

describe('offers that still fit', () => {
  const two = [clan(1, 'ann'), clan(2, 'ben', 'bea')];
  it('a proposal stays only while the relation is the one it was made for', () => {
    expect(kinds('Ben', two)).toEqual(['ally']);
    expect(kinds('Ben', two, [[1, 2, 'war']])).toEqual(['peace']);
    expect(kinds('Ben', two, [[1, 2, 'ally']])).toEqual(['merge']);
  });
  it('proposals are for the leader, invitations for players without a clan, and the other clan must exist', () => {
    expect(kinds('Bea', two)).toEqual([]);
    expect(kinds('Zoe', two)).toEqual(['invite']);
    expect(kinds('Ben', [two[1]])).toEqual([]);
  });
});
