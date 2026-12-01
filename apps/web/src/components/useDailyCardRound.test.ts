import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDailyCardRound } from './useDailyCardRound';

const { navigate, focusCardInSession } = vi.hoisted(() => ({ navigate: vi.fn(), focusCardInSession: vi.fn() }));
const round = { id: 'round', dailyPlanId: '2026-11-20', completedCardIds: [], queue: ['a', 'b'], cursor: 0, revision: 0 };
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('../app/storage', () => ({ storage: { reviewRepository: { focusCardInSession } } }));
vi.mock('../app/LearningContext', () => ({ useLearning: () => ({ plan: { id: round.dailyPlanId, items: [] }, rounds: [round] }) }));
vi.mock('../app/StudyContext', () => ({ useStudy: () => ({ questions: [] }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('awaits focusing the selected card before navigating into the existing daily round', async () => {
  let finish!: () => void;
  focusCardInSession.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  const { result } = renderHook(() => useDailyCardRound());
  const entering = result.current.startCard('b');
  expect(focusCardInSession).toHaveBeenCalledWith(round, 'b');
  expect(navigate).not.toHaveBeenCalled();
  finish();
  await entering;
  expect(navigate).toHaveBeenCalledWith('/review/cards/round');
});

it('resumes directly when no card was selected', async () => {
  const { result } = renderHook(() => useDailyCardRound());
  await result.current.startCards();
  expect(focusCardInSession).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('/review/cards/round');
});
