import type { ButtonHTMLAttributes } from 'react';
import type { ConceptState } from '../app/concept-register';
import { formatConceptPromotion, type ConceptPromotion } from './concept-lighting';

export type ConceptLightVariant = 'register' | 'spine' | 'bridge';

const VARIANT_BASE_CLASS: Record<ConceptLightVariant, string> = {
  register: 'bit',
  spine: 'almanac-bead',
  bridge: 'rl-concept-bit',
};

export interface ConceptLightDotProps {
  variant: ConceptLightVariant;
  state: ConceptState;
  isToday?: boolean;
  pulsing?: boolean;
  promoted?: boolean;
  className?: string;
}

export function ConceptLightDot({
  variant,
  state,
  isToday = false,
  pulsing = false,
  promoted = false,
  className,
}: ConceptLightDotProps) {
  const classes = [
    VARIANT_BASE_CLASS[variant],
    'concept-light-mark',
    `is-${state}`,
    isToday ? 'is-today' : '',
    pulsing ? 'is-concept-lit' : '',
    promoted ? 'is-concept-promoted' : '',
    className ?? '',
  ].filter(Boolean).join(' ');

  return (
    <i
      className={classes}
      aria-hidden="true"
      data-promoted={promoted ? 'true' : undefined}
    >
      {pulsing && <span className="concept-light-pulse" aria-hidden="true" />}
    </i>
  );
}

export interface ConceptLightButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant: Extract<ConceptLightVariant, 'register' | 'spine'>;
  conceptId: string;
  state: ConceptState;
  isToday?: boolean;
  isActive?: boolean;
  pulsing?: boolean;
  promoted?: boolean;
}

export function ConceptLightButton({
  variant,
  conceptId,
  state,
  isToday = false,
  isActive = false,
  pulsing = false,
  promoted = false,
  className,
  ...rest
}: ConceptLightButtonProps) {
  const classes = [
    VARIANT_BASE_CLASS[variant],
    'concept-light-mark',
    `is-${state}`,
    isToday ? 'is-today' : '',
    isActive ? 'is-active' : '',
    pulsing ? 'is-concept-lit' : '',
    promoted ? 'is-concept-promoted' : '',
    className ?? '',
  ].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      data-concept={conceptId}
      data-promoted={promoted ? 'true' : undefined}
      className={classes}
      {...rest}
    >
      {pulsing && <span className="concept-light-pulse" aria-hidden="true" />}
    </button>
  );
}

export interface ConceptPromotionBadgeProps {
  promotion: ConceptPromotion;
  pulsing?: boolean;
  showName?: boolean;
  compact?: boolean;
  className?: string;
}

export function ConceptPromotionBadge({
  promotion,
  pulsing = false,
  showName = false,
  compact = false,
  className,
}: ConceptPromotionBadgeProps) {
  const transition = formatConceptPromotion(promotion);
  const classes = [
    'concept-promotion-badge',
    `is-to-${promotion.to}`,
    pulsing ? 'is-pulsing' : '',
    compact ? 'is-compact' : '',
    className ?? '',
  ].filter(Boolean).join(' ');

  return (
    <span className={classes} aria-live="polite">
      <i className="concept-promotion-dot" aria-hidden="true" />
      <span className="concept-promotion-kicker">升阶</span>
      {showName && <strong className="concept-promotion-name">{promotion.name}</strong>}
      <span className="concept-promotion-step">{transition}</span>
    </span>
  );
}
