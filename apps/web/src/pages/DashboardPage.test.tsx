import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { aggregateStats, buildPersistentDailyPlan, overlayManualMastery, projectCurrentQuestionProgress, type Attempt, type ContentPack, type LearningPack, type ReviewSession, type StudySession } from '@408os/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { useStudy } from '../app/StudyContext';
import { resetConceptLighting, syncConceptStates } from '../components/concept-lighting';
import { resetSeenDoneTickets } from '../components/today-interactions';
import { DashboardPage } from './DashboardPage';

const registerMock = vi.hoisted(() => ({
  concepts: [] as ConceptStateRow[],
  subjects: [] as SubjectStateCounts[],
  todayPlan: { items: [] as unknown[], conceptIds: [] as string[] },
  objectiveByConcept: new Map(),
  weeklyStudyDays: 0,
  loading: false,
  error: '',
}));

vi.mock('../app/StudyContext', () => ({ useStudy: vi.fn() }));
vi.mock('../app/useConceptRegister', () => ({
  useConceptRegister: () => registerMock,
}));
const assigned = new Map<string, ReturnType<typeof buildPersistentDailyPlan>>();
let reviewRounds: ReviewSession[] = [];
let studyPractices: StudySession[] = [];
let sessionContexts: Array<{ sessionId: string; dailyPlanId?: string }> = [];
vi.mock('../app/LearningContext', async () => {
  const { useBeijingDate } = await import('../app/useBeijingDate');
  return {
    useLearningCards: () => [],
    useLearning: () => {
      const date = useBeijingDate();
      const current = useStudy();
      if (!assigned.has(date) && current.questions.length) assigned.set(date, buildPersistentDailyPlan(current.questions, current.attempts, [], [], new Date().toISOString()));
      return { plan: assigned.get(date) ?? null, loading: false, error: '', contexts: sessionContexts, practices: studyPractices, rounds: reviewRounds, conflicts: [] };
    },
  };
});

const pack = (year: number) => JSON.parse(readFileSync(path.resolve('apps', 'web', 'public', 'content', `${year}.json`), 'utf8')) as ContentPack;
const question2009 = pack(2009).questions[0]!;
const question2025 = pack(2025).questions[0]!;
const questions = [question2009, question2025];

function study(overrides: Partial<ReturnType<typeof useStudy>> = {}) {
  vi.mocked(useStudy).mockReturnValue({
    attempts: [], packs: [], questions,
    stats: aggregateStats([], new Map()),
    currentProgress: new Map(),
    reviewSummary: { approved: 0, total: 47, rejected: 0, pending: 47, stale: 0 },
    createSession: vi.fn(), getLatestSession: vi.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof useStudy>);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-04T23:59:40+08:00'));
  assigned.clear();
  reviewRounds = [];
  studyPractices = [];
  sessionContexts = [];
  registerMock.concepts = [];
  registerMock.subjects = [];
  registerMock.todayPlan = { items: [], conceptIds: [] };
  registerMock.weeklyStudyDays = 0;
  delete document.documentElement.dataset.skin;
  resetSeenDoneTickets();
  resetConceptLighting();
  study();
});

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.skin;
  resetSeenDoneTickets();
  resetConceptLighting();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderDashboard() {
  return render(<MemoryRouter><DashboardPage /></MemoryRouter>);
}

describe('dashboard content availability', () => {
  it.each(['needs-review', 'verified'] as const)('keeps review status out of the dashboard for an installed %s pack', (reviewStatus) => {
    study({ packs: [{ ...pack(2009).manifest, reviewStatus }] });
    renderDashboard();

    expect(screen.queryByText(/AI.*核对|人工复核|正式模考|Verified 题包/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '查看详情' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /继续学习|继续上次未完练习/ })).not.toBeInTheDocument();
    expect(screen.getByText(/首次学习可先从下方今日任务起步/)).toBeVisible();
    expect(screen.getByRole('button', { name: '开始剩余 2 题' })).toBeEnabled();
  });

  it('shows 继续上次未完练习 only when an unfinished non-daily-plan session exists', () => {
    studyPractices = [{
      id: 'standalone-open',
      mode: 'practice',
      questionIds: [question2009.id],
      questionContentVersions: { [question2009.id]: question2009.contentVersion },
      currentIndex: 0,
      responses: {},
      submittedQuestionIds: [],
      startedAt: '2026-10-04T10:00:00+08:00',
      updatedAt: '2026-10-04T10:05:00+08:00',
    }];
    renderDashboard();
    expect(screen.getByRole('button', { name: '继续上次未完练习' })).toBeEnabled();
  });

  it('does not advertise an absent pack as ready to practice', () => {
    study({ packs: [], questions: [] });
    renderDashboard();

    expect(screen.getByText(/学习包或题包不可用/)).toBeVisible();
    expect(screen.getByRole('link', { name: '实验室' })).toHaveAttribute('href', '/lab');
    expect(screen.getByRole('button', { name: '继续学习' })).toBeDisabled();
    expect(screen.queryByText('AI 核对 47/47')).not.toBeInTheDocument();
  });
});

describe('dashboard calendar and year scope', () => {
  it.each([false, true])('checks a completed card snapshot against its assigned version (old version: %s)', (oldVersion) => {
    const card = (JSON.parse(readFileSync(path.resolve('apps/web/public/content/learning.json'), 'utf8')) as LearningPack).cards[0]!;
    const now = new Date().toISOString();
    const plan = buildPersistentDailyPlan([], [], [card], [], now);
    assigned.set(plan.date, plan);
    reviewRounds = [{
      id: 'version-bound-round', dailyPlanId: plan.id, cards: [{ ...card, version: oldVersion ? card.version : 'new-version' }],
      queue: [card.id], cursor: 1, completedCardIds: [card.id], revision: 1,
      startedAt: now, updatedAt: now, completedAt: now,
    }];
    renderDashboard();
    const tasks = within(screen.getByRole('region', { name: '今日任务' }));
    expect(tasks.getByText(oldVersion ? '已完成' : '不可用：内容缺失、暂停或版本变化')).toBeInTheDocument();
    expect(tasks.queryByText(oldVersion ? '不可用：内容缺失、暂停或版本变化' : '已完成')).not.toBeInTheDocument();
  });

  it.each([false, true])('keeps daily completion bound to the assigned question version (old attempt: %s)', (oldAttempt) => {
    study({ questions: [question2009] });
    const { rerender } = renderDashboard();
    expect(screen.getByRole('button', { name: '开始剩余 1 题' })).toBeEnabled();
    const updated = { ...question2009, contentVersion: '2009.2-draft.1' };
    const attempt: Attempt = {
      id: 'version-bound-attempt', questionId: question2009.id,
      questionContentVersion: oldAttempt ? question2009.contentVersion : updated.contentVersion,
      sessionId: 'version-bound-session', mode: 'practice', response: { type: 'choice', optionId: 'A' },
      correct: true, score: 1, startedAt: '2026-10-04T10:00:00+08:00', submittedAt: '2026-10-04T10:00:01+08:00', durationMs: 1_000,
    };
    study({ questions: [updated], attempts: [attempt] });
    rerender(<MemoryRouter><DashboardPage /></MemoryRouter>);
    const tasks = within(screen.getByRole('region', { name: '今日任务' }));
    expect(tasks.getByText(oldAttempt ? '已完成' : '不可用：内容缺失、暂停或版本变化')).toBeInTheDocument();
    expect(tasks.queryByText(oldAttempt ? '不可用：内容缺失、暂停或版本变化' : '已完成')).not.toBeInTheDocument();
    if (oldAttempt) {
      expect(tasks.getByText('今日计划已全部完成')).toBeVisible();
      expect(tasks.queryByRole('button', { name: /开始剩余/ })).not.toBeInTheDocument();
    } else {
      expect(tasks.getByRole('button', { name: '开始剩余 0 题' })).toBeDisabled();
    }
    expect(assigned.get('2026-10-04')?.items[0]?.contentVersion).toBe(question2009.contentVersion);
  });

  it('reopens the daily plan at Beijing midnight without changing attempts or questions', () => {
    const attempt: Attempt = {
      id: 'today-attempt', questionId: question2009.id, questionContentVersion: question2009.contentVersion,
      sessionId: 'today-session', mode: 'practice', response: { type: 'choice', optionId: 'A' },
      correct: false, score: 0, startedAt: '2026-10-04T10:00:00+08:00', submittedAt: '2026-10-04T10:00:01+08:00', durationMs: 1_000,
    };
    study({ questions: [question2009], attempts: [attempt] });
    renderDashboard();
    expect(screen.getByText('2026-10-04 · DAILY PLAN')).toBeInTheDocument();
    expect(screen.getByText('今日计划已全部完成')).toBeVisible();
    expect(screen.getByRole('link', { name: '复盘待处理错题（1）' })).toHaveAttribute('href', '/wrong');

    act(() => { vi.advanceTimersByTime(90_000); });
    expect(screen.getByText('2026-10-05 · DAILY PLAN')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始剩余 1 题' })).toBeEnabled();
  });

  it.each(['visibilitychange', 'pageshow', 'focus'])('refreshes a suspended page on %s and preserves the queue within the same day', (event) => {
    renderDashboard();
    const before = screen.getByRole('region', { name: '今日任务' }).textContent;
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const target = event === 'visibilitychange' ? document : window;
    act(() => { target.dispatchEvent(new Event(event)); });
    expect(screen.getByRole('region', { name: '今日任务' }).textContent).toBe(before);

    // A sleeping tab may resume after multiple days with no timer delivery.
    vi.setSystemTime(new Date('2026-10-07T09:00:00+08:00'));
    act(() => { target.dispatchEvent(new Event(event)); });
    expect(screen.getByText('2026-10-07 · DAILY PLAN')).toBeInTheDocument();
  });

  it('counts actual practice across all years without treating manual mastery as attempted', () => {
    const currentProgress = overlayManualMastery(projectCurrentQuestionProgress([], questions), [{
      questionId: question2025.id, questionContentVersion: question2025.contentVersion,
      mastery: 'mastered', attemptCount: 0, correctCount: 0, wrongCount: 0, consecutiveCorrect: 0, lastCorrect: null,
    }], new Map(questions.map((question) => [question.id, question.contentVersion])));
    study({ currentProgress });
    const { rerender } = renderDashboard();
    expect(screen.getByRole('region', { name: '学习概况' })).toHaveTextContent('已练题目0 / 2');
    currentProgress.set(question2025.id, { ...currentProgress.get(question2025.id)!, attemptCount: 1 });
    study({ currentProgress: new Map(currentProgress) });
    rerender(<MemoryRouter><DashboardPage /></MemoryRouter>);
    expect(screen.getByRole('region', { name: '学习概况' })).toHaveTextContent('已练题目1 / 2');
    expect(screen.queryByText(/2009 全国统考|2028/)).not.toBeInTheDocument();
  });

  it('removes the midnight timer when leaving the dashboard', () => {
    const { unmount } = renderDashboard();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

function LocationEcho() {
  const location = useLocation();
  return <p data-testid="route-location">{`${location.pathname}${location.search}`}</p>;
}

describe('dashboard block 2 interactions and almanac layout', () => {
  it('opens a specific question ticket directly and repositions the session cursor when clicking a later ticket', async () => {
    const createSession = vi.fn().mockResolvedValue('sess-daily');
    const createdSession: StudySession = {
      id: 'sess-daily',
      mode: 'review',
      questionIds: [question2009.id, question2025.id],
      questionContentVersions: {
        [question2009.id]: question2009.contentVersion,
        [question2025.id]: question2025.contentVersion,
      },
      currentIndex: 0,
      responses: {},
      submittedQuestionIds: [],
      startedAt: '2026-10-04T10:00:00+08:00',
      updatedAt: '2026-10-04T10:00:00+08:00',
    };
    const getSession = vi.fn().mockResolvedValue(createdSession);
    const moveSession = vi.fn().mockResolvedValue({ ...createdSession, currentIndex: 1 });
    study({ createSession, getSession, moveSession });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/practice/:sessionId" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>,
    );

    const tasks = within(screen.getByRole('region', { name: '今日任务' }));
    const secondTicket = tasks.getByRole('button', { name: /2025 · 第 1 题/ });
    await act(async () => {
      fireEvent.click(secondTicket);
    });

    expect(screen.getByTestId('route-location')).toHaveTextContent('/practice/sess-daily');
    expect(createSession).toHaveBeenCalledWith([question2009.id, question2025.id], 'review', false, { dailyPlanId: '2026-10-04' });
    expect(moveSession).toHaveBeenCalledWith(createdSession, 1);
  });

  it('advances to the first pending item on Space unless focus is on an interactive control', async () => {
    vi.useRealTimers();
    const createSession = vi.fn().mockResolvedValue('sess-space');
    study({ createSession });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/practice/:sessionId" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>,
    );

    // Space focused on a button must NOT trigger the global shortcut.
    const startBtn = screen.getByRole('button', { name: '开始剩余 2 题' });
    startBtn.focus();
    fireEvent.keyDown(startBtn, { key: ' ', code: 'Space' });
    expect(createSession).not.toHaveBeenCalled();

    // Bare Space on document body opens the first pending ticket.
    startBtn.blur();
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/practice/sess-space'));
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('plays the newly-completed ticket state once when returning after finishing an item', () => {
    study({ questions: [question2009] });
    const { unmount } = renderDashboard();
    expect(document.querySelectorAll('.task-ticket.is-just-done')).toHaveLength(0);
    unmount();

    const attempt: Attempt = {
      id: 'just-done-attempt',
      questionId: question2009.id,
      questionContentVersion: question2009.contentVersion,
      sessionId: 'sess-1',
      mode: 'review',
      response: { type: 'choice', optionId: 'B' },
      correct: true,
      score: 1,
      startedAt: '2026-10-04T10:00:00+08:00',
      submittedAt: '2026-10-04T10:01:00+08:00',
      durationMs: 1_000,
    };
    study({ questions: [question2009], attempts: [attempt] });
    const returned = renderDashboard();
    expect(document.querySelectorAll('.task-ticket.is-just-done')).toHaveLength(1);

    act(() => { vi.advanceTimersByTime(1_000); });
    expect(document.querySelectorAll('.task-ticket.is-just-done')).toHaveLength(0);
    returned.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('expands and collapses a day log inline inside the 7-day weekly study strip', () => {
    const attempt: Attempt = {
      id: 'weekly-attempt',
      questionId: question2009.id,
      questionContentVersion: question2009.contentVersion,
      sessionId: 'sess-w',
      mode: 'review',
      response: { type: 'choice', optionId: 'A' },
      correct: false,
      score: 0,
      startedAt: '2026-10-04T10:00:00+08:00',
      submittedAt: '2026-10-04T10:01:00+08:00',
      durationMs: 1_000,
    };
    study({ questions: [question2009], attempts: [attempt] });
    renderDashboard();

    const strip = screen.getByRole('region', { name: '本周习印' });
    expect(strip).toHaveTextContent('已学 1 / 7 天');
    const sundayBtn = within(strip).getByRole('button', { name: /周日 10-04/ });
    expect(sundayBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(sundayBtn);
    expect(sundayBtn).toHaveAttribute('aria-expanded', 'true');
    expect(strip).toHaveTextContent('做了题目');
    expect(strip).toHaveTextContent('重练当日错题（1）');
    expect(within(strip).getByRole('link', { name: '前往错题本 →' })).toHaveAttribute('href', '/wrong');

    fireEvent.click(within(strip).getByRole('button', { name: '收起' }));
    expect(sundayBtn).toHaveAttribute('aria-expanded', 'false');
    expect(strip).not.toHaveTextContent('重练当日错题（1）');
  });

  it('renders almanac broadsheet masthead, remaining numeral, and book spines only under the almanac skin', () => {
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 2,
        cardCount: 2,
        dueCards: 1,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
      {
        conceptId: 'os.files.disk',
        name: '磁盘调度与访问时间',
        subject: 'operating-systems',
        state: 'stable',
        questionCount: 9,
        attemptedQuestions: 6,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 1 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    registerMock.todayPlan = { items: [], conceptIds: ['ds.foundations.queue'] };

    // Classic skin renders the classic layout without almanac signature broadsheet.
    const { unmount } = renderDashboard();
    expect(screen.getByRole('heading', { name: '今日学习' })).toBeVisible();
    expect(document.querySelector('.almanac-broadsheet')).not.toBeInTheDocument();
    unmount();

    // Almanac skin renders vertical masthead, giant remaining numeral, and book spines.
    document.documentElement.dataset.skin = 'almanac';
    renderDashboard();
    expect(screen.getByRole('heading', { name: '今日习业' })).toBeVisible();
    expect(document.querySelector('.almanac-broadsheet')).toBeInTheDocument();
    expect(screen.getByLabelText('今日剩余 2 项')).toHaveTextContent('02');
    const shelf = screen.getByRole('complementary', { name: /四科藏书脊/ });
    expect(shelf).toHaveTextContent('队列与循环队列');
    const osBead = within(shelf).getByRole('button', { name: /磁盘调度与访问时间/ });
    fireEvent.click(osBead);
    expect(within(shelf).getByRole('link', { name: '披阅概念详情 →' })).toHaveAttribute(
      'href',
      '/knowledge?subject=operating-systems&node=os.files.disk',
    );
  });

  it('reuses concept lighting on almanac book spine beads when a concept promotes', () => {
    syncConceptStates([
      { conceptId: 'ds.foundations.queue', name: '队列与循环队列', state: 'unstarted' },
    ]);
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 1,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    document.documentElement.dataset.skin = 'almanac';

    renderDashboard();
    const shelf = screen.getByRole('complementary', { name: /四科藏书脊/ });
    const bead = shelf.querySelector<HTMLButtonElement>('[data-concept="ds.foundations.queue"]');
    expect(bead).toHaveClass('almanac-bead', 'is-practicing', 'is-concept-lit', 'is-concept-promoted');
    expect(shelf).toHaveTextContent('升阶');
    expect(shelf).toHaveTextContent('未开始 → 练习中');
  });

  it('renders splitflap departure console, interactive status flap, and flip-dot concept rack under splitflap skin', () => {
    syncConceptStates([
      { conceptId: 'ds.foundations.queue', name: '队列与循环队列', state: 'unstarted' },
    ]);
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 1,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    document.documentElement.dataset.skin = 'splitflap';

    renderDashboard();
    expect(screen.getByRole('heading', { name: '今日时刻台' })).toBeVisible();
    expect(document.querySelector('.splitflap-console')).toBeInTheDocument();
    expect(screen.getByLabelText('今日剩余 2 项')).toHaveTextContent('02');

    const statusFlap = screen.getByRole('button', { name: '切换时刻牌播报信息' });
    expect(statusFlap).toHaveTextContent('FLT 408');
    fireEvent.click(statusFlap);
    expect(statusFlap).toHaveTextContent('PLAN · 00/02 DONE');

    const counterBtn = screen.getByRole('button', { name: '点击试翻剩余时刻牌' });
    fireEvent.click(counterBtn);
    expect(counterBtn).toHaveTextContent('88');
    act(() => { vi.advanceTimersByTime(250); });
    expect(counterBtn).toHaveTextContent('02');

    const rack = screen.getByRole('complementary', { name: /四科翻点阵/ });
    const dot = rack.querySelector<HTMLButtonElement>('[data-concept="ds.foundations.queue"]');
    expect(dot).toHaveClass('almanac-bead', 'is-practicing', 'is-concept-lit', 'is-concept-promoted');
    expect(rack.querySelector('.splitflap-ch-meter')).toBeInTheDocument();
    expect(rack).toHaveTextContent('队列与循环队列');
    expect(rack).toHaveTextContent('升阶');
  });

  it('renders observatory skybar, meteor trigger, and star atlas with concept lighting under observatory skin', () => {
    syncConceptStates([
      { conceptId: 'ds.foundations.queue', name: '队列与循环队列', state: 'unstarted' },
    ]);
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 1,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    document.documentElement.dataset.skin = 'observatory';

    renderDashboard();
    expect(screen.getByRole('heading', { name: '今日星历' })).toBeVisible();
    expect(document.querySelector('.obs-dome')).toBeInTheDocument();
    expect(screen.getByLabelText('今日剩余 2 项')).toHaveTextContent('02');

    const meteorBtn = screen.getByRole('button', { name: '切换星历播报并触发流星' });
    expect(meteorBtn).toHaveTextContent('星图定标 · 0/1 ★');
    fireEvent.click(meteorBtn);
    expect(meteorBtn).toHaveTextContent('排程进度 · 0/2 项');
    expect(document.querySelector('.obs-shooting-star')).toBeInTheDocument();
    expect(document.querySelector('.obs-shooting-star--echo')).toBeInTheDocument();

    const astrolabeBtn = screen.getByRole('button', { name: '旋转黄铜星盘并触发流星' });
    fireEvent.click(astrolabeBtn);
    expect(astrolabeBtn).toHaveStyle({ transform: 'rotate(120deg)' });

    const atlas = screen.getByRole('complementary', { name: /四科星图/ });
    const star = atlas.querySelector<HTMLButtonElement>('[data-concept="ds.foundations.queue"]');
    expect(star).toHaveClass('almanac-bead', 'is-practicing', 'is-concept-lit', 'is-concept-promoted');
    expect(atlas.querySelector('.obs-constellation-rail')).toBeInTheDocument();
    expect(atlas).toHaveTextContent('DRACO');
    expect(atlas).toHaveTextContent('队列与循环队列');
  });

  it('renders oscilloscope CRT hood, rotary band selector, and trigger advance under oscilloscope skin', async () => {
    vi.useRealTimers();
    const createSession = vi.fn().mockResolvedValue('sess-osc-trig');
    study({ createSession });

    syncConceptStates([
      { conceptId: 'ds.foundations.queue', name: '队列与循环队列', state: 'unstarted' },
    ]);
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 1,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
      {
        conceptId: 'os.files.disk',
        name: '磁盘调度与访问时间',
        subject: 'operating-systems',
        state: 'stable',
        questionCount: 9,
        attemptedQuestions: 6,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 1 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    document.documentElement.dataset.skin = 'oscilloscope';

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/practice/:sessionId" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '琥珀示波台' })).toBeVisible();
    expect(document.querySelector('.osc-crt-hood')).toBeInTheDocument();
    expect(screen.getByLabelText('今日剩余 2 项')).toHaveTextContent('02');

    // Wave mode toggles cleanly between pulse and sample views.
    const modeBtn = screen.getByRole('button', { name: /切换示波波形模式/ });
    expect(modeBtn).toHaveTextContent('MODE · 方波 PULSE');
    fireEvent.click(modeBtn);
    expect(modeBtn).toHaveTextContent('MODE · 采样 SAMPLE');

    // Band analyzer defaults to the promoted DS concept and rotates to OS on knob click.
    const analyzer = screen.getByRole('complementary', { name: /四科波段旋钮/ });
    const dsPad = analyzer.querySelector<HTMLButtonElement>('[data-concept="ds.foundations.queue"]');
    expect(dsPad).toHaveClass('almanac-bead', 'is-practicing', 'is-concept-lit', 'is-concept-promoted');
    expect(analyzer).toHaveTextContent('队列与循环队列');

    const knobBtn = within(analyzer).getByRole('button', { name: /旋转波段旋钮切换科目/ });
    fireEvent.click(knobBtn);
    expect(analyzer).toHaveTextContent('磁盘调度与访问时间');
    expect(analyzer.querySelector('.osc-knob-needle')).toHaveStyle({ transform: 'rotate(18deg)' });

    // Trigger key dispatches the existing Space advance flow into the first pending task.
    const trigBtn = screen.getByRole('button', { name: /发射触发脉冲并推进今日下一项/ });
    fireEvent.click(trigBtn);
    await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/practice/sess-osc-trig'));
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('renders lithograph silicon wafer, PC//NN coordinate, and pipeline advance under lithograph skin', async () => {
    vi.useRealTimers();
    const createSession = vi.fn().mockResolvedValue('sess-litho-step');
    study({ createSession });

    syncConceptStates([
      { conceptId: 'ds.foundations.queue', name: '队列与循环队列', state: 'unstarted' },
    ]);
    registerMock.concepts = [
      {
        conceptId: 'ds.foundations.queue',
        name: '队列与循环队列',
        subject: 'data-structures',
        state: 'practicing',
        questionCount: 7,
        attemptedQuestions: 1,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
      {
        conceptId: 'os.files.disk',
        name: '磁盘调度与访问时间',
        subject: 'operating-systems',
        state: 'stable',
        questionCount: 9,
        attemptedQuestions: 6,
        cardCount: 1,
        dueCards: 0,
        labIds: [],
        lastActivityAt: '2026-10-04T10:00:00+08:00',
      },
    ];
    registerMock.subjects = [
      { subject: 'data-structures', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
      { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
      { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 1 },
      { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
    ];
    registerMock.todayPlan = { items: [], conceptIds: ['ds.foundations.queue'] };
    document.documentElement.dataset.skin = 'lithograph';

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/practice/:sessionId" element={<LocationEcho />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '深紫外晶圆' })).toBeVisible();
    expect(document.querySelector('.litho-sheet')).toBeInTheDocument();
    expect(screen.getByLabelText('今日剩余 2 项')).toHaveTextContent('PC//02');

    // Wafer renders clickable dies with concept lighting and updates reticle HUD on click.
    const wafer = screen.getByRole('complementary', { name: /硅晶圆概念版图/ });
    const dsDie = wafer.querySelector<HTMLButtonElement>('[data-concept="ds.foundations.queue"]');
    expect(dsDie).toHaveClass('litho-die', 'is-practicing', 'is-today', 'is-concept-lit', 'is-concept-promoted');
    expect(wafer).toHaveTextContent('队列与循环队列');
    expect(wafer.querySelector('.litho-reticle-overlay')).toBeInTheDocument();

    const osDie = within(wafer).getByRole('button', { name: /磁盘调度与访问时间/ });
    fireEvent.click(osDie);
    expect(within(wafer).getByRole('link', { name: '查看晶粒详情 ↗' })).toHaveAttribute(
      'href',
      '/knowledge?subject=operating-systems&node=os.files.disk',
    );

    // Clicking the active pipeline stage advances into the first pending task via Space flow.
    const activeStage = screen.getByRole('button', { name: /IF 取指阶段/ });
    fireEvent.click(activeStage);
    await waitFor(() => expect(screen.getByTestId('route-location')).toHaveTextContent('/practice/sess-litho-step'));
    expect(createSession).toHaveBeenCalledTimes(1);
  });
});
