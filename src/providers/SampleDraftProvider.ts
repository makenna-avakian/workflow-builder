import type { WorkflowDraft } from '../engine';
import { findSampleByText, sampleDocument, SAMPLE_REGULATIONS } from '../samples';
import type { SampleRegulation } from '../samples';
import { DraftError } from './types';
import type { DraftEvent, DraftProvider, DraftRequest } from './types';

export interface SampleDraftProviderOptions {
  /** Delay between streamed items, to make the demo feel alive. 0 in tests. */
  delayMs?: number;
  /** For demos and stories: fail after emitting this many items. */
  failAfterItems?: number;
  samples?: SampleRegulation[];
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DraftError('aborted', 'Drafting was cancelled.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DraftError('aborted', 'Drafting was cancelled.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Demo-mode provider. It never calls a model: it returns pre-written drafts
 * for the bundled sample regulations, streamed item by item. This keeps the
 * static GitHub Pages build free of API keys while still showing every UI
 * state (loading, streaming, needs-review, errors).
 */
export class SampleDraftProvider implements DraftProvider {
  readonly id = 'sample';
  readonly label = 'Sample AI draft (demo mode)';
  readonly isDemo = true;
  private readonly delayMs: number;
  private readonly failAfterItems?: number;
  private readonly samples: SampleRegulation[];

  constructor(options: SampleDraftProviderOptions = {}) {
    this.delayMs = options.delayMs ?? 140;
    this.failAfterItems = options.failAfterItems;
    this.samples = options.samples ?? SAMPLE_REGULATIONS;
  }

  async *draft({ text, signal }: DraftRequest): AsyncGenerator<DraftEvent, void, undefined> {
    if (!text.trim()) throw new DraftError('empty-text', 'Paste some regulation text (or pick a sample) first.');

    yield { type: 'status', message: 'Reading the regulation…' };
    await sleep(this.delayMs * 3, signal);

    const sample =
      this.samples === SAMPLE_REGULATIONS ? findSampleByText(text) : this.samples.find((s) => s.text.trim() === text.trim());
    if (!sample) {
      throw new DraftError(
        'unsupported-text',
        'Demo mode only knows the bundled sample regulations, so it can’t draft from custom text. Pick a sample, or connect your own backend (see the README) for live drafting.',
      );
    }

    const document = sampleDocument(sample);
    yield { type: 'document', document };
    yield { type: 'status', message: `Found ${document.clauses.length} clauses. Drafting steps, questions and branches…` };
    await sleep(this.delayMs * 2, signal);

    let emitted = 0;
    for (const item of sample.items) {
      if (this.failAfterItems !== undefined && emitted >= this.failAfterItems) {
        throw new DraftError('simulated', 'The drafting service hiccuped partway through (simulated). Your review so far is safe. Try again?');
      }
      await sleep(this.delayMs, signal);
      yield { type: 'item', item };
      emitted += 1;
    }

    const draft: WorkflowDraft = {
      id: `draft-${sample.id}`,
      name: sample.workflowName,
      description: `Drafted from ${sample.title}, ${sample.jurisdiction}.`,
      document,
      startStepId: sample.startStepId,
      items: sample.items,
      providerLabel: this.label,
      isDemo: true,
    };
    yield { type: 'status', message: 'Draft complete. Over to you for review!' };
    yield { type: 'done', draft };
  }
}
