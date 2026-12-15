import { splitIntoClauses } from '../engine';
import type { DraftItem, SourceDocument } from '../engine';
import { mapleHollowItems } from './mapleHollowDraft';
import { newCallowayItems } from './newCallowayDraft';
import { MAPLE_HOLLOW_RECYCLING, NEW_CALLOWAY_RENEWAL } from './regulations';

export interface SampleRegulation {
  id: string;
  title: string;
  jurisdiction: string;
  blurb: string;
  text: string;
  workflowName: string;
  startStepId: string;
  items: DraftItem[];
}

export const SAMPLE_REGULATIONS: SampleRegulation[] = [
  {
    id: 'maple-hollow-recycling',
    title: 'Commercial Recycling & Organics Ordinance',
    jurisdiction: 'City of Maple Hollow (fictional)',
    blurb: 'Thresholds, a voluntary opt-in, organics for food businesses, and a fuzzy “adequate space” waiver.',
    text: MAPLE_HOLLOW_RECYCLING,
    workflowName: 'Maple Hollow recycling compliance',
    startStepId: 'mh-business',
    items: mapleHollowItems,
  },
  {
    id: 'new-calloway-renewal',
    title: 'Small Business License Renewal Rule',
    jurisdiction: 'State of New Calloway (fictional)',
    blurb: 'Date windows, late fees, an open-ended ownership clause, and a revenue-triggered tax step.',
    text: NEW_CALLOWAY_RENEWAL,
    workflowName: 'New Calloway license renewal',
    startStepId: 'nc-license',
    items: newCallowayItems,
  },
];

export function sampleDocument(sample: SampleRegulation): SourceDocument {
  return { id: sample.id, title: sample.title, jurisdiction: sample.jurisdiction, clauses: splitIntoClauses(sample.text) };
}

/** Whitespace-insensitive match so a pasted sample is still recognised. */
export function findSampleByText(text: string): SampleRegulation | undefined {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const target = norm(text);
  return SAMPLE_REGULATIONS.find((s) => norm(s.text) === target);
}

export { starterWorkflow } from './starterWorkflow';
