import { describe, expect, it } from 'vitest';
import type { CardReviewEvent, FlashcardDefinition, ReviewSession } from '@408os/domain';
import { validateReviewEvidence } from './learning-schema';

const start = '2026-11-20T00:00:00.000Z';
const later = '2026-11-20T00:01:00.000Z';
const cards = ['a', 'b', 'c'].map((id): FlashcardDefinition => ({
  id, version: '1', subject: 'data-structures', conceptIds: [], front: [], back: [], sources: [], reviewStatus: 'needs-review',
}));
const round: ReviewSession = { id: 'round', cards, queue: ['b', 'a', 'b', 'c'], cursor: 2,
  completedCardIds: ['a'], revision: 2, startedAt: start, updatedAt: later };
const first: CardReviewEvent = { id: JSON.stringify(['round', 0]), sessionId: 'round', cardId: 'b', cardVersion: '1',
  rating: 0, ordinal: 1, queueIndex: 0, reviewedAt: later, activeDurationMs: 10 };
const second: CardReviewEvent = { ...first, id: JSON.stringify(['round', 1]), queueIndex: 1, cardId: 'a', rating: 1 };

describe('review evidence after a focus', () => {
  it('allows a pending retry before an unseen card while preserving the scored prefix', () => {
    expect(() => validateReviewEvidence(round, [second, first])).not.toThrow();
  });
  it.each<[string, Partial<ReviewSession>, Partial<CardReviewEvent>]>([
    ['card at a scored position', { queue: ['a', 'b', 'b', 'c'] }, {}],
    ['duplicate pending card', { queue: ['b', 'a', 'b', 'b'] }, {}],
    ['missing pending retry', { queue: ['b', 'a', 'c'] }, {}],
    ['ordinal', {}, { ordinal: 2 }],
    ['card version', {}, { cardVersion: '2' }],
    ['queue index', {}, { queueIndex: 2 }],
    ['regressing event time', {}, { reviewedAt: start }],
    ['completion list', { completedCardIds: ['b'] }, {}],
    ['revision', { revision: 3 }, {}],
    ['last rating time', { updatedAt: start }, {}],
    ['completion time', { completedAt: later }, {}],
  ])('rejects a forged %s', (_name, roundChange, eventChange) => {
    expect(() => validateReviewEvidence({ ...round, ...roundChange }, [first, { ...second, ...eventChange }])).toThrow();
  });
  it('rejects a second score on a completed card even when the event matches its queue position', () => {
    const forged = { ...round, queue: ['b', 'b', 'a', 'c'], completedCardIds: ['b'] };
    expect(() => validateReviewEvidence(forged, [{ ...first, rating: 1 }, { ...second, cardId: 'b', ordinal: 2 }])).toThrow();
  });
});
