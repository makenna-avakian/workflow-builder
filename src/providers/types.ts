import type { DraftItem, SourceDocument, WorkflowDraft } from '../engine';

export interface DraftRequest {
  /** The regulation text the user pasted or picked. */
  text: string;
  /** Optional display title for the source document. */
  title?: string;
  signal?: AbortSignal;
}

/**
 * Drafting is modelled as a stream of events so the UI can show progress
 * ("streaming-style") whether the provider truly streams or not.
 */
export type DraftEvent =
  | { type: 'status'; message: string }
  | { type: 'document'; document: SourceDocument }
  | { type: 'item'; item: DraftItem }
  | { type: 'warning'; message: string }
  | { type: 'done'; draft: WorkflowDraft };

export type DraftErrorKind = 'unsupported-text' | 'empty-text' | 'network' | 'service' | 'bad-response' | 'aborted' | 'simulated';

export class DraftError extends Error {
  readonly kind: DraftErrorKind;
  /** Friendly, actionable copy for the UI. */
  readonly userMessage: string;

  constructor(kind: DraftErrorKind, userMessage: string, options?: { cause?: unknown }) {
    super(userMessage);
    this.name = 'DraftError';
    this.kind = kind;
    this.userMessage = userMessage;
    if (options?.cause !== undefined) (this as { cause?: unknown }).cause = options.cause;
  }
}

export interface DraftProvider {
  id: string;
  /** Shown in the UI next to every draft this provider produces. */
  label: string;
  /** Demo providers return canned output and must be labelled as such. */
  isDemo: boolean;
  draft(request: DraftRequest): AsyncGenerator<DraftEvent, void, undefined>;
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DraftError && error.kind === 'aborted') ||
    (typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError')
  );
}
