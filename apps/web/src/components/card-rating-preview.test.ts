import type { CardReviewEvent } from '@408os/domain';
import { describe, expect, it } from 'vitest';
import { previewCardRatingSchedule } from './card-rating-preview';

const card = { id: 'card-queue', version: '1.0' };
const baseRound = {
  id: 'round-1',
  queue: ['card-queue', 'card-cache'],
  cursor: 0,
};

function makeEvent(overrides: Partial<CardReviewEvent>): CardReviewEvent {
  return {
    id: 'ev-1',
    sessionId: 'round-prev',
    cardId: 'card-queue',
    cardVersion: '1.0',
    rating: 1,
    ordinal: 1,
    queueIndex: 0,
    reviewedAt: '2026-11-28T02:00:00.000Z',
    activeDurationMs: 1_000,
    ...overrides,
  };
}

describe('previewCardRatingSchedule', () => {
  it('computes honest first-pass schedules for a brand new card', () => {
    const previews = previewCardRatingSchedule(card, baseRound, [], '2026-11-29T12:00:00+08:00');

    expect(previews[0]).toMatchObject({
      intervalDays: 1,
      dueOn: '2026-11-30',
      repeatsInRound: true,
      sameDayCapped: false,
      entersMultiDayInterval: false,
      shortHint: '本轮重练 · 次日',
    });
    expect(previews[0.5]).toMatchObject({
      intervalDays: 1,
      dueOn: '2026-11-30',
      repeatsInRound: true,
      shortHint: '本轮重练 · 次日',
    });
    expect(previews[1]).toMatchObject({
      intervalDays: 1,
      dueOn: '2026-11-30',
      repeatsInRound: false,
      entersMultiDayInterval: false,
      shortHint: '次日巩固',
    });
  });

  it('reflects the 3-presentation retry ceiling in the current round', () => {
    const thirdPresentationRound = {
      id: 'round-1',
      queue: ['card-queue', 'card-cache', 'card-queue', 'card-queue'],
      cursor: 3,
    };
    const previews = previewCardRatingSchedule(card, thirdPresentationRound, [], '2026-11-29T12:00:00+08:00');

    expect(previews[0].repeatsInRound).toBe(false);
    expect(previews[0].shortHint).toBe('次日再练');
    expect(previews[0.5].repeatsInRound).toBe(false);
    expect(previews[0.5].shortHint).toBe('次日再练');
  });

  it('computes exact multi-day spaced intervals from prior clean review days', () => {
    const onePriorDay = [makeEvent({ id: 'ev-day1', reviewedAt: '2026-11-28T10:00:00+08:00', rating: 1 })];
    const secondDay = previewCardRatingSchedule(card, baseRound, onePriorDay, '2026-11-29T12:00:00+08:00');

    expect(secondDay[1]).toMatchObject({
      intervalDays: 3,
      dueOn: '2026-12-02',
      entersMultiDayInterval: true,
      shortHint: '进入间隔 · 3 天',
    });

    const twoPriorDays = [
      makeEvent({ id: 'ev-day1', reviewedAt: '2026-11-25T10:00:00+08:00', rating: 1 }),
      makeEvent({ id: 'ev-day2', reviewedAt: '2026-11-26T10:00:00+08:00', rating: 1 }),
    ];
    const thirdDay = previewCardRatingSchedule(card, baseRound, twoPriorDays, '2026-11-29T12:00:00+08:00');
    // ease after 2 passes = 2.5 + 0.1 + 0.1 = 2.7; interval = round(3 * 2.7) = 8
    expect(thirdDay[1]).toMatchObject({
      intervalDays: 8,
      dueOn: '2026-12-07',
      entersMultiDayInterval: true,
      shortHint: '进入间隔 · 8 天',
    });
  });

  it('honors same-day minimum rating when the card was already rated 忘记 or 模糊 today', () => {
    const events = [
      makeEvent({ id: 'ev-day1', reviewedAt: '2026-11-25T10:00:00+08:00', rating: 1 }),
      makeEvent({ id: 'ev-today-again', reviewedAt: '2026-11-29T09:00:00+08:00', rating: 0.5 }),
    ];
    const previews = previewCardRatingSchedule(card, baseRound, events, '2026-11-29T12:00:00+08:00');

    expect(previews[1]).toMatchObject({
      intervalDays: 1,
      dueOn: '2026-11-30',
      sameDayCapped: true,
      entersMultiDayInterval: false,
      shortHint: '完成本轮 · 次日',
    });
  });
});
