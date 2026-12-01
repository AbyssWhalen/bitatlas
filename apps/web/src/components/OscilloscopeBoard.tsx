import { SUBJECTS, type Subject } from '@408os/domain';
import { Volume2, VolumeX, Zap } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { describeConcept, STATE_LABELS, STATE_ORDER, SUBJECT_MARKS } from './concept-labels';
import { useConceptLighting } from './concept-lighting';
import { ConceptLightButton, ConceptLightDot, ConceptPromotionBadge } from './ConceptLightMark';
import { applySoundEnabled, playSkinSound, useSoundEnabled } from './ui-sound';

interface BandSpec {
  code: string;
  short: string;
  freq: string;
  angle: number;
}

const BAND_SPECS: Record<Subject, BandSpec> = {
  'data-structures': { code: 'B1', short: 'DS', freq: '10kHz', angle: -54 },
  'computer-organization': { code: 'B2', short: 'CO', freq: '25kHz', angle: -18 },
  'operating-systems': { code: 'B3', short: 'OS', freq: '50kHz', angle: 18 },
  'computer-networks': { code: 'B4', short: 'CN', freq: '100kHz', angle: 54 },
};

type TraceMode = 'pulse' | 'sample';

export interface OscilloscopeHudProps {
  dateLabel: string;
  weekdayZh: string;
  weekdayEn: string;
  giantNumber: string;
  doneCount: number;
  totalCount: number;
  remainingTotal: number;
  questionTotal: number;
  cardTotal: number;
  todayConceptCount: number;
  allCompleted: boolean;
  loading: boolean;
  hasConcepts: boolean;
  weeklyStudyDays: number;
  newbieGuide?: ReactNode;
  continuationControl?: ReactNode;
}

function buildSquareWavePath(doneCount: number, totalCount: number): {
  highPath: string;
  highFillPath: string;
  lowPath: string;
  frontierX: number;
  frontierY: number;
  slotCenters: Array<{ x: number; done: boolean; isNext: boolean }>;
} {
  const startX = 28;
  const endX = 1172;
  const span = endX - startX;
  const highY = 20;
  const dipY = 27;
  const lowY = 66;

  if (totalCount <= 0) {
    return {
      highPath: '',
      highFillPath: '',
      lowPath: `M ${startX} ${lowY} L ${endX} ${lowY}`,
      frontierX: startX,
      frontierY: lowY,
      slotCenters: [],
    };
  }

  const clampedDone = Math.max(0, Math.min(doneCount, totalCount));
  const step = span / totalCount;
  const notchWidth = totalCount <= 18 ? Math.min(6, step * 0.14) : 0;

  const slotCenters = Array.from({ length: totalCount }, (_, index) => ({
    x: startX + (index + 0.5) * step,
    done: index < clampedDone,
    isNext: index === clampedDone,
  }));

  const frontierX = startX + clampedDone * step;

  let highPath = '';
  let highFillPath = '';
  if (clampedDone > 0) {
    const parts: string[] = [`M ${startX} ${highY}`];
    for (let i = 0; i < clampedDone; i += 1) {
      const slotEnd = startX + (i + 1) * step;
      if (notchWidth > 0 && i < clampedDone - 1) {
        parts.push(
          `L ${(slotEnd - notchWidth).toFixed(1)} ${highY}`,
          `L ${(slotEnd - notchWidth).toFixed(1)} ${dipY}`,
          `L ${slotEnd.toFixed(1)} ${dipY}`,
          `L ${slotEnd.toFixed(1)} ${highY}`,
        );
      } else {
        parts.push(`L ${slotEnd.toFixed(1)} ${highY}`);
      }
    }
    highPath = parts.join(' ');
    highFillPath = `${highPath} L ${frontierX.toFixed(1)} ${lowY} L ${startX} ${lowY} Z`;
  }

  let lowPath = '';
  if (clampedDone < totalCount) {
    const parts: string[] = clampedDone > 0
      ? [`M ${frontierX.toFixed(1)} ${highY}`, `L ${frontierX.toFixed(1)} ${lowY}`]
      : [`M ${startX} ${lowY}`];
    for (let i = clampedDone; i < totalCount; i += 1) {
      const slotEnd = startX + (i + 1) * step;
      parts.push(`L ${slotEnd.toFixed(1)} ${lowY}`);
    }
    lowPath = parts.join(' ');
  }

  return {
    highPath,
    highFillPath,
    lowPath,
    frontierX,
    frontierY: clampedDone > 0 && clampedDone === totalCount ? highY : clampedDone > 0 ? highY : lowY,
    slotCenters,
  };
}

export function OscilloscopeHud({
  dateLabel,
  weekdayZh,
  weekdayEn,
  giantNumber,
  doneCount,
  totalCount,
  remainingTotal,
  questionTotal,
  cardTotal,
  todayConceptCount,
  allCompleted,
  loading,
  hasConcepts,
  weeklyStudyDays,
  newbieGuide,
  continuationControl,
}: OscilloscopeHudProps) {
  const [traceMode, setTraceMode] = useState<TraceMode>('pulse');
  const [trigSeq, setTrigSeq] = useState(0);
  const soundEnabled = useSoundEnabled();

  const dutyPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const wave = useMemo(() => buildSquareWavePath(doneCount, totalCount), [doneCount, totalCount]);
  const canTriggerNext = !loading && totalCount > 0 && !allCompleted;

  const fireSpaceAdvance = () => {
    if (!canTriggerNext) return;
    setTrigSeq((seq) => seq + 1);
    playSkinSound('ignite', 'oscilloscope');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  };

  const toggleTraceMode = () => {
    setTraceMode((current) => (current === 'pulse' ? 'sample' : 'pulse'));
    playSkinSound('tap', 'oscilloscope');
  };

  return (
    <section className={`osc-crt-hood${allCompleted ? ' is-locked' : ''}`} aria-labelledby="osc-hud-title">
      <div className="osc-hood-top">
        <div className="osc-hood-id">
          <span className="osc-model-plate">TEK-408</span>
          <h1 id="osc-hud-title" className="osc-hood-title">琥珀示波台</h1>
          <span className="osc-hood-date">
            {dateLabel} · {weekdayZh} · {weekdayEn} · {weeklyStudyDays}/7D
          </span>
        </div>

        <div className="osc-hood-controls">
          <button
            type="button"
            className="osc-crt-switch"
            aria-label={`切换示波波形模式，当前：${traceMode === 'pulse' ? '方波电平' : '采样脉冲'}`}
            title="点击切换方波电平 / 采样脉冲视图"
            onClick={toggleTraceMode}
          >
            <span>{traceMode === 'pulse' ? 'MODE · 方波 PULSE' : 'MODE · 采样 SAMPLE'}</span>
          </button>
          <button
            type="button"
            className={`osc-crt-switch osc-sound-btn${soundEnabled ? ' is-on' : ''}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭示波合成音' : '开启示波合成音'}
            title={soundEnabled ? '关闭示波合成音' : '开启示波合成音'}
            onClick={() => {
              const next = !soundEnabled;
              applySoundEnabled(next);
              if (next) playSkinSound('ignite', 'oscilloscope');
            }}
          >
            {soundEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
            <span>{soundEnabled ? '合成音 开' : '合成音 关'}</span>
          </button>
        </div>
      </div>

      <div className="osc-hud-main">
        <div
          className={`osc-nixie${allCompleted ? ' is-complete' : ''}${!totalCount ? ' is-empty' : ''}`}
          aria-label={totalCount > 0 ? `今日剩余 ${remainingTotal} 项` : '今日暂无待办'}
        >
          <div className="osc-nixie-tube">
            <span className="osc-nixie-ghost" aria-hidden="true">88</span>
            <span className="osc-nixie-value">{giantNumber}</span>
          </div>
          <div className="osc-nixie-meta" aria-hidden="true">
            <span className="osc-nixie-tag">{allCompleted ? 'ALL LOCKED' : 'REMAINING'}</span>
            <span className="osc-nixie-ratio">
              {String(doneCount).padStart(2, '0')}:{String(totalCount).padStart(2, '0')}
            </span>
          </div>
        </div>

        <div className="osc-hud-copy">
          {totalCount > 0 ? (
            <p className="today-statement">
              今天 <b>{totalCount}</b> 项
              {todayConceptCount > 0 && (
                <> · 涉及 <b>{todayConceptCount}</b> 个概念</>
              )}
            </p>
          ) : (
            <p className="today-statement">
              {loading ? '正在准备今天的计划' : '今天没有排定的任务'}
            </p>
          )}
          {totalCount > 0 ? (
            <p className="today-breakdown">
              <span>题目 {questionTotal}</span>
              <span>记忆卡 {cardTotal}</span>
              <span>已完成 {doneCount} / {totalCount}</span>
              {hasConcepts && <span>本周已学 {weeklyStudyDays} 天</span>}
            </p>
          ) : !loading && (
            <p className="today-breakdown">
              <Link to="/questions">去题库选题</Link>
              <Link to="/lab">做一个实验</Link>
            </p>
          )}
          {newbieGuide}
        </div>

        <div className="osc-hud-actions">
          <button
            type="button"
            className={`osc-trig-btn${allCompleted ? ' is-locked' : ''}`}
            disabled={!canTriggerNext}
            aria-label={
              allCompleted
                ? '今日任务已全部完成'
                : totalCount > 0
                  ? '发射触发脉冲并推进今日下一项（快捷键 Space）'
                  : '今日暂无待办任务'
            }
            title={canTriggerNext ? '点击或按 Space 直达下一项待办' : undefined}
            onClick={fireSpaceAdvance}
          >
            <Zap size={15} aria-hidden="true" />
            <span>
              {allCompleted
                ? 'LOCKED · 今日已毕'
                : totalCount > 0
                  ? 'TRIG 推进下一项 (Space)'
                  : 'STANDBY · 无待办'}
            </span>
          </button>
          {continuationControl && (
            <div className="osc-hud-continuation">{continuationControl}</div>
          )}
        </div>
      </div>

      <div className="osc-trace-frame" data-trig={trigSeq}>
        <svg
          className="osc-trace-svg"
          viewBox="0 0 1200 88"
          role="img"
          aria-label={
            totalCount > 0
              ? `今日进度示波波形：已完成 ${doneCount} / ${totalCount} 项（${dutyPct}%）`
              : '示波器待机基线：今日暂无排定任务'
          }
        >
          {/* Major vertical graticule divisions */}
          {[28, 314, 600, 886, 1172].map((x) => (
            <line
              key={x}
              x1={x}
              y1="6"
              x2={x}
              y2="82"
              stroke="rgba(255, 184, 46, 0.16)"
              strokeWidth="1"
            />
          ))}
          {/* Mid trigger level reference line */}
          <line
            x1="28"
            y1="43"
            x2="1172"
            y2="43"
            stroke="rgba(255, 184, 46, 0.24)"
            strokeWidth="1"
            strokeDasharray="5 5"
          />

          {totalCount === 0 ? (
            <>
              <line x1="28" y1="64" x2="1172" y2="64" stroke="rgba(255, 184, 46, 0.45)" strokeWidth="2" />
              <circle cx="600" cy="64" r="4" fill="#FFB82E" />
              <text
                x="600"
                y="34"
                textAnchor="middle"
                fill="rgba(255, 243, 214, 0.62)"
                fontFamily="Cascadia Mono, JetBrains Mono, Consolas, monospace"
                fontSize="12"
              >
                STANDBY · 0 Hz · NO SCHEDULED PULSE
              </text>
            </>
          ) : traceMode === 'pulse' ? (
            <>
              {wave.highFillPath && (
                <path d={wave.highFillPath} fill="rgba(61, 240, 148, 0.11)" />
              )}
              {wave.lowPath && (
                <path
                  d={wave.lowPath}
                  fill="none"
                  stroke="rgba(255, 184, 46, 0.72)"
                  strokeWidth="2.5"
                  strokeLinejoin="miter"
                />
              )}
              {wave.highPath && (
                <path
                  d={wave.highPath}
                  fill="none"
                  stroke="#3DF094"
                  strokeWidth="3.2"
                  strokeLinejoin="miter"
                />
              )}
              {/* Subtle item slot markers along baseline */}
              {wave.slotCenters.map((slot, index) => (
                <line
                  key={index}
                  x1={slot.x}
                  y1={slot.done ? 14 : slot.isNext ? 54 : 60}
                  x2={slot.x}
                  y2={slot.done ? 20 : 72}
                  stroke={slot.done ? 'rgba(61, 240, 148, 0.65)' : slot.isNext ? '#FFB82E' : 'rgba(255, 184, 46, 0.45)'}
                  strokeWidth={slot.isNext ? 2.4 : 1.3}
                />
              ))}
              {/* Frontier trigger cursor */}
              <line
                x1={wave.frontierX}
                y1="8"
                x2={wave.frontierX}
                y2="80"
                stroke={allCompleted ? 'rgba(61, 240, 148, 0.5)' : 'rgba(255, 184, 46, 0.62)'}
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <circle
                cx={wave.frontierX}
                cy={wave.frontierY}
                r="9.5"
                fill="none"
                stroke={allCompleted ? 'rgba(61, 240, 148, 0.4)' : 'rgba(255, 184, 46, 0.42)'}
                strokeWidth="1.5"
              />
              <circle
                cx={wave.frontierX}
                cy={wave.frontierY}
                r="5.5"
                fill={allCompleted ? '#3DF094' : '#FFB82E'}
                stroke="#0B0A07"
                strokeWidth="1.5"
              />
            </>
          ) : (
            <>
              {/* Baseline rail */}
              <line x1="28" y1="68" x2="1172" y2="68" stroke="rgba(255, 184, 46, 0.3)" strokeWidth="1.5" />
              {wave.slotCenters.map((slot, index) => {
                const topY = slot.done ? 20 : slot.isNext ? 30 : 56;
                const strokeColor = slot.done ? '#3DF094' : slot.isNext ? '#FFB82E' : 'rgba(255, 184, 46, 0.45)';
                return (
                  <g key={index}>
                    <line
                      x1={slot.x}
                      y1="68"
                      x2={slot.x}
                      y2={topY}
                      stroke={strokeColor}
                      strokeWidth={slot.done ? 3 : slot.isNext ? 2.5 : 1.6}
                    />
                    <circle
                      cx={slot.x}
                      cy={topY}
                      r={slot.isNext ? 6 : 4.5}
                      fill={slot.done ? '#3DF094' : slot.isNext ? '#FFB82E' : '#11100C'}
                      stroke={strokeColor}
                      strokeWidth="1.8"
                    />
                  </g>
                );
              })}
            </>
          )}
        </svg>

        <div className="osc-trace-footer" aria-hidden="true">
          <span>TRIG LVL · {allCompleted ? 'PLL LOCK 100%' : `DUTY ${dutyPct}%`}</span>
          <span>
            HIGH {doneCount} / TOTAL {totalCount} · {traceMode === 'pulse' ? 'SQUARE WAVE' : 'DISCRETE SAMPLE'}
          </span>
        </div>
      </div>
    </section>
  );
}

export interface OscilloscopeBandAnalyzerProps {
  concepts: readonly ConceptStateRow[];
  subjects: readonly SubjectStateCounts[];
  todayConceptIds: readonly string[];
}

export function OscilloscopeBandAnalyzer({
  concepts,
  subjects,
  todayConceptIds,
}: OscilloscopeBandAnalyzerProps) {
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

  const availableSubjects = useMemo(
    () => SUBJECTS.filter((subject) => (conceptsBySubject.get(subject)?.length ?? 0) > 0),
    [conceptsBySubject],
  );

  const lighting = useConceptLighting(concepts, 'spines');

  const defaultSubject: Subject = useMemo(() => {
    const promoted = concepts.find((row) => lighting.recent.has(row.conceptId));
    if (promoted) return promoted.subject;
    const todayHit = concepts.find((row) => todaySet.has(row.conceptId));
    if (todayHit) return todayHit.subject;
    return availableSubjects[0] ?? 'data-structures';
  }, [availableSubjects, concepts, lighting.recent, todaySet]);

  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!concepts.length || !availableSubjects.length) return null;

  const activeSubject = selectedSubject && availableSubjects.includes(selectedSubject)
    ? selectedSubject
    : defaultSubject;
  const activeBand = BAND_SPECS[activeSubject];
  const activeMark = SUBJECT_MARKS[activeSubject];
  const activeRows = conceptsBySubject.get(activeSubject) ?? [];
  const activeCounts = countsBySubject.get(activeSubject);

  const activeBandIdx = availableSubjects.indexOf(activeSubject);
  const nextSubject = availableSubjects[(activeBandIdx + 1) % availableSubjects.length] ?? activeSubject;
  const prevSubject = availableSubjects[(activeBandIdx - 1 + availableSubjects.length) % availableSubjects.length] ?? activeSubject;

  const tuneSubject = (subject: Subject) => {
    setSelectedSubject(subject);
    setPinnedId(null);
    setHoveredId(null);
    playSkinSound('flip', 'oscilloscope');
  };

  const handleKnobKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      tuneSubject(nextSubject);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      tuneSubject(prevSubject);
    }
  };

  const promotedInBand = activeRows.find((row) => lighting.recent.has(row.conceptId));
  const fallbackRow = promotedInBand
    ?? activeRows.find((row) => todaySet.has(row.conceptId))
    ?? activeRows.find((row) => row.state === 'practicing')
    ?? activeRows.find((row) => row.state === 'consolidating')
    ?? activeRows[0];

  const hoveredInBand = hoveredId ? conceptById.get(hoveredId) : undefined;
  const pinnedInBand = pinnedId ? conceptById.get(pinnedId) : undefined;
  const activeRow = (hoveredInBand?.subject === activeSubject ? hoveredInBand : undefined)
    ?? (pinnedInBand?.subject === activeSubject ? pinnedInBand : undefined)
    ?? fallbackRow;
  const activePromotion = activeRow ? lighting.recent.get(activeRow.conceptId) ?? null : null;
  const activePulsing = activeRow ? lighting.pulsing.has(activeRow.conceptId) : false;

  return (
    <aside className="osc-analyzer-deck" aria-labelledby="osc-analyzer-title">
      <div className="osc-rotary-bay">
        <div className="osc-bay-head">
          <span className="osc-bay-kicker">BAND SELECTOR</span>
          <h2 id="osc-analyzer-title">四科波段旋钮</h2>
        </div>

        <div className="osc-dial-housing">
          <div className="osc-dial-ticks" aria-hidden="true">
            {SUBJECTS.map((subject) => {
              const spec = BAND_SPECS[subject];
              const isCurrent = subject === activeSubject;
              const isEnabled = availableSubjects.includes(subject);
              return (
                <span
                  key={subject}
                  className={`osc-dial-tick${isCurrent ? ' is-active' : ''}${isEnabled ? '' : ' is-off'}`}
                  style={{ '--tick-angle': `${spec.angle}deg` } as CSSProperties}
                >
                  {spec.short}
                </span>
              );
            })}
          </div>

          <button
            type="button"
            className="osc-knob-btn"
            aria-label={`旋转波段旋钮切换科目，当前：${activeMark.label}（${activeBand.code}·${activeBand.freq}），点击切换到${SUBJECT_MARKS[nextSubject].label}`}
            title={`点击旋转波段旋钮（也可用左右方向键切换）：当前 ${activeMark.label}`}
            onClick={() => tuneSubject(nextSubject)}
            onKeyDown={handleKnobKeyDown}
          >
            <span
              className="osc-knob-needle"
              style={{ transform: `rotate(${activeBand.angle}deg)` }}
              aria-hidden="true"
            />
            <span className="osc-knob-cap">
              <strong>{activeBand.code}·{activeBand.short}</strong>
              <small>{activeBand.freq}</small>
            </span>
          </button>
        </div>

        <div className="osc-band-keys" role="group" aria-label="四科波段直选键">
          {SUBJECTS.map((subject) => {
            const spec = BAND_SPECS[subject];
            const rows = conceptsBySubject.get(subject) ?? [];
            const stable = countsBySubject.get(subject)?.stable ?? 0;
            const isCurrent = subject === activeSubject;
            return (
              <button
                key={subject}
                type="button"
                className={`osc-band-key${isCurrent ? ' is-active' : ''}`}
                disabled={!rows.length}
                aria-pressed={isCurrent}
                aria-label={`${spec.code} ${SUBJECT_MARKS[subject].label}（稳定 ${stable}/${rows.length}）`}
                onClick={() => tuneSubject(subject)}
              >
                <span className="osc-band-key-code">{spec.short}</span>
                <span className="osc-band-key-count">{stable}/{rows.length}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="osc-band-crt">
        <div className="osc-band-crt-head">
          <div className="osc-band-crt-title">
            <span className="osc-band-pill">{activeBand.code} · {activeBand.freq}</span>
            <Link
              className="osc-band-subject-link"
              to={`/knowledge?subject=${activeSubject}`}
              aria-label={`${activeMark.label}，共 ${activeRows.length} 个概念，稳定 ${activeCounts?.stable ?? 0} 个`}
            >
              {activeMark.label}
            </Link>
            <span className="osc-band-tally">
              稳定 {activeCounts?.stable ?? 0} / {activeRows.length} · 练习中 {activeCounts?.practicing ?? 0}
            </span>
          </div>
          <Link className="osc-band-all-link" to="/knowledge">
            概念寄存器 →
          </Link>
        </div>

        <div className="osc-band-overview" role="group" aria-label="四科波段占空总览">
          {availableSubjects.map((subject) => {
            const spec = BAND_SPECS[subject];
            const counts = countsBySubject.get(subject);
            const isCurrent = subject === activeSubject;
            const total = conceptsBySubject.get(subject)?.length ?? 0;
            return (
              <button
                key={subject}
                type="button"
                className={`osc-overview-lane${isCurrent ? ' is-tuned' : ''}`}
                aria-pressed={isCurrent}
                aria-label={`切换到 ${SUBJECT_MARKS[subject].label}，稳定 ${counts?.stable ?? 0}/${total}`}
                onClick={() => tuneSubject(subject)}
              >
                <span className="osc-overview-tag">{spec.code}·{spec.short}</span>
                <span className="osc-overview-meter" aria-hidden="true">
                  {STATE_ORDER.map((state) => {
                    const count = counts?.[state] ?? 0;
                    return count > 0 ? <span key={state} className={`is-${state}`} style={{ flexGrow: count }} /> : null;
                  })}
                </span>
              </button>
            );
          })}
        </div>

        <div className="osc-pad-grid" role="group" aria-label={`${activeMark.label}概念逻辑电平阵`}>
          {activeRows.map((row) => {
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
                  playSkinSound('tap', 'oscilloscope');
                  setPinnedId((current) => (current === row.conceptId ? null : row.conceptId));
                }}
              />
            );
          })}
        </div>

        {activeRow && (
          <div className="osc-probe-readout">
            <div className="osc-probe-copy">
              <span className="osc-probe-prefix">
                PROBE ▸ {activeBand.code}·{activeMark.label}
              </span>
              <strong>{activeRow.name}</strong>
              <span className={`osc-probe-state is-${activeRow.state}`}>
                {STATE_LABELS[activeRow.state]}
              </span>
              {activePromotion && (
                <ConceptPromotionBadge promotion={activePromotion} pulsing={activePulsing} compact />
              )}
              <span className="osc-probe-nums">
                已练 {activeRow.attemptedQuestions}/{activeRow.questionCount} 题
                {activeRow.cardCount > 0 ? ` · 卡片 ${activeRow.cardCount}` : ''}
                {todaySet.has(activeRow.conceptId) ? ' · 今日涉及' : ''}
              </span>
            </div>
            <Link
              className="osc-probe-link"
              to={`/knowledge?subject=${activeRow.subject}&node=${encodeURIComponent(activeRow.conceptId)}`}
            >
              查看概念详情 →
            </Link>
          </div>
        )}

        <ul className="osc-crt-legend" aria-label="电平状态图例">
          {[...STATE_ORDER].reverse().map((state) => (
            <li key={state}>
              <ConceptLightDot variant="spine" state={state} />
              <span>{STATE_LABELS[state]}</span>
            </li>
          ))}
          <li>
            <ConceptLightDot variant="spine" state="unstarted" isToday />
            <span>今日涉及</span>
          </li>
        </ul>
      </div>
    </aside>
  );
}
