import { useEffect, useId, useRef } from 'react';
import type { SourceDocument } from '../../engine';
import './ClauseTraceView.css';

export interface ClauseTraceViewProps {
  document: SourceDocument;
  /** Clauses linked to the currently selected draft item. */
  highlightedClauseIds?: string[];
  /** Clicking a clause, e.g. to filter draft items that cite it. */
  onClauseSelect?: (clauseId: string) => void;
  /** The clause currently used as a filter, if any. */
  selectedClauseId?: string | null;
  /** How many draft items cite each clause. */
  citationCounts?: Record<string, number>;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/**
 * The source regulation, split into clauses. Highlighted clauses show where a
 * drafted step, field or rule came from, which is the backbone of trust in an AI draft.
 */
export function ClauseTraceView({
  document,
  highlightedClauseIds = [],
  onClauseSelect,
  selectedClauseId = null,
  citationCounts,
}: ClauseTraceViewProps) {
  const headingId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const highlightKey = highlightedClauseIds.join('|');

  useEffect(() => {
    if (!highlightKey) return;
    const first = listRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]');
    first?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [highlightKey]);

  const highlighted = new Set(highlightedClauseIds);

  return (
    <section className="clause-trace" aria-labelledby={headingId}>
      <header className="clause-trace__header">
        <h2 id={headingId} className="clause-trace__heading">
          {document.title}
        </h2>
        {document.jurisdiction && <p className="hint">{document.jurisdiction}</p>}
        <p className="hint" aria-live="polite">
          {highlightedClauseIds.length > 0
            ? `Highlighting ${highlightedClauseIds.length} source ${highlightedClauseIds.length === 1 ? 'clause' : 'clauses'}.`
            : 'Select a draft item to see where it came from.'}
        </p>
      </header>

      <ol ref={listRef} className="clause-trace__list">
        {document.clauses.map((clause) => {
          const isHighlighted = highlighted.has(clause.id);
          const count = citationCounts?.[clause.id] ?? 0;
          const isSelected = selectedClauseId === clause.id;
          return (
            <li
              key={clause.id}
              className="clause-trace__clause"
              data-highlighted={isHighlighted}
              data-selected={isSelected}
            >
              <div className="clause-trace__meta">
                {onClauseSelect ? (
                  <button
                    type="button"
                    className="clause-trace__label"
                    aria-pressed={isSelected}
                    onClick={() => onClauseSelect(clause.id)}
                    aria-label={`${clause.label}: ${count} draft ${count === 1 ? 'item cites' : 'items cite'} this clause. ${isSelected ? 'Showing only those items.' : 'Show only those items.'}`}
                  >
                    {clause.label}
                  </button>
                ) : (
                  <span className="clause-trace__label">{clause.label}</span>
                )}
                {citationCounts && (
                  <span className="clause-trace__count" aria-hidden="true">
                    {count === 0 ? 'not used' : `${count} ${count === 1 ? 'item' : 'items'}`}
                  </span>
                )}
                {isHighlighted && <span className="visually-hidden">(source of the selected item)</span>}
              </div>
              <p className="clause-trace__text">{isHighlighted ? <mark>{clause.text}</mark> : clause.text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
