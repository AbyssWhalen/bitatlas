import { SUBJECTS, type Subject } from '@408os/domain';
import { Volume2, VolumeX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { describeConcept, STATE_LABELS, STATE_ORDER, SUBJECT_MARKS } from './concept-labels';
import { useConceptLighting } from './concept-lighting';
import { ConceptLightButton, ConceptLightDot, ConceptPromotionBadge } from './ConceptLightMark';
import { applySoundEnabled, playSkinSound, useSoundEnabled } from './ui-sound';

const CONSTELLATIONS: Record<Subject, { latin: string; zh: string }> = {
  'data-structures': { latin: 'DRACO', zh: '树图座' },
  'computer-organization': { latin: 'MACHINA', zh: '算核座' },
  'operating-systems': { latin: 'KERNEL', zh: '调度座' },
  'computer-networks': { latin: 'ETHER', zh: '星网座' },
};

interface ObservatorySkyBarProps {
  dateLabel: string;
  weekdayZh: string;
  weekdayEn: string;
  doneCount: number;
  totalCount: number;
  allCompleted: boolean;
  stableConcepts: number;
  totalConcepts: number;
  weeklyStudyDays: number;
}

export function ObservatorySkyBar({
  dateLabel,
  weekdayZh,
  weekdayEn,
  doneCount,
  totalCount,
  allCompleted,
  stableConcepts,
  totalConcepts,
  weeklyStudyDays,
}: ObservatorySkyBarProps) {
  const [skyFrame, setSkyFrame] = useState(0);
  const [meteorSeq, setMeteorSeq] = useState(0);
  const soundEnabled = useSoundEnabled();

  const readings = useMemo(() => {
    const primary = allCompleted
      ? '今日星图已全定标 ★'
      : totalConcepts > 0
        ? `星图定标 · ${stableConcepts}/${totalConcepts} ★`
        : `今日观测 · ${doneCount}/${totalCount} 项`;
    const list = [
      primary,
      `排程进度 · ${doneCount}/${totalCount} 项`,
      `本周星轨 · ${weeklyStudyDays}/7 天`,
      '点击许愿一道金色流星 ✦',
    ];
    return list;
  }, [allCompleted, doneCount, stableConcepts, totalConcepts, totalCount, weeklyStudyDays]);

  const activeReading = readings[skyFrame % readings.length] ?? readings[0]!;
  const showMeteor = meteorSeq > 0 || allCompleted;

  const triggerMeteor = (advanceFrame: boolean) => {
    if (advanceFrame) {
      setSkyFrame((idx) => (idx + 1) % readings.length);
    }
    setMeteorSeq((seq) => seq + 1);
    playSkinSound('ignite', 'observatory');
  };

  return (
    <div className="obs-skybar">
      <div className="obs-sky-fx" aria-hidden="true">
        {showMeteor && (
          <>
            <span
              key={meteorSeq > 0 ? `meteor-${meteorSeq}` : 'meteor-complete'}
              className="obs-shooting-star"
            />
            {meteorSeq > 0 && (
              <span
                key={`meteor-echo-${meteorSeq}`}
                className="obs-shooting-star obs-shooting-star--echo"
              />
            )}
          </>
        )}
      </div>
      <div className="obs-skybar-row">
        <div className="obs-skybar-id">
          <button
            type="button"
            className="obs-astrolabe-emblem"
            style={{ transform: `rotate(${meteorSeq * 60}deg)` }}
            aria-label="旋转黄铜星盘并触发流星"
            title="点击旋转黄铜星盘并划过流星"
            onClick={() => triggerMeteor(false)}
          >
            ✦
          </button>
          <h1 className="obs-skybar-title">今日星历</h1>
          <span className="obs-skybar-coords">
            RA 408h · {dateLabel} · {weekdayZh} · {weekdayEn}
          </span>
        </div>
        <div className="obs-skybar-controls">
          <button
            type="button"
            className="obs-meteor-btn"
            aria-label="切换星历播报并触发流星"
            title="点击切换星历播报并划过金色流星"
            onClick={() => triggerMeteor(true)}
          >
            <span key={`${skyFrame}:${activeReading}`} className="obs-meteor-label">
              {activeReading}
            </span>
          </button>
          <button
            type="button"
            className={`obs-sound-btn${soundEnabled ? ' is-on' : ''}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭星盘微音' : '开启星盘微音'}
            title={soundEnabled ? '关闭星盘微音' : '开启星盘微音'}
            onClick={() => {
              const next = !soundEnabled;
              applySoundEnabled(next);
              if (next) playSkinSound('ignite', 'observatory');
            }}
          >
            {soundEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
            <span>{soundEnabled ? '微音 开' : '微音 关'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ObservatoryStarAtlasProps {
  concepts: readonly ConceptStateRow[];
  subjects: readonly SubjectStateCounts[];
  todayConceptIds: readonly string[];
}

export function ObservatoryStarAtlas({ concepts, subjects, todayConceptIds }: ObservatoryStarAtlasProps) {
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const todaySet = useMemo(() => new Set(todayConceptIds), [todayConceptIds]);
  const conceptById = useMemo(
    () => new Map(concepts.map((row) => [row.conceptId, row])),
    [concepts],
  );
  const conceptsBySubject = useMemo(() => {
    const map = new Map<Subject, ConceptStateRow[]>(SUBJECTS.map((subject) => [subject, []]));
    for (const row of concepts) {
      map.get(row.subject)?.push(row);
    }
    return map;
  }, [concepts]);

  const countsBySubject = useMemo(
    () => new Map(subjects.map((entry) => [entry.subject, entry])),
    [subjects],
  );
  const lighting = useConceptLighting(concepts, 'spines');

  if (!concepts.length) return null;

  const promotedFallback = concepts.find((row) => lighting.recent.has(row.conceptId));
  const fallbackRow = promotedFallback
    ?? concepts.find((row) => todaySet.has(row.conceptId))
    ?? concepts.find((row) => row.state === 'practicing')
    ?? concepts.find((row) => row.state === 'consolidating')
    ?? concepts[0];

  const activeRow = (hoveredId ? conceptById.get(hoveredId) : undefined)
    ?? (pinnedId ? conceptById.get(pinnedId) : undefined)
    ?? fallbackRow;
  const activePromotion = activeRow ? lighting.recent.get(activeRow.conceptId) ?? null : null;
  const activePulsing = activeRow ? lighting.pulsing.has(activeRow.conceptId) : false;

  return (
    <aside className="obs-atlas" aria-labelledby="obs-atlas-title">
      <div className="obs-atlas-head">
        <h2 id="obs-atlas-title">
          四科星图 <span>（{concepts.length} 星位）</span>
        </h2>
        <Link to="/knowledge">打开星图寄存器 →</Link>
      </div>

      <div className="obs-constellations">
        {SUBJECTS.map((subject) => {
          const rows = conceptsBySubject.get(subject) ?? [];
          if (!rows.length) return null;
          const counts = countsBySubject.get(subject);
          const stableCount = counts?.stable ?? 0;
          const mark = SUBJECT_MARKS[subject];
          const sky = CONSTELLATIONS[subject];
          return (
            <article key={subject} className="obs-constellation">
              <div className="obs-constellation-head">
                <span className="obs-constellation-code">{sky.latin}</span>
                <Link
                  className="obs-constellation-title"
                  to={`/knowledge?subject=${subject}`}
                  aria-label={`${mark.label}（${sky.zh}），共 ${rows.length} 个概念，稳定 ${stableCount} 个`}
                >
                  {mark.label}
                  <small> · {sky.zh}</small>
                </Link>
                <span className="obs-constellation-meta" aria-hidden="true">
                  {stableCount}/{rows.length} ★
                </span>
              </div>
              <div className="obs-constellation-rail" aria-hidden="true">
                {STATE_ORDER.map((state) => {
                  const count = counts?.[state] ?? 0;
                  return count > 0 ? <span key={state} className={`is-${state}`} style={{ flexGrow: count }} /> : null;
                })}
              </div>
              <div className="obs-star-field" role="group" aria-label={`${mark.label}概念状态`}>
                {rows.map((row) => {
                  const isToday = todaySet.has(row.conceptId);
                  const isPinned = pinnedId === row.conceptId;
                  const isActive = activeRow?.conceptId === row.conceptId;
                  return (
                    <ConceptLightButton
                      key={row.conceptId}
                      variant="spine"
                      conceptId={row.conceptId}
                      state={row.state}
                      isToday={isToday}
                      isActive={isActive}
                      pulsing={lighting.pulsing.has(row.conceptId)}
                      promoted={lighting.recent.has(row.conceptId)}
                      aria-label={describeConcept(row, isToday)}
                      aria-pressed={isPinned}
                      title={row.name}
                      onMouseEnter={() => setHoveredId(row.conceptId)}
                      onMouseLeave={() => setHoveredId((current) => (current === row.conceptId ? null : current))}
                      onFocus={() => setHoveredId(row.conceptId)}
                      onBlur={() => setHoveredId((current) => (current === row.conceptId ? null : current))}
                      onClick={() => {
                        playSkinSound('tap', 'observatory');
                        setPinnedId((current) => (current === row.conceptId ? null : row.conceptId));
                      }}
                    />
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>

      {activeRow && (
        <div className="obs-ephemeris">
          <div className="obs-ephemeris-copy">
            <span className="obs-ephemeris-sky">
              {CONSTELLATIONS[activeRow.subject].latin} · {SUBJECT_MARKS[activeRow.subject].label}
            </span>
            <strong>「{activeRow.name}」</strong>
            <span className={`obs-ephemeris-state is-${activeRow.state}`}>
              {STATE_LABELS[activeRow.state]}
            </span>
            {activePromotion && (
              <ConceptPromotionBadge promotion={activePromotion} pulsing={activePulsing} compact />
            )}
            <span className="obs-ephemeris-nums">
              已练 {activeRow.attemptedQuestions}/{activeRow.questionCount} 题
              {activeRow.cardCount > 0 ? ` · 卡片 ${activeRow.cardCount}` : ''}
              {todaySet.has(activeRow.conceptId) ? ' · 今日观测' : ''}
            </span>
          </div>
          <Link
            className="obs-ephemeris-link"
            to={`/knowledge?subject=${activeRow.subject}&node=${encodeURIComponent(activeRow.conceptId)}`}
          >
            披览星位详情 →
          </Link>
        </div>
      )}

      <ul className="obs-star-legend" aria-label="星等状态图例">
        {[...STATE_ORDER].reverse().map((state) => (
          <li key={state}>
            <ConceptLightDot variant="spine" state={state} />
            <span>{STATE_LABELS[state]}</span>
          </li>
        ))}
        <li>
          <ConceptLightDot variant="spine" state="unstarted" isToday />
          <span>今日观测</span>
        </li>
      </ul>
    </aside>
  );
}
