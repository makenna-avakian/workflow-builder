import { parseDraftItems, splitIntoClauses } from '../engine';
import type { SourceDocument, WorkflowDraft } from '../engine';
import { DraftError } from './types';
import type { DraftEvent, DraftProvider, DraftRequest } from './types';

export interface AnthropicDraftProviderOptions {
  /**
   * URL of YOUR backend (see examples/server). The backend holds the
   * ANTHROPIC_API_KEY; this client never sees or sends a key.
   */
  endpoint: string;
  fetchImpl?: typeof fetch;
}

/** Request body sent to the backend. Clause ids are assigned client-side. */
export interface DraftServiceRequest {
  title: string;
  clauses: { id: string; label: string; text: string }[];
}

/** Response body expected from the backend. */
export interface DraftServiceResponse {
  name?: string;
  startStepId?: string;
  items: unknown[];
}

function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Live provider (stub). Calls a configurable backend that wraps the Anthropic
 * Messages API with the structured-output prompt in docs/draft-prompt.md.
 * Not deployed with the static demo: enable it by setting VITE_DRAFT_ENDPOINT.
 *
 * Every response is re-validated with `parseDraftItems`, so items citing
 * clauses that don't exist are dropped and malformed items are skipped.
 */
export class AnthropicDraftProvider implements DraftProvider {
  readonly id = 'anthropic';
  readonly label = 'Live AI draft (Claude via your backend)';
  readonly isDemo = false;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AnthropicDraftProviderOptions) {
    this.endpoint = options.endpoint;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  async *draft({ text, title, signal }: DraftRequest): AsyncGenerator<DraftEvent, void, undefined> {
    const clauses = splitIntoClauses(text);
    if (clauses.length === 0) throw new DraftError('empty-text', 'Paste some regulation text first.');

    const document: SourceDocument = { id: `pasted-${hash(text)}`, title: title?.trim() || 'Pasted regulation', clauses };
    yield { type: 'document', document };
    yield { type: 'status', message: `Split into ${clauses.length} clauses. Asking the drafting service…` };

    const body: DraftServiceRequest = {
      title: document.title,
      clauses: clauses.map(({ id, label, text: clauseText }) => ({ id, label, text: clauseText })),
    };

    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw new DraftError('aborted', 'Drafting was cancelled.', { cause: error });
      throw new DraftError('network', 'Couldn’t reach the drafting service. Check your connection or the endpoint URL and try again.', {
        cause: error,
      });
    }

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      throw new DraftError(
        'service',
        retryable
          ? `The drafting service is busy right now (HTTP ${response.status}). Give it a moment and try again.`
          : `The drafting service said no (HTTP ${response.status}). Check the server logs for details.`,
      );
    }

    let payload: DraftServiceResponse;
    try {
      payload = (await response.json()) as DraftServiceResponse;
    } catch (error) {
      throw new DraftError('bad-response', 'The drafting service sent back something that wasn’t JSON.', { cause: error });
    }

    yield { type: 'status', message: 'Checking the draft against the source clauses…' };
    const { items, warnings } = parseDraftItems(payload?.items, document);
    for (const message of warnings) yield { type: 'warning', message };
    if (items.length === 0) {
      throw new DraftError('bad-response', 'The draft came back empty or couldn’t be matched to the regulation. Try again or trim the text.');
    }
    for (const item of items) yield { type: 'item', item };

    const firstStep = items.find((i) => i.kind === 'step');
    const startStepId =
      typeof payload.startStepId === 'string' && items.some((i) => i.kind === 'step' && i.step.id === payload.startStepId)
        ? payload.startStepId
        : firstStep?.kind === 'step'
          ? firstStep.step.id
          : '';

    const draft: WorkflowDraft = {
      id: `draft-${document.id}`,
      name: typeof payload.name === 'string' && payload.name ? payload.name : document.title,
      document,
      startStepId,
      items,
      providerLabel: this.label,
      isDemo: false,
    };
    yield { type: 'done', draft };
  }
}
