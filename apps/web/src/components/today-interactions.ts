import {
  attemptQuality,
  beijingDate,
  effectiveCards,
  nextCalendarDate,
  type Attempt,
  type CardReviewEvent,
  type DailyPlan,
  type FlashcardDefinition,
  type PersonalCard,
  type Question,
  type ReviewSession,
} from '@408os/domain';

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const;
const WEEKDAY_EN = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

export const SEEN_DONE_STORAGE_KEY = 'bitatlas.today.seenDone.v1';

export interface WeeklyDayRecord {
  date: string;
  shortDate: string;
  weekdayIndex: number;
  weekdayLabel: string;
  isToday: boolean;
  isFuture: boolean;
  studied: boolean;
  questionCount: number;
  attemptCount: number;
  wrongQuestionIds: string[];
  cardCount: number;
  cardReviewCount: number;
}

export interface WeeklyStudySummary {
  monday: string;
  sunday: string;
  today: string;
  studiedDays: number;
  days: WeeklyDayRecord[];
}

export interface WeeklyStudyInput {
  today: string;
  attempts: readonly Attempt[];
  questions: readonly Question[];
  events: readonly CardReviewEvent[];
  packCards?: readonly FlashcardDefinition[] | undefined;
  personalCards?: readonly PersonalCard[] | undefined;
}

function mondayOfWeek(today: string): string {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return nextCalendarDate(today, -weekday);
}

/**
 * Aggregates Monday–Sunday study activity in Beijing time (Asia/Shanghai)
 * using the same current-version filtering rules as the concept register.
 */
export function buildWeeklyStudySummary({
  today,
  attempts,
  questions,
  events,
  packCards = [],
  personalCards = [],
}: WeeklyStudyInput): WeeklyStudySummary {
  const monday = mondayOfWeek(today);
  const sunday = nextCalendarDate(monday, 6);
  const tomorrow = nextCalendarDate(today, 1);
  const weekStart = Date.parse(`${monday}T00:00:00+08:00`);
  const end = Date.parse(`${tomorrow}T00:00:00+08:00`);

  const questionById = new Map(questions.map((question) => [question.id, question]));

  // Keep both active and suspended same-version cards (mirrors concept-register.ts).
  const validCardVersions = new Map<string, string>();
  const registerCard = (card: FlashcardDefinition) => {
    const sourcesValid = card.sources.every(
      (source) => questionById.get(source.questionId)?.contentVersion === source.questionContentVersion,
    );
    if (sourcesValid) validCardVersions.set(card.id, card.version);
  };
  for (const card of effectiveCards(packCards, personalCards)) registerCard(card);
  for (const card of personalCards) {
    if (card.suspended) registerCard(card);
  }
  const enforceCardVersions = packCards.length > 0 || personalCards.length > 0;

  interface Bucket {
    questionIds: Set<string>;
    attemptCount: number;
    latestCorrectByQuestion: Map<string, { time: number; id: string; correct: boolean | null }>;
    cardIds: Set<string>;
    cardReviewCount: number;
  }

  const buckets = new Map<string, Bucket>();
  const dates: string[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = nextCalendarDate(monday, offset);
    dates.push(date);
    buckets.set(date, {
      questionIds: new Set<string>(),
      attemptCount: 0,
      latestCorrectByQuestion: new Map(),
      cardIds: new Set<string>(),
      cardReviewCount: 0,
    });
  }

  const seenAttempts = new Set<string>();
  for (const attempt of attempts) {
    const question = questionById.get(attempt.questionId);
    const time = Date.parse(attempt.submittedAt);
    if (
      !question
      || question.contentVersion !== attempt.questionContentVersion
      || !Number.isFinite(time)
      || time < weekStart
      || time >= end
      || seenAttempts.has(attempt.id)
      || (question.kind === 'single-choice' ? attempt.response.type !== 'choice' : attempt.response.type !== 'comprehensive')
      || attemptQuality(attempt, question) === null
    ) {
      continue;
    }
    seenAttempts.add(attempt.id);
    const date = beijingDate(new Date(time));
    const bucket = buckets.get(date);
    if (!bucket) continue;
    bucket.questionIds.add(question.id);
    bucket.attemptCount += 1;
    const previous = bucket.latestCorrectByQuestion.get(question.id);
    if (!previous || time > previous.time || (time === previous.time && attempt.id.localeCompare(previous.id) > 0)) {
      bucket.latestCorrectByQuestion.set(question.id, {
        time,
        id: attempt.id,
        correct: attempt.correct,
      });
    }
  }

  const seenEvents = new Set<string>();
  for (const event of events) {
    const time = Date.parse(event.reviewedAt);
    if (
      !Number.isFinite(time)
      || time < weekStart
      || time >= end
      || seenEvents.has(event.id)
      || ![0, 0.5, 1].includes(event.rating)
    ) {
      continue;
    }
    if (enforceCardVersions && validCardVersions.get(event.cardId) !== event.cardVersion) {
      continue;
    }
    seenEvents.add(event.id);
    const date = beijingDate(new Date(time));
    const bucket = buckets.get(date);
    if (!bucket) continue;
    bucket.cardIds.add(event.cardId);
    bucket.cardReviewCount += 1;
  }

  const days = dates.map((date, weekdayIndex): WeeklyDayRecord => {
    const bucket = buckets.get(date)!;
    const wrongQuestionIds = [...bucket.latestCorrectByQuestion.entries()]
      .filter(([, entry]) => entry.correct === false)
      .map(([questionId]) => questionId);
    const questionCount = bucket.questionIds.size;
    const cardCount = bucket.cardIds.size;
    return {
      date,
      shortDate: date.slice(5),
      weekdayIndex,
      weekdayLabel: WEEKDAY_LABELS[weekdayIndex]!,
      isToday: date === today,
      isFuture: date > today,
      studied: questionCount > 0 || cardCount > 0,
      questionCount,
      attemptCount: bucket.attemptCount,
      wrongQuestionIds,
      cardCount,
      cardReviewCount: bucket.cardReviewCount,
    };
  });

  return {
    monday,
    sunday,
    today,
    studiedDays: days.filter((day) => day.studied).length,
    days,
  };
}

const INTERACTIVE_OR_EDITABLE_SELECTOR = [
  'input',
  'textarea',
  'select',
  'button',
  'a',
  'summary',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="listbox"]',
  '[role="option"]',
  '[role="slider"]',
].join(', ');

export function isBlockedSpaceTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.matches(INTERACTIVE_OR_EDITABLE_SELECTOR)) return true;
  return Boolean(target.closest(INTERACTIVE_OR_EDITABLE_SELECTOR));
}

export function shouldTriggerTodaySpaceShortcut(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'defaultPrevented' | 'isComposing' | 'keyCode' | 'repeat' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'target'>,
  activeElement: Element | null = typeof document !== 'undefined' ? document.activeElement : null,
  hasOpenModal: boolean = typeof document !== 'undefined' ? Boolean(document.querySelector('dialog[open], [aria-modal="true"]')) : false,
): boolean {
  if (event.key !== ' ') return false;
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  if (hasOpenModal) return false;
  if (isBlockedSpaceTarget(event.target)) return false;
  if (activeElement && activeElement !== document.body && activeElement !== document.documentElement && isBlockedSpaceTarget(activeElement)) {
    return false;
  }
  return true;
}

interface SeenDoneSnapshot {
  planId: string;
  keys: string[];
}

const EMPTY_SET: ReadonlySet<string> = new Set();
let inMemorySeenDone: SeenDoneSnapshot | null = null;
let currentJustCompleted: ReadonlySet<string> = EMPTY_SET;
let justCompletedTimer: ReturnType<typeof setTimeout> | null = null;
const justCompletedListeners = new Set<() => void>();

function emitJustCompleted() {
  for (const listener of justCompletedListeners) listener();
}

export function resetSeenDoneTickets(): void {
  inMemorySeenDone = null;
  if (justCompletedTimer !== null) {
    clearTimeout(justCompletedTimer);
    justCompletedTimer = null;
  }
  if (currentJustCompleted.size > 0) {
    currentJustCompleted = EMPTY_SET;
    emitJustCompleted();
  }
}

export function subscribeJustCompletedTickets(listener: () => void): () => void {
  justCompletedListeners.add(listener);
  return () => {
    justCompletedListeners.delete(listener);
  };
}

export function getJustCompletedTickets(): ReadonlySet<string> {
  return currentJustCompleted;
}

export function syncCompletedTickets(planId: string, currentDoneKeys: readonly string[], durationMs = 950): () => void {
  const newly = diffNewlyCompletedTickets(planId, currentDoneKeys);
  if (!newly.length) return () => {};
  if (justCompletedTimer !== null) {
    clearTimeout(justCompletedTimer);
    justCompletedTimer = null;
  }
  currentJustCompleted = new Set(newly);
  emitJustCompleted();
  justCompletedTimer = setTimeout(() => {
    justCompletedTimer = null;
    currentJustCompleted = EMPTY_SET;
    emitJustCompleted();
  }, durationMs);
  return () => {
    if (justCompletedTimer !== null) {
      clearTimeout(justCompletedTimer);
      justCompletedTimer = null;
    }
    if (currentJustCompleted.size > 0) {
      currentJustCompleted = EMPTY_SET;
      emitJustCompleted();
    }
  };
}

export function diffNewlyCompletedTickets(
  planId: string,
  currentDoneKeys: readonly string[],
  store?: Pick<Storage, 'getItem' | 'setItem'> | null,
): string[] {
  const uniqueCurrent = [...new Set(currentDoneKeys)];
  if (!store) {
    const previous = inMemorySeenDone;
    inMemorySeenDone = { planId, keys: uniqueCurrent };
    if (!previous || previous.planId !== planId) return [];
    const seen = new Set(previous.keys);
    return uniqueCurrent.filter((key) => !seen.has(key));
  }
  let previous: SeenDoneSnapshot | null = null;
  try {
    const raw = store.getItem(SEEN_DONE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SeenDoneSnapshot>;
      if (typeof parsed.planId === 'string' && Array.isArray(parsed.keys)) {
        previous = {
          planId: parsed.planId,
          keys: parsed.keys.filter((key): key is string => typeof key === 'string'),
        };
      }
    }
  } catch {
    previous = null;
  }

  try {
    store.setItem(SEEN_DONE_STORAGE_KEY, JSON.stringify({ planId, keys: uniqueCurrent }));
  } catch {
    // Ignore storage write failures in private browsing or restricted contexts.
  }

  if (!previous || previous.planId !== planId) return [];
  const seen = new Set(previous.keys);
  return uniqueCurrent.filter((key) => !seen.has(key));
}

export interface AlmanacDateMeta {
  date: string;
  dottedDate: string;
  weekdayZh: string;
  weekdayEn: string;
  dayOfYear: number;
  folioLabel: string;
}

export function formatAlmanacDateMeta(today: string): AlmanacDateMeta {
  const [yearPart, monthPart, dayPart] = today.split('-').map(Number);
  const year = yearPart || 2026;
  const month = monthPart || 1;
  const day = dayPart || 1;
  const utc = Date.UTC(year, month - 1, day);
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.max(1, Math.floor((utc - startOfYear) / 86_400_000) + 1);
  const weekdayIndex = (new Date(utc).getUTCDay() + 6) % 7;
  return {
    date: today,
    dottedDate: `${year}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}`,
    weekdayZh: WEEKDAY_LABELS[weekdayIndex]!,
    weekdayEn: WEEKDAY_EN[weekdayIndex]!,
    dayOfYear,
    folioLabel: `FOLIO ${String(dayOfYear).padStart(3, '0')}`,
  };
}

export interface DailyPlanProgressSummary {
  total: number;
  questionTotal: number;
  cardTotal: number;
  doneCount: number;
  remainingQuestions: number;
  remainingCards: number;
  remainingTotal: number;
  allCompleted: boolean;
}

export function summarizeDailyPlanProgress(
  plan: DailyPlan | null,
  attempts: readonly Attempt[],
  rounds: readonly ReviewSession[],
): DailyPlanProgressSummary {
  if (!plan || !plan.items.length) {
    return {
      total: 0,
      questionTotal: 0,
      cardTotal: 0,
      doneCount: 0,
      remainingQuestions: 0,
      remainingCards: 0,
      remainingTotal: 0,
      allCompleted: false,
    };
  }

  const questionItems = plan.items.filter((item) => item.kind === 'question');
  const cardItems = plan.items.filter((item) => item.kind === 'card');

  const assignedQuestionVersions = new Map(questionItems.map((item) => [item.targetId, item.contentVersion]));
  const completedQuestions = new Set(
    attempts
      .filter((attempt) => beijingDate(attempt.submittedAt) === plan.date
        && assignedQuestionVersions.get(attempt.questionId) === attempt.questionContentVersion)
      .map((attempt) => attempt.questionId),
  );

  const assignedCardVersions = new Map(cardItems.map((item) => [item.targetId, item.contentVersion]));
  const completedCards = new Set(
    rounds
      .filter((round) => round.dailyPlanId === plan.id)
      .flatMap((round) =>
        round.completedCardIds.filter((id) =>
          round.cards.some((card) => card.id === id && card.version === assignedCardVersions.get(id)),
        ),
      ),
  );

  const remainingQuestions = questionItems.filter((item) => !completedQuestions.has(item.targetId)).length;
  const remainingCards = cardItems.filter((item) => !completedCards.has(item.targetId)).length;
  const remainingTotal = remainingQuestions + remainingCards;
  const total = plan.items.length;
  return {
    total,
    questionTotal: questionItems.length,
    cardTotal: cardItems.length,
    doneCount: total - remainingTotal,
    remainingQuestions,
    remainingCards,
    remainingTotal,
    allCompleted: total > 0 && remainingTotal === 0,
  };
}
