import { describe, expect, it } from 'vitest';
import { splitIntoClauses } from './clauses';

const text = `CITY OF EXAMPLE
Ordinance 1

§ 1. Purpose.
Keep things tidy.

§ 2. Rules.
(a) Do the thing.
continued on a second line.
(b) Don't do the other thing.

§ 3.1 Dotted sections work too.
(a) Nested.
`;

describe('splitIntoClauses', () => {
  const clauses = splitIntoClauses(text);

  it('assigns stable ids and labels', () => {
    expect(clauses.map((c) => [c.id, c.label])).toEqual([
      ['preamble', 'Preamble'],
      ['s1', '§ 1'],
      ['s2', '§ 2'],
      ['s2a', '§ 2(a)'],
      ['s2b', '§ 2(b)'],
      ['s3-1', '§ 3.1'],
      ['s3-1a', '§ 3.1(a)'],
    ]);
  });

  it('keeps continuation lines with their clause', () => {
    expect(clauses.find((c) => c.id === 's2a')?.text).toBe('(a) Do the thing.\ncontinued on a second line.');
    expect(clauses.find((c) => c.id === 's1')?.text).toBe('§ 1. Purpose.\nKeep things tidy.');
  });

  it('records offsets that point back into the source text', () => {
    for (const clause of clauses) {
      expect(text.slice(clause.start, clause.end).trim()).toBe(clause.text);
    }
  });

  it('falls back to paragraphs when there are no sections', () => {
    const paras = splitIntoClauses('First paragraph.\nStill first.\n\nSecond one.');
    expect(paras.map((p) => p.label)).toEqual(['¶ 1', '¶ 2']);
    expect(paras[0].text).toBe('First paragraph.\nStill first.');
  });

  it('de-duplicates repeated ids', () => {
    const dup = splitIntoClauses('§ 1. A\n§ 1. B');
    expect(dup.map((c) => c.id)).toEqual(['s1', 's1-2']);
  });

  it('returns nothing for blank text', () => {
    expect(splitIntoClauses('  \n\n ')).toEqual([]);
  });
});
