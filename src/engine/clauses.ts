import type { Clause } from './types';

const SECTION = /^§\s*(\d+(?:\.\d+)*)\.?(?:\s+|$)/;
const SUBSECTION = /^\(([a-z]{1,4}|\d{1,3})\)(?:\s+|$)/i;

/**
 * Splits regulation text into clauses with stable ids, deterministically and
 * *before* any AI sees it. The model may only cite these ids, which means
 * every drafted item can be traced back to text that really exists.
 *
 * Recognised structure:
 *   § 4. Heading text…        → id "s4",    label "§ 4"
 *   (b) Sub-clause text…      → id "s4b",   label "§ 4(b)"
 *   § 7.4.2 Heading…          → id "s7-4-2", label "§ 7.4.2"
 * Text before the first section becomes a "preamble" clause. If no sections
 * are found at all, blank-line-separated paragraphs become "¶ 1", "¶ 2", …
 */
export function splitIntoClauses(text: string): Clause[] {
  const lines: { text: string; start: number; end: number }[] = [];
  let offset = 0;
  for (const raw of text.split('\n')) {
    lines.push({ text: raw, start: offset, end: offset + raw.length });
    offset += raw.length + 1;
  }

  const hasSections = lines.some((l) => SECTION.test(l.text.trim()));
  return hasSections ? bySection(text, lines) : byParagraph(text, lines);
}

interface Draft {
  id: string;
  label: string;
  start: number;
  end: number;
}

function finish(text: string, drafts: Draft[]): Clause[] {
  const used = new Map<string, number>();
  return drafts
    .map((d) => {
      const n = (used.get(d.id) ?? 0) + 1;
      used.set(d.id, n);
      const id = n === 1 ? d.id : `${d.id}-${n}`;
      return { id, label: d.label, start: d.start, end: d.end, text: text.slice(d.start, d.end).trim() };
    })
    .filter((c) => c.text.length > 0);
}

function bySection(text: string, lines: { text: string; start: number; end: number }[]): Clause[] {
  const drafts: Draft[] = [];
  let section: string | null = null;
  let current: Draft | null = null;

  for (const line of lines) {
    const trimmed = line.text.trim();
    if (trimmed === '') continue;
    const lead = line.text.length - line.text.trimStart().length;
    const start = line.start + lead;

    const sec = SECTION.exec(trimmed);
    const sub = section ? SUBSECTION.exec(trimmed) : null;
    if (sec) {
      section = sec[1];
      current = { id: `s${section.replace(/\./g, '-')}`, label: `§ ${section}`, start, end: line.end };
      drafts.push(current);
    } else if (sub && section) {
      const key = sub[1].toLowerCase();
      current = { id: `s${section.replace(/\./g, '-')}${key}`, label: `§ ${section}(${key})`, start, end: line.end };
      drafts.push(current);
    } else if (current) {
      current.end = line.end;
    } else {
      current = { id: 'preamble', label: 'Preamble', start, end: line.end };
      drafts.push(current);
    }
  }
  return finish(text, drafts);
}

function byParagraph(text: string, lines: { text: string; start: number; end: number }[]): Clause[] {
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  for (const line of lines) {
    if (line.text.trim() === '') {
      current = null;
      continue;
    }
    if (current) {
      current.end = line.end;
    } else {
      const n = drafts.length + 1;
      current = { id: `p${n}`, label: `¶ ${n}`, start: line.start, end: line.end };
      drafts.push(current);
    }
  }
  return finish(text, drafts);
}
