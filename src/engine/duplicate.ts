import type { Branding, FormatOptions, Rules, Tournament } from '../types';

/** Starting values for the "New tournament" form. Holds setup only: never results, dates or sharing. */
export interface DuplicateSeed {
  sourceName: string;
  name: string;
  sportId: string;
  sportName: string;
  emoji: string;
  noun: string;
  format: FormatOptions;
  rules: Rules;
  /** Names in seeding order. */
  entries: string[];
  signups: boolean;
  capacity?: number;
  signupNote: string;
  branding?: Branding;
}

/** "Cup" → "Cup (copy)" → "Cup (copy 2)", skipping names already in use. */
export function copyName(name: string, existing: string[]): string {
  const base = name.replace(/ \(copy(?: \d+)?\)$/i, '');
  const taken = new Set(existing.map((x) => x.trim().toLowerCase()));
  for (let i = 1; ; i++) {
    const candidate = `${base} (copy${i > 1 ? ` ${i}` : ''})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export function duplicateSeed(t: Tournament, existing: string[]): DuplicateSeed {
  return {
    sourceName: t.name,
    name: copyName(t.name, existing),
    sportId: t.sportId,
    sportName: t.sportName,
    emoji: t.emoji,
    noun: t.participantNoun,
    format: structuredClone(t.format),
    rules: structuredClone(t.rules),
    entries: [...t.participants].sort((a, b) => a.seed - b.seed).map((p) => p.name),
    signups: t.phase === 'setup',
    capacity: t.registration?.capacity,
    signupNote: t.registration?.message ?? '',
    branding: t.branding && structuredClone(t.branding),
  };
}
