import {
  beijingDate,
  replayCardSchedule,
  type CardRating,
  type CardReviewEvent,
  type FlashcardDefinition,
  type ReviewSession,
} from '@408os/domain';

export type CardRatingTone = 'again' | 'fuzzy' | 'good';

export interface CardRatingOption {
  rating: CardRating;
  label: string;
  keycap: string;
  tone: CardRatingTone;
}

export const CARD_RATING_OPTIONS: readonly CardRatingOption[] = [
  { rating: 0, label: '忘记', keycap: '1', tone: 'again' },
  { rating: 0.5, label: '模糊', keycap: '2', tone: 'fuzzy' },
  { rating: 1, label: '记得', keycap: '3', tone: 'good' },
];

export interface CardRatingPreview {
  rating: CardRating;
  intervalDays: number;
  dueOn: string;
  repeatsInRound: boolean;
  sameDayCapped: boolean;
  entersMultiDayInterval: boolean;
  shortHint: string;
  detailHint: string;
}

/**
 * Computes deterministic next-schedule hints for rating a card right now by running
 * the domain's real `replayCardSchedule` plus `advanceReviewSession`'s bounded-retry rule.
 */
export function previewCardRatingSchedule(
  card: Pick<FlashcardDefinition, 'id' | 'version'>,
  round: Pick<ReviewSession, 'id' | 'queue' | 'cursor'>,
  events: readonly CardReviewEvent[],
  nowIso: string,
): Record<CardRating, CardRatingPreview> {
  const today = beijingDate(nowIso);
  const ordinal = round.queue.slice(0, round.cursor + 1).filter((id) => id === card.id).length;

  let priorTodayMinRating: CardRating | null = null;
  for (const event of events) {
    if (event.cardId !== card.id || event.cardVersion !== card.version) continue;
    if (beijingDate(event.reviewedAt) !== today) continue;
    priorTodayMinRating = priorTodayMinRating === null
      ? event.rating
      : (Math.min(priorTodayMinRating, event.rating) as CardRating);
  }
  const sameDayCapped = priorTodayMinRating !== null && priorTodayMinRating < 0.6;

  const previewOne = (rating: CardRating): CardRatingPreview => {
    const simulated = replayCardSchedule([
      ...events,
      {
        id: `__preview-${card.id}-${rating}`,
        sessionId: round.id,
        cardId: card.id,
        cardVersion: card.version,
        rating,
        ordinal,
        queueIndex: round.cursor,
        reviewedAt: nowIso,
        activeDurationMs: 0,
      },
    ]);
    const schedule = simulated.find((entry) => entry.cardId === card.id && entry.cardVersion === card.version);
    const intervalDays = schedule?.intervalDays ?? 1;
    const dueOn = schedule?.dueOn ?? today;
    const repeatsInRound = rating < 1 && ordinal < 3;
    const entersMultiDayInterval = rating === 1 && !sameDayCapped && intervalDays >= 3;

    let shortHint: string;
    let detailHint: string;
    if (rating < 1) {
      if (repeatsInRound) {
        shortHint = '本轮重练 · 次日';
        detailHint = `本轮稍后再次出现，下次排期 ${dueOn}（次日再练）`;
      } else {
        shortHint = '次日再练';
        detailHint = `本轮重试已达上限，下次排期 ${dueOn}（次日再练）`;
      }
    } else if (sameDayCapped) {
      shortHint = '完成本轮 · 次日';
      detailHint = `今日曾评忘记或模糊，同日取最低分，下次排期 ${dueOn}（次日再练）`;
    } else if (intervalDays >= 3) {
      shortHint = `进入间隔 · ${intervalDays} 天`;
      detailHint = `进入跨日间隔，下次排期 ${dueOn}（${intervalDays} 天后再练）`;
    } else {
      shortHint = '次日巩固';
      detailHint = `首次通过，下次排期 ${dueOn}（次日巩固后进入多日间隔）`;
    }

    return {
      rating,
      intervalDays,
      dueOn,
      repeatsInRound,
      sameDayCapped,
      entersMultiDayInterval,
      shortHint,
      detailHint,
    };
  };

  return {
    0: previewOne(0),
    0.5: previewOne(0.5),
    1: previewOne(1),
  };
}
