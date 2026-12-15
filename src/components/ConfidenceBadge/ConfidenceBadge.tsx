import { confidenceBand, needsReview } from '../../engine';
import './ConfidenceBadge.css';

export interface ConfidenceBadgeProps {
  /** Model confidence, 0..1. */
  score: number;
  /** The model's own note about what it was unsure of, if any. */
  uncertainty?: string;
  /** Hide the percentage for a quieter badge. */
  hidePercent?: boolean;
}

const LABELS = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
} as const;

/**
 * Confidence is communicated with text and shape, never color alone:
 * ● high, ◐ medium, ○ low, and a "!" for items that need a human look.
 */
export function ConfidenceBadge({ score, uncertainty, hidePercent = false }: ConfidenceBadgeProps) {
  const band = confidenceBand(score);
  const review = needsReview({ confidence: score, uncertainty });
  const percent = Math.round(score * 100);
  const variant = review ? 'review' : band;
  const icon = review ? '!' : band === 'high' ? '●' : band === 'medium' ? '◐' : '○';
  const label = review ? 'Needs review' : LABELS[band];

  return (
    <span className={`confidence-badge confidence-badge--${variant}`} title={`${LABELS[band]} (${percent}%)`}>
      <span className="confidence-badge__icon" aria-hidden="true">
        {icon}
      </span>
      <span>
        {label}
        {!hidePercent && <span className="confidence-badge__percent"> · {percent}%</span>}
      </span>
    </span>
  );
}
