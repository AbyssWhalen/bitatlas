import type { Attempt, CardReviewEvent, FlashcardDefinition, Question } from '@408os/domain';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildWeeklyStudySummary,
  diffNewlyCompletedTickets,
  formatAlmanacDateMeta,
  shouldTriggerTodaySpaceShortcut,
} from './today-interactions';

function makeQuestion(id: string, contentVersion = '2009.0'): Question {
  return {
    id,
    year: 2009,
    number: 1,
    subject: 'data-structures',
    kind: 'single-choice',
    stem: [{ type: 'text', text: '题干' }],
    options: ['A', 'B', 'C', 'D'].map((optionId) => ({
      id: optionId as 'A' | 'B' | 'C' | 'D',
      content: [{ type: 'text', text: optionId }],
    })),
    answer: { type: 'choice', optionId: 'B' },
    explanation: [],
    hints: [],
    knowledgePointIds: [],
    assetIds: [],
    source: {
      question: { publisher: '来源', title: '2009', url: '', fileName: 'q.pdf', sha256: 'a'.repeat(64), pages: [1], locator: '第 1 页' },
      answer: { publisher: '来源', title: '2009', url: '', fileName: 'a.pdf', sha256: 'b'.repeat(64), pages: [1], locator: '第 1 页' },
      crosschecks: [],
      redistribution: 'unknown',
    },
    contentVersion,
    reviewStatus: 'needs-review',
  };
}

function makeCard(id: string, version = '1.0'): FlashcardDefinition {
  return {
    id,
    version,
    subject: 'data-structures',
    conceptIds: ['ds.foundations.queue'],
    front: [{ type: 'text', text: '正面' }],
    back: [{ type: 'text', text: '背面' }],
    sources: [],
    reviewStatus: 'needs-review',
  };
}

function makeAttempt(overrides: Partial<Attempt> & Pick<Attempt, 'id' | 'questionId' | 'submittedAt'>): Attempt {
  return {
    questionContentVersion: '2009.0',
    sessionId: 'sess-1',
    mode: 'review',
    response: { type: 'choice', optionId: 'A' },
    correct: false,
    score: 0,
    startedAt: overrides.submittedAt,
    durationMs: 1_000,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<CardReviewEvent> & Pick<CardReviewEvent, 'id' | 'cardId' | 'reviewedAt'>): CardReviewEvent {
  return {
    sessionId: 'round-1',
    cardVersion: '1.0',
    rating: 1,
    ordinal: 1,
    queueIndex: 0,
    activeDurationMs: 1_000,
    ...overrides,
  };
}

describe('buildWeeklyStudySummary', () => {
  it('groups attempts and card events by Beijing calendar day Monday through Sunday', () => {
    const q1 = makeQuestion('q1');
    const q2 = makeQuestion('q2');
    const c1 = makeCard('c1');
    const c2 = makeCard('c2');

    // Today is Wednesday 2026-11-25 (week is Mon 2026-11-23 .. Sun 2026-11-29).
    const summary = buildWeeklyStudySummary({
      today: '2026-11-25',
      questions: [q1, q2],
      packCards: [c1, c2],
      attempts: [
        // Sunday 2026-11-22 23:59:59+08:00 -> previous week, excluded.
        makeAttempt({ id: 'prev-week', questionId: 'q1', submittedAt: '2026-11-22T15:59:59.000Z', correct: false }),
        // Monday 2026-11-23 00:30:00+08:00 (UTC Sunday 16:30) -> Monday!
        makeAttempt({ id: 'mon-1', questionId: 'q1', submittedAt: '2026-11-22T16:30:00.000Z', correct: false }),
        // Monday retry of q1 that corrected it -> latest on Monday is true, so not in wrongQuestionIds.
        makeAttempt({ id: 'mon-2', questionId: 'q1', submittedAt: '2026-11-23T02:00:00.000Z', correct: true }),
        // Duplicate attempt id -> ignored.
        makeAttempt({ id: 'mon-2', questionId: 'q1', submittedAt: '2026-11-23T02:00:00.000Z', correct: true }),
        // Monday wrong q2 -> remains in wrongQuestionIds.
        makeAttempt({ id: 'mon-3', questionId: 'q2', submittedAt: '2026-11-23T04:00:00.000Z', correct: false }),
        // Version mismatch -> ignored.
        makeAttempt({ id: 'stale-ver', questionId: 'q2', questionContentVersion: 'old', submittedAt: '2026-11-24T04:00:00.000Z', correct: false }),
        // Future date (Thursday 2026-11-26) -> excluded.
        makeAttempt({ id: 'future', questionId: 'q1', submittedAt: '2026-11-26T04:00:00.000Z', correct: true }),
      ],
      events: [
        // Tuesday card review (2 ratings on same card c1 -> 1 card, 2 reviews).
        makeEvent({ id: 'ev-1', cardId: 'c1', reviewedAt: '2026-11-24T01:00:00.000Z', rating: 0 }),
        makeEvent({ id: 'ev-2', cardId: 'c1', reviewedAt: '2026-11-24T01:02:00.000Z', rating: 1 }),
        // Stale card version -> ignored.
        makeEvent({ id: 'ev-stale', cardId: 'c2', cardVersion: '0.1', reviewedAt: '2026-11-25T01:00:00.000Z', rating: 1 }),
      ],
    });

    expect(summary.monday).toBe('2026-11-23');
    expect(summary.sunday).toBe('2026-11-29');
    expect(summary.studiedDays).toBe(2);
    expect(summary.days).toHaveLength(7);

    const [mon, tue, wed, thu] = summary.days;
    expect(mon).toMatchObject({
      date: '2026-11-23',
      weekdayLabel: '周一',
      studied: true,
      isToday: false,
      isFuture: false,
      questionCount: 2,
      attemptCount: 3,
      wrongQuestionIds: ['q2'],
      cardCount: 0,
    });
    expect(tue).toMatchObject({
      date: '2026-11-24',
      weekdayLabel: '周二',
      studied: true,
      questionCount: 0,
      cardCount: 1,
      cardReviewCount: 2,
    });
    expect(wed).toMatchObject({
      date: '2026-11-25',
      weekdayLabel: '周三',
      isToday: true,
      isFuture: false,
      studied: false,
    });
    expect(thu).toMatchObject({
      date: '2026-11-26',
      isFuture: true,
      studied: false,
    });
  });
});

describe('shouldTriggerTodaySpaceShortcut', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  function makeEvent(target: EventTarget | null, overrides: Partial<KeyboardEvent> = {}) {
    return {
      key: ' ',
      code: 'Space',
      defaultPrevented: false,
      isComposing: false,
      keyCode: 32,
      repeat: false,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      shiftKey: false,
      target,
      ...overrides,
    };
  }

  it('triggers on bare Space when focus is on the document body or plain text', () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body), document.body, false)).toBe(true);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(div), document.body, false)).toBe(true);
  });

  it('never intercepts Space inside inputs, textareas, buttons, links, summaries, or contenteditable regions', () => {
    document.body.innerHTML = `
      <input id="inp" />
      <textarea id="ta"></textarea>
      <select id="sel"></select>
      <button id="btn"><span>点我</span></button>
      <a id="lnk" href="/questions"><span>题库</span></a>
      <details><summary id="sum">展开</summary></details>
      <div id="edit" contenteditable="true"><span id="edit-child">编辑</span></div>
      <div id="role-btn" role="button">自定义按钮</div>
    `;

    const blockedIds = ['inp', 'ta', 'sel', 'btn', 'lnk', 'sum', 'edit', 'edit-child', 'role-btn'];
    for (const id of blockedIds) {
      const element = document.getElementById(id)!;
      expect(shouldTriggerTodaySpaceShortcut(makeEvent(element), element, false), `should block #${id}`).toBe(false);
    }

    const nestedSpanInButton = document.querySelector('#btn span')!;
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(nestedSpanInButton), document.body, false)).toBe(false);
    const nestedSpanInLink = document.querySelector('#lnk span')!;
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(nestedSpanInLink), document.body, false)).toBe(false);
  });

  it('ignores non-Space keys, modifier keys, repeat, composing, and open modals', () => {
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { key: 'Enter' }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { key: 't' }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { ctrlKey: true }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { shiftKey: true }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { repeat: true }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body, { isComposing: true }), document.body, false)).toBe(false);
    expect(shouldTriggerTodaySpaceShortcut(makeEvent(document.body), document.body, true)).toBe(false);
  });
});

describe('diffNewlyCompletedTickets', () => {
  function memoryStore() {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => { map.set(key, value); },
    };
  }

  it('returns newly completed ticket keys only once on return within the same plan', () => {
    const store = memoryStore();
    // Initial visit with 1 already completed item -> should not animate.
    expect(diffNewlyCompletedTickets('2026-11-29', ['question:q1'], store)).toEqual([]);
    // Returning from practice with q2 newly completed -> animates only q2.
    expect(diffNewlyCompletedTickets('2026-11-29', ['question:q1', 'question:q2'], store)).toEqual(['question:q2']);
    // Re-mounting / reloading with same completed items -> no replay.
    expect(diffNewlyCompletedTickets('2026-11-29', ['question:q1', 'question:q2'], store)).toEqual([]);
    // Rolling to next Beijing day -> resets baseline without animating.
    expect(diffNewlyCompletedTickets('2026-11-30', ['question:q1'], store)).toEqual([]);
  });
});

describe('formatAlmanacDateMeta', () => {
  it('formats Beijing date into dotted date, weekday, and day-of-year folio', () => {
    expect(formatAlmanacDateMeta('2026-11-29')).toEqual({
      date: '2026-11-29',
      dottedDate: '2026.11.29',
      weekdayZh: '周日',
      weekdayEn: 'SUNDAY',
      dayOfYear: 333,
      folioLabel: 'FOLIO 333',
    });
  });
});
