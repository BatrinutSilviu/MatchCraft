import { describe, expect, it } from 'vitest';
import { createTournament } from './generate';
import { copyName, duplicateSeed } from './duplicate';
import { getSport } from '../sports';
import type { Tournament } from '../types';

const source = (): Tournament => ({
  ...createTournament({
    id: 't1', name: 'Cup', sportId: 'football', sportName: 'Football', emoji: '⚽', participantNoun: 'Team',
    format: { kind: 'league', legs: 2, groupCount: 2, advancePerGroup: 2, thirdPlace: false, swissRounds: 5 },
    rules: structuredClone(getSport('football').rules),
    participants: [{ id: 'b', name: 'Second', seed: 2 }, { id: 'a', name: 'First', seed: 1 }],
    branding: { accent: '#112233', sponsors: [{ name: 'Acme' }] },
  }),
  shareId: 'secret', version: 7, role: 'editor', ownerName: 'Ana',
});

describe('duplicating a tournament', () => {
  it('names copies without stacking suffixes', () => {
    expect(copyName('Cup', ['Cup'])).toBe('Cup (copy)');
    expect(copyName('Cup', ['Cup', 'cup (copy)'])).toBe('Cup (copy 2)');
    expect(copyName('Cup (copy)', ['Cup', 'Cup (copy)'])).toBe('Cup (copy 2)');
    expect(copyName('Cup (copy 2)', ['Cup (copy)', 'Cup (copy 2)'])).toBe('Cup (copy 3)');
  });

  it('copies the setup, with entries in seeding order', () => {
    const t = source();
    const s = duplicateSeed(t, ['Cup']);
    expect(s).toMatchObject({ name: 'Cup (copy)', sportId: 'football', noun: 'Team', entries: ['First', 'Second'], signups: false });
    expect(s.format).toEqual(t.format);
    expect(s.rules).toEqual(t.rules);
    expect(s.branding).toEqual(t.branding);
  });

  it('leaves out results, schedule, sharing and ownership', () => {
    const s = duplicateSeed({ ...source(), schedule: { start: 1, courts: ['A'], matchMinutes: 10, breakMinutes: 0 } }, []);
    for (const key of ['id', 'matches', 'schedule', 'shareId', 'version', 'role', 'ownerName', 'participants']) expect(s).not.toHaveProperty(key);
  });

  it('does not share objects with the original', () => {
    const t = source();
    const s = duplicateSeed(t, []);
    s.rules.tiebreakers.pop();
    s.format.legs = 1;
    s.branding!.sponsors!.pop();
    expect(t).toMatchObject({ format: { legs: 2 }, branding: { sponsors: [{ name: 'Acme' }] } });
    expect(t.rules.tiebreakers).toEqual(getSport('football').rules.tiebreakers);
  });

  it('keeps sign-ups on while the original is still collecting entries', () => {
    const s = duplicateSeed({ ...source(), phase: 'setup', registration: { open: true, capacity: 0, message: 'Hi' } }, []);
    expect(s).toMatchObject({ signups: true, capacity: 0, signupNote: 'Hi' });
  });
});
