export * from './types';
export { SampleDraftProvider } from './SampleDraftProvider';
export type { SampleDraftProviderOptions } from './SampleDraftProvider';
export { AnthropicDraftProvider } from './AnthropicDraftProvider';
export type { AnthropicDraftProviderOptions, DraftServiceRequest, DraftServiceResponse } from './AnthropicDraftProvider';

/** Endpoint for the optional live provider, from build-time env. */
export function configuredDraftEndpoint(): string | undefined {
  const value = import.meta.env.VITE_DRAFT_ENDPOINT;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
