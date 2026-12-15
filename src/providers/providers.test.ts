import { describe, expect, it } from 'vitest';
import { SAMPLE_REGULATIONS } from '../samples';
import { AnthropicDraftProvider } from './AnthropicDraftProvider';
import { SampleDraftProvider } from './SampleDraftProvider';
import { DraftError } from './types';
import type { DraftEvent, DraftProvider } from './types';

async function collect(provider: DraftProvider, text: string, signal?: AbortSignal): Promise<DraftEvent[]> {
  const events: DraftEvent[] = [];
  for await (const event of provider.draft({ text, signal })) events.push(event);
  return events;
}

async function expectDraftError(promise: Promise<unknown>, kind: DraftError['kind']) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DraftError);
    expect((error as DraftError).kind).toBe(kind);
    return;
  }
  throw new Error(`Expected a DraftError(${kind})`);
}

describe('SampleDraftProvider', () => {
  const sample = SAMPLE_REGULATIONS[0];

  it('streams a document, every item, then a labelled demo draft', async () => {
    const events = await collect(new SampleDraftProvider({ delayMs: 0 }), sample.text);
    expect(events[0].type).toBe('status');
    expect(events.filter((e) => e.type === 'item')).toHaveLength(sample.items.length);
    const done = events.at(-1);
    expect(done?.type).toBe('done');
    if (done?.type === 'done') {
      expect(done.draft.isDemo).toBe(true);
      expect(done.draft.providerLabel).toMatch(/demo mode/i);
    }
  });

  it('explains that demo mode only knows the samples', async () => {
    await expectDraftError(collect(new SampleDraftProvider({ delayMs: 0 }), '§ 1. Some other law.'), 'unsupported-text');
  });

  it('rejects empty text', async () => {
    await expectDraftError(collect(new SampleDraftProvider({ delayMs: 0 }), '   '), 'empty-text');
  });

  it('can simulate a mid-stream failure', async () => {
    await expectDraftError(collect(new SampleDraftProvider({ delayMs: 0, failAfterItems: 3 }), sample.text), 'simulated');
  });

  it('can be cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expectDraftError(collect(new SampleDraftProvider({ delayMs: 0 }), sample.text, controller.signal), 'aborted');
  });
});

describe('AnthropicDraftProvider', () => {
  const text = '§ 1. Businesses with 50 or more employees shall file a plan.';
  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('sends clauses (never a key) and validates the response', async () => {
    let sentBody: unknown;
    const fetchImpl: typeof fetch = async (_input, init) => {
      sentBody = JSON.parse(String(init?.body));
      expect(JSON.stringify(init?.headers ?? {})).not.toMatch(/x-api-key/i);
      return jsonResponse({
        name: 'Plans',
        items: [
          { kind: 'step', id: 'i1', step: { id: 'a', title: 'A', defaultNext: { kind: 'end' } }, clauseIds: ['s1'], confidence: 0.9, rationale: 'r' },
          { kind: 'step', id: 'i2', step: { id: 'b', title: 'B', defaultNext: null }, clauseIds: ['s9'], confidence: 0.9, rationale: 'r' },
        ],
      });
    };
    const events = await collect(new AnthropicDraftProvider({ endpoint: '/api/draft', fetchImpl }), text);
    expect(sentBody).toEqual({ title: 'Pasted regulation', clauses: [{ id: 's1', label: '§ 1', text }] });
    expect(events.filter((e) => e.type === 'item')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'warning')).toHaveLength(1);
    const done = events.at(-1);
    expect(done?.type === 'done' && done.draft.startStepId).toBe('a');
  });

  it('turns network failures into friendly errors', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expectDraftError(collect(new AnthropicDraftProvider({ endpoint: '/x', fetchImpl }), text), 'network');
  });

  it('reports HTTP errors', async () => {
    const fetchImpl: typeof fetch = async () => jsonResponse({ error: 'busy' }, 529);
    await expectDraftError(collect(new AnthropicDraftProvider({ endpoint: '/x', fetchImpl }), text), 'service');
  });

  it('reports empty or ungrounded drafts', async () => {
    const fetchImpl: typeof fetch = async () => jsonResponse({ items: [] });
    await expectDraftError(collect(new AnthropicDraftProvider({ endpoint: '/x', fetchImpl }), text), 'bad-response');
  });
});
