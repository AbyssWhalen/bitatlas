import { beijingDate, questionAvailability, type DailyPlanItem, type FlashcardDefinition } from '@408os/domain';
import { Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLearning, useLearningCards } from '../app/LearningContext';
import { useStudy } from '../app/StudyContext';
import { useAction } from '../app/useAction';
import { buildConceptNameMap, formatCardLabel } from './card-label';
import { SUBJECT_MARKS } from './concept-labels';
import {
  getJustCompletedTickets,
  shouldTriggerTodaySpaceShortcut,
  subscribeJustCompletedTickets,
  syncCompletedTickets,
} from './today-interactions';
import { playSkinSound } from './ui-sound';
import { useDailyCardRound } from './useDailyCardRound';

export interface DailyTasksProps {
  variant?: 'classic' | 'broadsheet';
  enableSpaceShortcut?: boolean;
}

interface TicketView {
  key: string;
  item: DailyPlanItem;
  index: number;
  available: boolean;
  done: boolean;
  clickable: boolean;
  state: 'done' | 'blocked' | 'new' | 'due';
  title: string;
  subtitle: string;
  stateText: string;
}

function cardFrontPreview(card: FlashcardDefinition | undefined): string {
  if (!card) return '';
  for (const block of card.front) {
    if (block.type !== 'text') continue;
    const cleaned = block.text.replace(/\$([^$]+)\$/g, '$1').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned;
  }
  return '';
}

export function DailyTasks({ variant = 'classic', enableSpaceShortcut = false }: DailyTasksProps = {}) {
  const { plan, loading, error, contexts = [], practices = [], rounds = [], pack } = useLearning();
  const { questions, attempts, currentProgress, createSession, getSession, moveSession, assets } = useStudy();
  const cards = useLearningCards();
  const { cardById, completedCards, remainingCards, cardItems, startCards, startCard } = useDailyCardRound(cards);
  const navigate = useNavigate();
  const action = useAction();
  const justCompletedKeys = useSyncExternalStore(subscribeJustCompletedTickets, getJustCompletedTickets);

  const questionById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );
  const assignedQuestionVersions = useMemo(
    () => new Map(plan?.items.filter((item) => item.kind === 'question').map((item) => [item.targetId, item.contentVersion])),
    [plan],
  );
  const completedQuestions = useMemo(
    () => new Set(
      attempts
        .filter((attempt) => beijingDate(attempt.submittedAt) === plan?.date
          && assignedQuestionVersions.get(attempt.questionId) === attempt.questionContentVersion)
        .map((attempt) => attempt.questionId),
    ),
    [assignedQuestionVersions, attempts, plan?.date],
  );
  const remainingQuestions = useMemo(
    () => plan?.items.filter((item) => item.kind === 'question' && !completedQuestions.has(item.targetId)) ?? [],
    [completedQuestions, plan],
  );
  const questionIds = useMemo(
    () => remainingQuestions
      .filter((item) => {
        const question = questionById.get(item.targetId);
        return question?.contentVersion === item.contentVersion && questionAvailability(question, assets).practice;
      })
      .map((item) => item.targetId),
    [assets, questionById, remainingQuestions],
  );

  const openDailyPractice = useMemo(
    () => contexts
      .filter((item) => item.dailyPlanId === plan?.id)
      .map((item) => practices.find((practice) => practice.id === item.sessionId && !practice.completedAt))
      .find(Boolean),
    [contexts, plan?.id, practices],
  );

  const startQuestions = async () => {
    const id = openDailyPractice?.id ?? await createSession(questionIds, 'review', false, { dailyPlanId: plan!.id });
    navigate(`/practice/${id}`);
  };

  const conceptNames = useMemo(() => buildConceptNameMap(pack?.concepts), [pack?.concepts]);
  const primaryConceptByQuestion = useMemo(() => {
    const map = new Map<string, string>();
    for (const mapping of pack?.mappings ?? []) {
      const question = questionById.get(mapping.questionId);
      if (question?.contentVersion !== mapping.questionContentVersion) continue;
      const name = conceptNames.get(mapping.primaryConceptId);
      if (name) map.set(mapping.questionId, name);
    }
    return map;
  }, [conceptNames, pack?.mappings, questionById]);

  const cardSnapshotById = useMemo(() => {
    const map = new Map<string, FlashcardDefinition>(cardById);
    for (const round of rounds) {
      for (const card of round.cards) {
        if (!map.has(card.id)) map.set(card.id, card);
      }
    }
    return map;
  }, [cardById, rounds]);

  const tickets: TicketView[] = useMemo(() => (
    (plan?.items ?? []).map((item, index) => {
      const question = item.kind === 'question' ? questionById.get(item.targetId) : undefined;
      const status = question ? questionAvailability(question, assets) : undefined;
      const card = item.kind === 'card' ? cardById.get(item.targetId) : undefined;
      const snapshotCard = item.kind === 'card' ? cardSnapshotById.get(item.targetId) : undefined;
      const available = item.kind === 'question'
        ? Boolean(question?.contentVersion === item.contentVersion && status?.practice)
        : Boolean(card?.version === item.contentVersion);
      const done = (item.kind === 'question' ? completedQuestions : completedCards).has(item.targetId);
      const state: TicketView['state'] = done ? 'done' : !available ? 'blocked' : item.reason === 'unseen' ? 'new' : 'due';
      const title = question
        ? `${question.year} · 第 ${question.number} 题`
        : item.kind === 'question'
          ? '题目（内容不可用）'
          : formatCardLabel(snapshotCard, conceptNames);

      let subtitle = '';
      if (question) {
        const subjectLabel = SUBJECT_MARKS[question.subject]?.label ?? '';
        const conceptLabel = primaryConceptByQuestion.get(question.id);
        subtitle = conceptLabel ? `${subjectLabel} · ${conceptLabel}` : subjectLabel;
      } else if (snapshotCard) {
        const subjectLabel = SUBJECT_MARKS[snapshotCard.subject]?.label ?? '';
        const snippet = cardFrontPreview(snapshotCard);
        subtitle = snippet ? `${subjectLabel} · ${snippet}` : subjectLabel;
      }

      const stateText = done
        ? '已完成'
        : !available
          ? `不可用：${status?.reasons.length ? status.reasons.join('；') : '内容缺失、暂停或版本变化'}`
          : item.reason === 'unseen'
            ? '新内容'
            : '到期复习';

      return {
        key: `${item.kind}:${item.targetId}`,
        item,
        index,
        available,
        done,
        clickable: available || done,
        state,
        title,
        subtitle,
        stateText,
      };
    })
  ), [assets, cardById, cardSnapshotById, completedCards, completedQuestions, conceptNames, plan?.items, primaryConceptByQuestion, questionById]);

  const doneKeys = useMemo(
    () => tickets.filter((ticket) => ticket.done).map((ticket) => ticket.key),
    [tickets],
  );
  const doneSignature = `${plan?.id ?? ''}|${doneKeys.join(',')}`;

  useEffect(() => {
    if (loading || !plan) return undefined;
    return syncCompletedTickets(plan.id, doneKeys);
    // Track completion delta cleanly by plan id + done keys signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, doneSignature]);

  useEffect(() => {
    if (justCompletedKeys.size > 0) {
      playSkinSound('complete');
    }
  }, [justCompletedKeys]);

  const openTicket = async (ticket: TicketView) => {
    if (!ticket.clickable || !plan) return;
    playSkinSound('tap');
    if (ticket.item.kind === 'question') {
      const targetId = ticket.item.targetId;
      if (openDailyPractice && openDailyPractice.questionIds.includes(targetId)) {
        const idx = openDailyPractice.questionIds.indexOf(targetId);
        if (openDailyPractice.currentIndex !== idx && moveSession) {
          await moveSession(openDailyPractice, idx);
        }
        navigate(`/practice/${openDailyPractice.id}`);
        return;
      }
      if (!ticket.done && ticket.available) {
        const ids = questionIds.includes(targetId) ? questionIds : [targetId];
        const id = await createSession(ids, 'review', false, { dailyPlanId: plan.id });
        const idx = ids.indexOf(targetId);
        if (idx > 0 && getSession && moveSession) {
          const created = await getSession(id);
          if (created) await moveSession(created, idx);
        }
        navigate(`/practice/${id}`);
        return;
      }
      navigate(`/questions?question=${encodeURIComponent(targetId)}`);
      return;
    }

    const targetCardId = ticket.item.targetId;
    if (!ticket.done && ticket.available) {
      await startCard(targetCardId);
      return;
    }
    const card = cardSnapshotById.get(targetCardId);
    const conceptId = card?.conceptIds[0];
    navigate(conceptId ? `/review?concept=${encodeURIComponent(conceptId)}` : '/review');
  };

  const firstPendingTicket = useMemo(
    () => tickets.find((ticket) => !ticket.done && ticket.available) ?? null,
    [tickets],
  );

  const spaceHandlerRef = useRef<{ canTrigger: boolean; run: () => void }>({
    canTrigger: false,
    run: () => {},
  });

  useEffect(() => {
    spaceHandlerRef.current = {
      canTrigger: Boolean(enableSpaceShortcut && !loading && !action.busy && firstPendingTicket),
      run: () => {
        if (firstPendingTicket) void action.run(() => openTicket(firstPendingTicket));
      },
    };
  });

  useEffect(() => {
    if (!enableSpaceShortcut) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!spaceHandlerRef.current.canTrigger) return;
      if (!shouldTriggerTodaySpaceShortcut(event)) return;
      event.preventDefault();
      spaceHandlerRef.current.run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableSpaceShortcut]);

  const total = plan?.items.length ?? 0;
  const doneCount = plan ? total - remainingQuestions.length - remainingCards.length : 0;
  const allCompleted = Boolean(plan && total > 0 && remainingQuestions.length === 0 && remainingCards.length === 0);

  const todayLatestByQuestion = new Map<string, boolean | null>();
  if (plan) {
    for (const attempt of attempts) {
      if (beijingDate(attempt.submittedAt) === plan.date) {
        todayLatestByQuestion.set(attempt.questionId, attempt.correct);
      }
    }
  }
  const todayWrongCount = [...todayLatestByQuestion.values()].filter((correct) => correct === false).length;
  const unresolvedWrongCount = [...(currentProgress?.values() ?? [])].filter((entry) => entry.lastCorrect === false).length;
  const wrongToReviewCount = Math.max(todayWrongCount, unresolvedWrongCount);

  return (
    <section
      className={`study-panel daily-plan-section task-board${variant === 'broadsheet' ? ' task-board--broadsheet' : ''}`}
      aria-labelledby="daily-plan-title"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">{plan?.date ?? '北京时间'} · DAILY PLAN</span>
          <h2 id="daily-plan-title">今日任务</h2>
        </div>
        <span className="task-count">{doneCount} / {total}</span>
      </div>
      <div className="task-meter" aria-hidden="true">
        <span style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} />
      </div>
      <p className="task-rule">
        当天清单已固定。到期内容优先，新卡每天最多 {plan?.limits.newCards ?? 3} 张。完成一轮不代表已经掌握。
      </p>
      {loading
        ? <p role="status">正在准备学习内容…</p>
        : !plan && <p>学习包或题包不可用，无法生成今日任务。可前往题库与数据管理查看。</p>}
      {(error || action.error) && <p role="alert">{error || action.error}</p>}
      {allCompleted ? (
        <div className="task-complete-banner">
          <div className="task-complete-copy">
            <strong>
              <Check size={16} aria-hidden="true" />
              <span>今日计划已全部完成</span>
            </strong>
            <p>
              {wrongToReviewCount > 0
                ? `今日尚有 ${wrongToReviewCount} 道错题待巩固；概念“稳定”状态需经跨日间隔（≥ 3 天）复习后才会点亮。`
                : '概念“稳定”状态需经跨日复习间隔（≥ 3 天）验证后才会点亮，今天先把理解落稳即可。'}
            </p>
          </div>
          {wrongToReviewCount > 0 && (
            <Link className="secondary-command" to="/wrong">复盘待处理错题（{wrongToReviewCount}）</Link>
          )}
        </div>
      ) : (
        <div className="command-row task-command-row">
          <button
            type="button"
            className="primary-command"
            disabled={action.busy || !questionIds.length}
            onClick={() => void action.run(startQuestions)}
          >
            开始剩余 {questionIds.length} 题
          </button>
          <button
            type="button"
            className="secondary-command"
            disabled={action.busy || !cardItems.length}
            onClick={() => void action.run(startCards)}
          >
            复习 {cardItems.length} 张卡片
          </button>
          {enableSpaceShortcut && firstPendingTicket && (
            <span className="today-space-hint">
              按 <kbd>Space</kbd> 直达下一项
            </span>
          )}
        </div>
      )}
      <ul className="task-list">
        {tickets.map((ticket) => {
          const isNext = firstPendingTicket?.key === ticket.key;
          const isJustDone = justCompletedKeys.has(ticket.key);
          const actionHint = ticket.done
            ? ticket.item.kind === 'question' ? '查看本题' : '查看卡片'
            : ticket.available
              ? '点击直达'
              : ticket.stateText;
          return (
            <li
              key={ticket.key}
              className={[
                'task-ticket',
                `is-${ticket.state}`,
                isNext ? 'is-next' : '',
                isJustDone ? 'is-just-done' : '',
              ].filter(Boolean).join(' ')}
            >
              <button
                type="button"
                className="task-ticket-btn"
                disabled={!ticket.clickable || action.busy}
                aria-label={`${ticket.title}${ticket.subtitle ? `，${ticket.subtitle}` : ''}，${ticket.stateText}`}
                title={actionHint}
                onClick={() => void action.run(() => openTicket(ticket))}
              >
                <i className="task-index" aria-hidden="true">{String(ticket.index + 1).padStart(2, '0')}</i>
                <span className="task-body">
                  <span className="task-name">{ticket.title}</span>
                  {ticket.subtitle && <span className="task-sub">{ticket.subtitle}</span>}
                </span>
                <span className="task-state">{ticket.stateText}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
