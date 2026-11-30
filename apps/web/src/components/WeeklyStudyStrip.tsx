import { questionAvailability } from '@408os/domain';
import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLearning } from '../app/LearningContext';
import { useStudy } from '../app/StudyContext';
import { useAction } from '../app/useAction';
import { useBeijingDate } from '../app/useBeijingDate';
import { buildWeeklyStudySummary } from './today-interactions';
import { playSkinSound } from './ui-sound';

export function WeeklyStudyStrip() {
  const { attempts, questions, assets, currentProgress, createSession } = useStudy();
  const { events = [], pack, personal = [] } = useLearning();
  const today = useBeijingDate();
  const action = useAction();
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const titleId = useId();
  const detailId = useId();

  const summary = useMemo(
    () => buildWeeklyStudySummary({
      today,
      attempts,
      questions,
      events,
      packCards: pack?.cards ?? [],
      personalCards: personal,
    }),
    [attempts, events, pack?.cards, personal, questions, today],
  );

  const selectedDay = selectedDate
    ? summary.days.find((day) => day.date === selectedDate) ?? null
    : null;

  const questionById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );

  const unresolvedWrongCount = useMemo(
    () => [...(currentProgress?.values() ?? [])].filter((entry) => entry.lastCorrect === false).length,
    [currentProgress],
  );

  const retryableWrongIds = useMemo(() => {
    if (!selectedDay) return [];
    return selectedDay.wrongQuestionIds.filter((id) => {
      const question = questionById.get(id);
      return Boolean(question && questionAvailability(question, assets).practice);
    });
  }, [assets, questionById, selectedDay]);

  const startWrongRetry = async () => {
    if (!retryableWrongIds.length) return;
    const sessionId = await createSession(retryableWrongIds, 'review');
    navigate(`/practice/${sessionId}`);
  };

  return (
    <section className="weekly-strip" aria-labelledby={titleId}>
      <div className="weekly-strip-head">
        <div className="weekly-strip-title-row">
          <h2 id={titleId}>本周习印</h2>
          <span className="weekly-strip-count">已学 {summary.studiedDays} / 7 天</span>
        </div>
        <span className="weekly-strip-hint">点击日期展开当日习录</span>
      </div>

      <div className="weekly-days" role="group" aria-label="本周七日学习记录">
        {summary.days.map((day) => {
          const isSelected = selectedDay?.date === day.date;
          const statusParts = [
            `${day.weekdayLabel} ${day.shortDate}`,
            ...(day.isToday ? ['今日'] : []),
            day.isFuture
              ? '尚未到来'
              : day.studied
                ? `已学习：做了 ${day.questionCount} 题、复习 ${day.cardCount} 张卡`
                : '暂无记录',
          ];
          return (
            <button
              key={day.date}
              type="button"
              className={[
                'weekly-day',
                day.studied ? 'is-studied' : 'is-idle',
                day.isToday ? 'is-today' : '',
                day.isFuture ? 'is-future' : '',
                isSelected ? 'is-selected' : '',
              ].filter(Boolean).join(' ')}
              aria-pressed={isSelected}
              aria-expanded={isSelected}
              aria-controls={isSelected ? detailId : undefined}
              aria-label={statusParts.join('，')}
              onClick={() => {
                playSkinSound('tap');
                setSelectedDate((current) => (current === day.date ? null : day.date));
              }}
            >
              <span className="weekly-day-name">{day.weekdayLabel}</span>
              <span className="weekly-day-led" aria-hidden="true" />
              <span className="weekly-day-seal" aria-hidden="true">
                {day.studied ? '〔习〕' : day.isToday ? '今' : '○'}
              </span>
              <span className="weekly-day-date" aria-hidden="true">{day.shortDate}</span>
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div id={detailId} className="weekly-detail" aria-live="polite">
          <div className="weekly-detail-head">
            <div className="weekly-detail-heading">
              <strong>{selectedDay.date} · {selectedDay.weekdayLabel}</strong>
              <span className={`weekly-detail-badge ${selectedDay.studied ? 'is-studied' : selectedDay.isFuture ? 'is-future' : 'is-idle'}`}>
                {selectedDay.isFuture ? '未到' : selectedDay.studied ? '有习录' : selectedDay.isToday ? '今日待启' : '休沐'}
              </span>
            </div>
            <button
              type="button"
              className="weekly-detail-close"
              onClick={() => setSelectedDate(null)}
            >
              收起
            </button>
          </div>

          {selectedDay.isFuture ? (
            <p className="weekly-detail-empty">这一天尚未到来，先把眼前的签单落稳。</p>
          ) : selectedDay.studied ? (
            <>
              <dl className="weekly-detail-stats">
                <div>
                  <dt>做了题目</dt>
                  <dd>
                    <strong>{selectedDay.questionCount}</strong> 题
                    {selectedDay.attemptCount > selectedDay.questionCount && (
                      <small>（共 {selectedDay.attemptCount} 次提交）</small>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>复习卡片</dt>
                  <dd>
                    <strong>{selectedDay.cardCount}</strong> 张
                    {selectedDay.cardReviewCount > selectedDay.cardCount && (
                      <small>（共 {selectedDay.cardReviewCount} 次自评）</small>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>当日错题</dt>
                  <dd>
                    <strong className={selectedDay.wrongQuestionIds.length > 0 ? 'is-warn' : ''}>
                      {selectedDay.wrongQuestionIds.length}
                    </strong> 题
                  </dd>
                </div>
              </dl>

              {action.error && <p className="sec-inline-alert" role="alert">{action.error}</p>}

              <div className="weekly-detail-actions">
                {selectedDay.wrongQuestionIds.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className="secondary-command compact-command"
                      disabled={action.busy || !retryableWrongIds.length}
                      onClick={() => void action.run(startWrongRetry)}
                    >
                      重练当日错题（{selectedDay.wrongQuestionIds.length}）
                    </button>
                    <Link className="weekly-detail-link" to="/wrong">前往错题本 →</Link>
                  </>
                ) : unresolvedWrongCount > 0 ? (
                  <Link className="weekly-detail-link" to="/wrong">查看待处理错题（{unresolvedWrongCount}）→</Link>
                ) : (
                  <Link className="weekly-detail-link" to="/stats">查看近 12 周热力图 →</Link>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="weekly-detail-empty">
                {selectedDay.isToday
                  ? '今日尚未记录作答或卡片复习，点击下方签单或按 Space 可直接起步。'
                  : '当日未记录作答与卡片复习。'}
              </p>
              <div className="weekly-detail-actions">
                {unresolvedWrongCount > 0 && (
                  <Link className="weekly-detail-link" to="/wrong">前往错题本（{unresolvedWrongCount}）→</Link>
                )}
                <Link className="weekly-detail-link" to="/questions">去题库选题 →</Link>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
