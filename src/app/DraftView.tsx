import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Decisions, DraftItem, Field, SourceDocument, Workflow, WorkflowDraft } from '../engine';
import { acceptAllConfident, assembleWorkflow, confidenceBand, decisionFor, needsReview, reviewProgress, validateWorkflow } from '../engine';
import { ClauseTraceView, DraftReviewItem, ValidationPanel } from '../components';
import { AnthropicDraftProvider, configuredDraftEndpoint, DraftError, isAbortError, SampleDraftProvider } from '../providers';
import type { DraftProvider } from '../providers';
import { SAMPLE_REGULATIONS } from '../samples';

export interface DraftViewProps {
  onSendToBuilder: (workflow: Workflow) => void;
}

type Phase = 'idle' | 'drafting' | 'ready' | 'error';
type ListFilter = 'all' | 'review' | 'pending';

function firstStepId(items: DraftItem[]): string {
  for (const item of items) if (item.kind === 'step') return item.step.id;
  return '';
}

export function DraftView({ onSendToBuilder }: DraftViewProps) {
  const id = useId();
  const endpoint = configuredDraftEndpoint();
  const [sampleId, setSampleId] = useState<string>(SAMPLE_REGULATIONS[0].id);
  const [text, setText] = useState<string>(SAMPLE_REGULATIONS[0].text);
  const [providerId, setProviderId] = useState<'sample' | 'anthropic'>('sample');
  const [simulateHiccup, setSimulateHiccup] = useState(false);

  const [phase, setPhase] = useState<Phase>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [sourceDoc, setSourceDoc] = useState<SourceDocument | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [draft, setDraft] = useState<WorkflowDraft | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [clauseFilter, setClauseFilter] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  /** Decisions as they were just before a bulk accept, so it can be undone in one click. */
  const [bulkUndo, setBulkUndo] = useState<{ before: Decisions; count: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const documentIdRef = useRef<string | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const provider: DraftProvider = useMemo(() => {
    if (providerId === 'anthropic' && endpoint) return new AnthropicDraftProvider({ endpoint });
    return new SampleDraftProvider({ failAfterItems: simulateHiccup ? 9 : undefined });
  }, [providerId, endpoint, simulateHiccup]);

  const run = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('drafting');
    setError(null);
    setWarnings([]);
    setItems([]);
    setDraft(null);
    setActiveItemId(null);
    setClauseFilter(null);
    setBulkUndo(null);
    setStatusMessage('Warming up…');
    const title = SAMPLE_REGULATIONS.find((s) => s.id === sampleId && s.text === text)?.title;
    let gotDocument = sourceDoc !== null;

    try {
      for await (const event of provider.draft({ text, title, signal: controller.signal })) {
        if (controller.signal.aborted) return;
        switch (event.type) {
          case 'status':
            setStatusMessage(event.message);
            break;
          case 'document':
            // Keep decisions when re-drafting the same document (e.g. after a hiccup).
            gotDocument = true;
            if (documentIdRef.current !== event.document.id) setDecisions({});
            documentIdRef.current = event.document.id;
            setSourceDoc(event.document);
            break;
          case 'item':
            setItems((prev) => [...prev, event.item]);
            break;
          case 'warning':
            setWarnings((prev) => [...prev, event.message]);
            break;
          case 'done':
            setDraft(event.draft);
            setPhase('ready');
            requestAnimationFrame(() => resultsHeadingRef.current?.focus());
            break;
        }
      }
    } catch (err) {
      if (isAbortError(err)) {
        setPhase(gotDocument ? 'error' : 'idle');
        setError(gotDocument ? 'Drafting was cancelled. Items drafted so far are still here to review.' : null);
        return;
      }
      setPhase('error');
      setError(err instanceof DraftError ? err.userMessage : 'Something unexpected went wrong while drafting. Please try again.');
    }
  };

  const cancel = () => abortRef.current?.abort();

  const startOver = () => {
    const decided = Object.values(decisions).filter((d) => d !== undefined && d.status !== 'pending').length;
    if (decided > 0 && !window.confirm(`Start over with different text? Your ${decided} review decision${decided === 1 ? '' : 's'} will be cleared.`)) return;
    abortRef.current?.abort();
    setBulkUndo(null);
    setPhase('idle');
    setSourceDoc(null);
    setItems([]);
    setDraft(null);
    setDecisions({});
    documentIdRef.current = null;
    setError(null);
    setWarnings([]);
    setActiveItemId(null);
    setClauseFilter(null);
  };

  // Lookups for describing items.
  const fields = useMemo(() => {
    const map = new Map<string, { field: Field }>();
    for (const item of items) if (item.kind === 'field') map.set(item.field.id, { field: item.field });
    return map;
  }, [items]);
  const stepTitle = (stepId: string) => {
    const step = items.find((i) => i.kind === 'step' && i.step.id === stepId);
    return step?.kind === 'step' ? step.step.title : stepId;
  };
  const clauseLabel = (clauseId: string) => sourceDoc?.clauses.find((c) => c.id === clauseId)?.label ?? clauseId;
  const citationCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) for (const cid of item.clauseIds) counts[cid] = (counts[cid] ?? 0) + 1;
    return counts;
  }, [items]);

  const workingDraft: WorkflowDraft | null =
    draft ??
    (sourceDoc
      ? {
          id: `partial-${sourceDoc.id}`,
          name: sourceDoc.title,
          document: sourceDoc,
          startStepId: firstStepId(items),
          items,
          providerLabel: provider.label,
          isDemo: provider.isDemo,
        }
      : null);

  const progress = workingDraft ? reviewProgress(workingDraft, decisions) : null;
  const assembled = useMemo(() => (draft ? assembleWorkflow(draft, decisions) : null), [draft, decisions]);
  const assembledIssues = useMemo(() => (assembled ? validateWorkflow(assembled.workflow) : []), [assembled]);
  const confidentPending = items.filter(
    (i) => decisionFor(decisions, i.id).status === 'pending' && !needsReview(i) && confidenceBand(i.confidence) === 'high',
  ).length;

  const visibleItems = items.filter((item) => {
    if (clauseFilter && !item.clauseIds.includes(clauseFilter)) return false;
    if (listFilter === 'review') return needsReview(item);
    if (listFilter === 'pending') return decisionFor(decisions, item.id).status === 'pending';
    return true;
  });

  const activeItem = items.find((i) => i.id === activeItemId);
  const canSend = phase === 'ready' && progress !== null && progress.pending === 0 && (assembled?.workflow.steps.length ?? 0) > 0;
  const showInput = !sourceDoc;
  const isDemo = provider.isDemo;

  return (
    <div className="draft">
      <div className={`banner ${isDemo ? '' : 'draft__live-banner'}`}>
        <span aria-hidden="true">{isDemo ? '🧪' : '⚡'}</span>
        <p>
          {isDemo ? (
            <>
              <strong>Sample AI draft (demo mode).</strong> Drafts for the bundled fictional regulations are pre-written to show how AI
              drafting would work. No AI is called and nothing leaves your browser.
            </>
          ) : (
            <>
              <strong>Live AI draft.</strong> Clauses are sent to your backend at <code>{endpoint}</code>, which calls Claude. Every item still
              needs your review.
            </>
          )}
        </p>
      </div>

      <div className="draft__columns">
        <section className="draft__source card" aria-label="Source regulation">
          {showInput ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void run();
              }}
            >
              <h2>1. Start from a regulation</h2>
              <fieldset className="draft__samples">
                <legend className="label">Pick a sample (fictional)</legend>
                {SAMPLE_REGULATIONS.map((s) => (
                  <label key={s.id} className="draft__sample" data-checked={sampleId === s.id && text === s.text}>
                    <input
                      type="radio"
                      name={`${id}-sample`}
                      checked={sampleId === s.id && text === s.text}
                      onChange={() => {
                        setSampleId(s.id);
                        setText(s.text);
                      }}
                    />
                    <span>
                      <strong>{s.title}</strong>
                      <span className="hint"> · {s.jurisdiction}</span>
                      <br />
                      <span className="hint">{s.blurb}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div>
                <label className="label" htmlFor={`${id}-text`}>
                  …or paste regulation text
                </label>
                <textarea
                  id={`${id}-text`}
                  className="textarea draft__textarea"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  aria-describedby={`${id}-text-hint`}
                  spellCheck={false}
                />
                <p id={`${id}-text-hint`} className="hint">
                  Sections like “§ 4.” and sub-clauses like “(b)” become traceable clauses.
                  {isDemo && ' Demo mode only drafts the samples above.'}
                </p>
              </div>

              {endpoint && (
                <fieldset className="draft__providers">
                  <legend className="label">Drafting engine</legend>
                  <label className="checkbox">
                    <input type="radio" name={`${id}-provider`} checked={providerId === 'sample'} onChange={() => setProviderId('sample')} />
                    Sample AI draft (demo mode)
                  </label>
                  <label className="checkbox">
                    <input type="radio" name={`${id}-provider`} checked={providerId === 'anthropic'} onChange={() => setProviderId('anthropic')} />
                    Live AI (your backend)
                  </label>
                </fieldset>
              )}

              {isDemo && (
                <label className="checkbox">
                  <input type="checkbox" checked={simulateHiccup} onChange={(e) => setSimulateHiccup(e.target.checked)} />
                  Simulate a hiccup partway through (to see the error state)
                </label>
              )}

              <div className="row">
                <button type="submit" className="btn btn--primary" disabled={phase === 'drafting' || !text.trim()}>
                  {phase === 'drafting' ? 'Drafting…' : 'Draft my workflow'}
                </button>
                {phase === 'drafting' && (
                  <button type="button" className="btn" onClick={cancel}>
                    Cancel
                  </button>
                )}
              </div>
              {phase === 'error' && error && (
                <div className="banner banner--error" role="alert">
                  <p>
                    <strong>Couldn’t draft that.</strong> {error}
                  </p>
                </div>
              )}
            </form>
          ) : (
            <div className="stack">
              <div className="row">
                <h2 className="spacer">Source</h2>
                <button type="button" className="btn btn--small" onClick={startOver}>
                  Use different text
                </button>
              </div>
              <ClauseTraceView
                document={sourceDoc}
                highlightedClauseIds={activeItem?.clauseIds ?? (clauseFilter ? [clauseFilter] : [])}
                citationCounts={citationCounts}
                selectedClauseId={clauseFilter}
                onClauseSelect={(cid) => {
                  setClauseFilter((current) => (current === cid ? null : cid));
                  setActiveItemId(null);
                }}
              />
            </div>
          )}
        </section>

        <section className="draft__review card" aria-labelledby={`${id}-review-heading`}>
          <div className="row">
            <h2 id={`${id}-review-heading`} ref={resultsHeadingRef} tabIndex={-1} className="spacer">
              2. Review the draft
            </h2>
            {(items.length > 0 || phase === 'drafting') && <span className="chip chip--accent">{workingDraft?.providerLabel ?? provider.label}</span>}
          </div>

          {items.length > 0 && (
            <p className="hint">
              Accept, edit or reject each item. Nothing reaches the builder without your OK. Use <strong>Show in source</strong> to check an
              item against the clause it came from.
            </p>
          )}

          <p className="visually-hidden" role="status" aria-live="polite">
            {phase === 'drafting' ? `${statusMessage} ${items.length} items so far.` : phase === 'ready' ? `Draft ready with ${items.length} items to review.` : ''}
          </p>

          {!sourceDoc && phase !== 'drafting' && (
            <div className="draft__empty">
              <p>
                <strong>Nothing to review yet.</strong>
              </p>
              <p className="hint">
                Pick a regulation and press “Draft my workflow”. The AI proposes steps, questions and branches, each linked to the clause
                it came from. You decide what makes it in.
              </p>
            </div>
          )}

          {phase === 'drafting' && (
            <div className="draft__progress" aria-hidden="true">
              <span className="draft__spinner" />
              <span>
                {statusMessage} {items.length > 0 && `(${items.length} drafted)`}
              </span>
              {sourceDoc && (
                <button type="button" className="btn btn--small" onClick={cancel}>
                  Cancel
                </button>
              )}
            </div>
          )}

          {phase === 'error' && error && sourceDoc && (
            <div className="banner banner--error" role="alert">
              <div className="stack">
                <p>
                  <strong>Drafting stopped early.</strong> {error}
                </p>
                <div className="row">
                  <button type="button" className="btn btn--small btn--primary" onClick={() => void run()}>
                    Try again
                  </button>
                  <span className="hint">Decisions you’ve already made are kept.</span>
                </div>
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <details className="draft__warnings">
              <summary>
                {warnings.length} item{warnings.length === 1 ? ' was' : 's were'} dropped or adjusted by safety checks
              </summary>
              <ul>
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}

          {progress && items.length > 0 && (
            <div className="draft__toolbar stack">
              <div className="draft__meter" aria-hidden="true">
                <span style={{ flexGrow: progress.accepted + progress.edited }} className="draft__meter-accepted" />
                <span style={{ flexGrow: progress.rejected }} className="draft__meter-rejected" />
                <span style={{ flexGrow: progress.pending }} className="draft__meter-pending" />
              </div>
              <p className="hint">
                <strong>{progress.accepted + progress.edited}</strong> accepted · <strong>{progress.rejected}</strong> rejected ·{' '}
                <strong>{progress.pending}</strong> waiting
                {progress.needsReviewPending > 0 && <> ({progress.needsReviewPending} flagged for a careful look)</>}
              </p>
              <div className="row">
                <label htmlFor={`${id}-filter`} className="hint">
                  Show
                </label>
                <select
                  id={`${id}-filter`}
                  className="select draft__filter"
                  value={listFilter}
                  onChange={(e) => setListFilter(e.target.value as ListFilter)}
                >
                  <option value="all">All items</option>
                  <option value="review">Needs review</option>
                  <option value="pending">Still waiting</option>
                </select>
                {clauseFilter && (
                  <button type="button" className="chip chip--accent" onClick={() => setClauseFilter(null)}>
                    Citing {clauseLabel(clauseFilter)} <span aria-hidden="true">✕</span>
                    <span className="visually-hidden">(clear filter)</span>
                  </button>
                )}
                <span className="spacer" />
                <button
                  type="button"
                  className="btn btn--small"
                  disabled={confidentPending === 0 || !workingDraft}
                  onClick={() => {
                    if (!workingDraft) return;
                    setBulkUndo({ before: decisions, count: confidentPending });
                    setDecisions(acceptAllConfident(workingDraft, decisions));
                  }}
                >
                  {confidentPending > 0 ? `Accept all ${confidentPending} high-confidence` : 'No high-confidence items left'}
                </button>
              </div>
              {bulkUndo ? (
                <div className="row draft__bulk-done" role="status">
                  <p className="hint spacer">
                    <strong>Accepted {bulkUndo.count} high-confidence items.</strong> Everything flagged or less certain is still waiting for you.
                  </p>
                  {progress.pending > 0 && listFilter !== 'pending' && (
                    <button type="button" className="btn btn--small btn--primary" onClick={() => setListFilter('pending')}>
                      Show the {progress.pending} still waiting
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--small btn--ghost"
                    onClick={() => {
                      setDecisions(bulkUndo.before);
                      setBulkUndo(null);
                    }}
                  >
                    Undo bulk accept
                  </button>
                </div>
              ) : (
                <p className="hint">Bulk accept skips anything flagged or below 85% confidence. Those always need a person.</p>
              )}
            </div>
          )}

          <ol className="draft__items">
            {visibleItems.map((item) => (
              <li key={item.id}>
                <DraftReviewItem
                  item={item}
                  decision={decisionFor(decisions, item.id)}
                  onDecide={(decision) => {
                    setBulkUndo(null);
                    setDecisions((prev) => ({ ...prev, [item.id]: decision }));
                  }}
                  isActive={activeItemId === item.id}
                  onActivate={() => setActiveItemId((current) => (current === item.id ? null : item.id))}
                  clauseLabel={clauseLabel}
                  stepTitle={stepTitle}
                  fields={fields}
                />
              </li>
            ))}
            {phase === 'drafting' &&
              [0, 1].map((n) => (
                <li key={`skeleton-${n}`} aria-hidden="true" className="draft__skeleton">
                  <span />
                  <span />
                  <span />
                </li>
              ))}
          </ol>
          {items.length > 0 && visibleItems.length === 0 && <p className="hint">No items match this filter.</p>}

          {phase === 'ready' && assembled && (
            <div className="draft__send card">
              <h3>3. Send it to the builder</h3>
              <p className="hint">
                Only accepted and edited items are included. The builder keeps each item’s link back to its clause.
              </p>
              {assembled.skipped.length > 0 && (
                <p className="hint">
                  {assembled.skipped.length} accepted item{assembled.skipped.length === 1 ? '' : 's'} can’t be placed because{' '}
                  {assembled.skipped.length === 1 ? 'its' : 'their'} step isn’t accepted
                  {progress && progress.pending > 0 ? ' (yet)' : ''}.
                </p>
              )}
              {assembled.workflow.steps.length > 0 && (
                <>
                  {progress && progress.pending > 0 && assembledIssues.some((i) => i.severity !== 'info') && (
                    <p className="hint">
                      This check only counts what you’ve accepted so far, so routes to steps still waiting for review show up as problems.
                      Most clear up as you finish reviewing.
                    </p>
                  )}
                  <ValidationPanel heading="If you sent it now…" issues={assembledIssues} />
                </>
              )}
              <div className="row">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!canSend}
                  aria-describedby={`${id}-send-hint`}
                  onClick={() => assembled && onSendToBuilder(assembled.workflow)}
                >
                  Send {assembled.includedItemIds.length} accepted items to the builder
                </button>
              </div>
              <p id={`${id}-send-hint`} className="hint">
                {progress && progress.pending > 0
                  ? `Review the ${progress.pending} remaining item${progress.pending === 1 ? '' : 's'} first. Every item needs a human decision.`
                  : assembled.workflow.steps.length === 0
                    ? 'Accept at least one step to build a workflow.'
                    : 'Ready when you are! You can keep editing everything in the builder.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
