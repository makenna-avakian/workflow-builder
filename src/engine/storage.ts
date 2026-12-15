import { parseWorkflowJson, serializeWorkflow } from './serialize';
import type { Workflow } from './types';

export const STORAGE_KEY = 'branchling:workflow:v1';

/** The subset of the Web Storage API we use, so tests can pass a fake. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type LoadResult =
  | { status: 'empty' }
  | { status: 'loaded'; workflow: Workflow }
  | { status: 'error'; message: string };

export type SaveResult = { ok: true } | { ok: false; message: string };

/**
 * `window.localStorage` can be missing (SSR, some embeds) or throw on access
 * (Safari private mode, blocked third-party storage), so even *getting* it is
 * wrapped in try/catch.
 */
export function getBrowserStorage(): KeyValueStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadWorkflow(storage: KeyValueStorage | null, key = STORAGE_KEY): LoadResult {
  if (!storage) return { status: 'empty' };
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { status: 'empty' };
    const parsed = parseWorkflowJson(raw);
    if (!parsed.ok) return { status: 'error', message: `Saved workflow couldn’t be read: ${parsed.errors[0]}` };
    return { status: 'loaded', workflow: parsed.value };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Storage is unavailable.' };
  }
}

export function saveWorkflow(storage: KeyValueStorage | null, workflow: Workflow, key = STORAGE_KEY): SaveResult {
  if (!storage) return { ok: false, message: 'Browser storage isn’t available, so changes won’t persist.' };
  try {
    storage.setItem(key, serializeWorkflow(workflow));
    return { ok: true };
  } catch (error) {
    // QuotaExceededError, SecurityError, etc.
    return { ok: false, message: error instanceof Error ? error.message : 'Couldn’t save to browser storage.' };
  }
}

export function clearWorkflow(storage: KeyValueStorage | null, key = STORAGE_KEY): SaveResult {
  if (!storage) return { ok: true };
  try {
    storage.removeItem(key);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Couldn’t clear browser storage.' };
  }
}
