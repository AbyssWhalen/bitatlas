import { SUBJECTS, type Subject } from '@408os/domain';
import { Crosshair, Play, Volume2, VolumeX } from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { describeConcept, STATE_LABELS, STATE_ORDER, SUBJECT_MARKS } from './concept-labels';
import { useConceptLighting } from './concept-lighting';
import { ConceptPromotionBadge } from './ConceptLightMark';
import { applySoundEnabled, playSkinSound, useSoundEnabled } from './ui-sound';

interface QuadrantSpec {
  code: string;
  short: string;
  glyph: string;
  signX: -1 | 1;
  signY: -1 | 1;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'end';
}

const QUADRANT_SPECS: Record<Subject, QuadrantSpec> = {
  'data-structures': {
    code: 'Q1',
    short: 'DS',
    glyph: '▲',
    signX: -1,
    signY: -1,
    labelX: 34,
    labelY: 36,
    anchor: 'start',
  },
  'computer-organization': {
    code: 'Q2',
    short: 'CO',
    glyph: '■',
    signX: 1,
    signY: -1,
    labelX: 386,
    labelY: 36,
    anchor: 'end',
  },
  'operating-systems': {
    code: 'Q3',
    short: 'OS',
    glyph: '●',
    signX: -1,
    signY: 1,
    labelX: 34,
    labelY: 394,
    anchor: 'start',
  },
  'computer-networks': {
    code: 'Q4',
    short: 'CN',
    glyph: '◆',
    signX: 1,
    signY: 1,
    labelX: 386,
    labelY: 394,
    anchor: 'end',
  },
};

const PIPELINE_STAGES = [
  { code: 'IF', slot: 'IF-01', zh: '取指', en: 'FETCH' },
  { code: 'ID', slot: 'ID-02', zh: '译码', en: 'DECODE' },
  { code: 'EX', slot: 'EX-03', zh: '执行', en: 'EXECUTE' },
  { code: 'MEM', slot: 'MEM-04', zh: '访存', en: 'MEMORY' },
  { code: 'WB', slot: 'WB-05', zh: '写回', en: 'WRITEBACK' },
  { code: 'CMT', slot: 'CMT-06', zh: '提交', en: 'COMMIT' },
] as const;

const WAFER_SIZE = 420;
const WAFER_CX = 210;
const WAFER_CY = 210;
const WAFER_RADIUS = 188;
const WAFER_USABLE_RADIUS = 180;
const WAFER_AXIS_GAP = 5;

interface WaferSlot {
  x: number;
  y: number;
  quadrant: Subject;
}

interface PlacedDie {
  dieNumber: number;
  x: number;
  y: number;
  row: ConceptStateRow;
}

interface WaferLayout {
  dieSize: number;
  dies: PlacedDie[];
  dummySlots: WaferSlot[];
}

function buildQuadrantOffsets(pitch: number, dieSize: number): Array<{ dx: number; dy: number }> {
  const offsets: Array<{ dx: number; dy: number; dist: number; row: number; col: number }> = [];
  const maxSteps = Math.ceil(WAFER_USABLE_RADIUS / pitch) + 1;
  for (let row = 0; row < maxSteps; row += 1) {
    for (let col = 0; col < maxSteps; col += 1) {
      const dx = WAFER_AXIS_GAP + (col + 0.5) * pitch;
      const dy = WAFER_AXIS_GAP + (row + 0.5) * pitch;
      if (Math.hypot(dx + dieSize / 2, dy + dieSize / 2) <= WAFER_USABLE_RADIUS) {
        offsets.push({ dx, dy, dist: Math.hypot(dx, dy), row, col });
      }
    }
  }
  // Fill cleanly row-by-row from the horizontal axis outward so each quadrant preserves the full circular wafer silhouette.
  offsets.sort((a, b) => a.row - b.row || a.col - b.col);
  return offsets.map(({ dx, dy }) => ({ dx, dy }));
}

function layoutWaferDies(concepts: readonly ConceptStateRow[]): WaferLayout {
  const grouped = new Map<Subject, ConceptStateRow[]>(SUBJECTS.map((subject) => [subject, []]));
  for (const row of concepts) {
    grouped.get(row.subject)?.push(row);
  }
  const maxCount = Math.max(0, ...SUBJECTS.map((subject) => grouped.get(subject)?.length ?? 0));

  let pitch = 26;
  let dieSize = 20.5;
  let baseOffsets = buildQuadrantOffsets(pitch, dieSize);
  if (maxCount > baseOffsets.length) {
    pitch = 23.5;
    dieSize = 18.5;
    baseOffsets = buildQuadrantOffsets(pitch, dieSize);
  }
  if (maxCount > baseOffsets.length) {
    pitch = 20.5;
    dieSize = 16;
    baseOffsets = buildQuadrantOffsets(pitch, dieSize);
  }

  const dies: PlacedDie[] = [];
  const dummySlots: WaferSlot[] = [];
  let dieNumber = 1;

  for (const subject of SUBJECTS) {
    const spec = QUADRANT_SPECS[subject];
    const rows = grouped.get(subject) ?? [];
    for (let index = 0; index < baseOffsets.length; index += 1) {
      const offset = baseOffsets[index]!;
      const x = WAFER_CX + spec.signX * offset.dx;
      const y = WAFER_CY + spec.signY * offset.dy;
      const row = rows[index];
      if (row) {
        dies.push({ dieNumber, x, y, row });
        dieNumber += 1;
      } else {
        dummySlots.push({ x, y, quadrant: subject });
      }
    }
  }

  return { dieSize, dies, dummySlots };
}

function pickCoupledPartner(
  selected: PlacedDie | undefined,
  dies: readonly PlacedDie[],
  todaySet: ReadonlySet<string>,
): PlacedDie | null {
  if (!selected || dies.length < 2) return null;
  const otherSubjects = dies.filter((candidate) => candidate.row.subject !== selected.row.subject);
  const pool = otherSubjects.length ? otherSubjects : dies.filter((candidate) => candidate.row.conceptId !== selected.row.conceptId);
  if (!pool.length) return null;

  const isSpaced = (candidate: PlacedDie) => Math.hypot(candidate.x - selected.x, candidate.y - selected.y) >= 68;
  const spacedPool = pool.filter(isSpaced);
  const searchPool = spacedPool.length ? spacedPool : pool;

  if (todaySet.has(selected.row.conceptId)) {
    const todayCross = searchPool.find((candidate) => todaySet.has(candidate.row.conceptId));
    if (todayCross) return todayCross;
  }

  const preferred = searchPool.find((candidate) => todaySet.has(candidate.row.conceptId))
    ?? searchPool.find((candidate) => candidate.row.state === 'practicing' || candidate.row.state === 'consolidating');
  if (preferred && preferred.row.conceptId !== selected.row.conceptId) {
    return preferred;
  }

  return searchPool[(selected.dieNumber * 7) % searchPool.length] ?? searchPool[0] ?? null;
}

function stageRangeLabel(stageIndex: number, totalCount: number): string {
  if (totalCount <= 0) return '待机空槽';
  const start = Math.floor((stageIndex * totalCount) / PIPELINE_STAGES.length) + 1;
  const end = Math.max(start, Math.floor(((stageIndex + 1) * totalCount) / PIPELINE_STAGES.length));
  if (start > totalCount) return `收尾段 · 共 ${totalCount} 项`;
  return start === end ? `第 ${start} 项` : `第 ${start}–${Math.min(end, totalCount)} 项`;
}

export interface LithographBoardProps {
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
  concepts: readonly ConceptStateRow[];
  subjects: readonly SubjectStateCounts[];
  todayConceptIds: readonly string[];
  newbieGuide?: ReactNode;
  continuationControl?: ReactNode;
}

export function LithographBoard({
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
  concepts,
  subjects,
  todayConceptIds,
  newbieGuide,
  continuationControl,
}: LithographBoardProps) {
  const todaySet = useMemo(() => new Set(todayConceptIds), [todayConceptIds]);
  const countsBySubject = useMemo(
    () => new Map(subjects.map((entry) => [entry.subject, entry])),
    [subjects],
  );
  const lighting = useConceptLighting(concepts, 'spines');
  const wafer = useMemo(() => layoutWaferDies(concepts), [concepts]);
  const dieById = useMemo(
    () => new Map(wafer.dies.map((die) => [die.row.conceptId, die])),
    [wafer.dies],
  );

  const defaultConceptId = useMemo(() => {
    const promoted = wafer.dies.find((die) => lighting.recent.has(die.row.conceptId));
    if (promoted) return promoted.row.conceptId;
    const todayHit = wafer.dies.find((die) => todaySet.has(die.row.conceptId));
    if (todayHit) return todayHit.row.conceptId;
    const active = wafer.dies.find((die) => die.row.state === 'practicing')
      ?? wafer.dies.find((die) => die.row.state === 'consolidating');
    return active?.row.conceptId ?? wafer.dies[0]?.row.conceptId ?? null;
  }, [lighting.recent, todaySet, wafer.dies]);

  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [focusedSubject, setFocusedSubject] = useState<Subject | null>(null);
  const [todayMaskOnly, setTodayMaskOnly] = useState(false);
  const [stepSeq, setStepSeq] = useState(0);
  const soundEnabled = useSoundEnabled();

  const dieButtonRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const stageButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const resolvedSelectedId = (selectedConceptId && dieById.has(selectedConceptId))
    ? selectedConceptId
    : defaultConceptId;
  const selectedDie = resolvedSelectedId ? dieById.get(resolvedSelectedId) : undefined;
  const partnerDie = useMemo(
    () => pickCoupledPartner(selectedDie, wafer.dies, todaySet),
    [selectedDie, todaySet, wafer.dies],
  );

  const activePromotion = selectedDie ? lighting.recent.get(selectedDie.row.conceptId) ?? null : null;
  const activePulsing = selectedDie ? lighting.pulsing.has(selectedDie.row.conceptId) : false;

  const canAdvance = !loading && totalCount > 0 && !allCompleted;
  const completedStages = totalCount <= 0
    ? 0
    : allCompleted
      ? PIPELINE_STAGES.length
      : Math.min(PIPELINE_STAGES.length - 1, Math.floor((doneCount / totalCount) * PIPELINE_STAGES.length));

  const fireSpaceAdvance = () => {
    if (!canAdvance) return;
    setStepSeq((seq) => seq + 1);
    playSkinSound('ignite', 'lithograph');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  };

  const selectDie = (conceptId: string, sound: 'tap' | 'flip' = 'tap') => {
    setSelectedConceptId(conceptId);
    playSkinSound(sound, 'lithograph');
  };

  const toggleQuadrantFocus = (subject: Subject) => {
    const nextSubject = focusedSubject === subject ? null : subject;
    setFocusedSubject(nextSubject);
    const subjectDies = wafer.dies.filter((die) => die.row.subject === subject);
    if (subjectDies.length) {
      const target = subjectDies.find((die) => lighting.recent.has(die.row.conceptId))
        ?? subjectDies.find((die) => todaySet.has(die.row.conceptId))
        ?? subjectDies.find((die) => die.row.state === 'practicing')
        ?? subjectDies.find((die) => die.row.state === 'consolidating')
        ?? subjectDies[0]!;
      selectDie(target.row.conceptId, 'flip');
    } else {
      playSkinSound('flip', 'lithograph');
    }
  };

  const handleDieKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, current: PlacedDie) => {
    const dir = event.key === 'ArrowRight'
      ? { x: 1, y: 0 }
      : event.key === 'ArrowLeft'
        ? { x: -1, y: 0 }
        : event.key === 'ArrowDown'
          ? { x: 0, y: 1 }
          : event.key === 'ArrowUp'
            ? { x: 0, y: -1 }
            : null;
    if (!dir) return;
    event.preventDefault();

    let best: PlacedDie | null = null;
    let bestScore = Infinity;
    for (const candidate of wafer.dies) {
      if (candidate.row.conceptId === current.row.conceptId) continue;
      const dx = candidate.x - current.x;
      const dy = candidate.y - current.y;
      const forward = dx * dir.x + dy * dir.y;
      if (forward <= 4) continue;
      const lateral = Math.abs(dx * dir.y - dy * dir.x);
      const score = forward + lateral * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best) {
      selectDie(best.row.conceptId, 'tap');
      dieButtonRefs.current.get(best.row.conceptId)?.focus();
    }
  };

  const handleStageKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, stageIndex: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    for (let step = 1; step <= PIPELINE_STAGES.length; step += 1) {
      const nextIndex = (stageIndex + delta * step + PIPELINE_STAGES.length) % PIPELINE_STAGES.length;
      const nextBtn = stageButtonRefs.current[nextIndex];
      if (nextBtn && !nextBtn.disabled) {
        nextBtn.focus();
        break;
      }
    }
  };

  const dieSizePct = (wafer.dieSize / WAFER_SIZE) * 100;
  const activeTodayMask = todayMaskOnly && todaySet.size > 0;

  return (
    <section className={`litho-sheet${allCompleted ? ' is-complete' : ''}`} aria-labelledby="litho-board-title">
      <header className="litho-mask-bar">
        <div className="litho-mask-id">
          <span className="litho-euv-tag">EUV-13.5nm</span>
          <h1 id="litho-board-title" className="litho-mask-title">深紫外晶圆</h1>
          <span className="litho-mask-meta">
            {dateLabel} · {weekdayZh} · {weekdayEn} · {weeklyStudyDays}/7D
          </span>
        </div>

        <div className="litho-mask-controls">
          {todaySet.size > 0 && (
            <button
              type="button"
              className={`litho-coord-btn${activeTodayMask ? ' is-active' : ''}`}
              aria-pressed={activeTodayMask}
              aria-label={activeTodayMask ? '取消仅高亮今日概念晶粒' : `仅高亮今日涉及的 ${todaySet.size} 个概念晶粒`}
              onClick={() => {
                setTodayMaskOnly((current) => !current);
                playSkinSound('flip', 'lithograph');
              }}
            >
              <Crosshair size={13} aria-hidden="true" />
              <span>{activeTodayMask ? '今日掩模 开' : `今日掩模 (${todaySet.size})`}</span>
            </button>
          )}
          <button
            type="button"
            className={`litho-coord-btn${soundEnabled ? ' is-active' : ''}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭晶振谐振音' : '开启晶振谐振音'}
            title={soundEnabled ? '关闭晶振谐振音' : '开启晶振谐振音'}
            onClick={() => {
              const next = !soundEnabled;
              applySoundEnabled(next);
              if (next) playSkinSound('ignite', 'lithograph');
            }}
          >
            {soundEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
            <span>{soundEnabled ? '谐振音 开' : '谐振音 关'}</span>
          </button>
        </div>
      </header>

      <div className="litho-wafer-hero">
        <div className="litho-spec-col">
          <div className="litho-spec-top">
            <div className="litho-pc-row">
              <div
                className={`litho-stencil-big${allCompleted ? ' is-complete' : ''}${!totalCount ? ' is-empty' : ''}`}
                aria-label={totalCount > 0 ? `今日剩余 ${remainingTotal} 项` : '今日暂无待办'}
              >
                <span className="litho-pc-prefix" aria-hidden="true">PC//</span>
                <span className="litho-pc-value">{giantNumber}</span>
              </div>
              <div className="litho-pc-meta" aria-hidden="true">
                <span className={`litho-pc-flag${allCompleted ? ' is-complete' : ''}`}>
                  {allCompleted ? 'ALL COMMITTED' : totalCount > 0 ? 'REMAINING' : 'STANDBY'}
                </span>
                <span className="litho-pc-ratio">
                  DONE {String(doneCount).padStart(2, '0')}/{String(totalCount).padStart(2, '0')}
                </span>
              </div>
            </div>

            {totalCount > 0 ? (
              <p className="today-statement litho-statement">
                今天 <b>{totalCount}</b> 项
                {todayConceptCount > 0 && (
                  <> · 涉及 <b>{todayConceptCount}</b> 个概念</>
                )}
              </p>
            ) : (
              <p className="today-statement litho-statement">
                {loading ? '正在校准今日掩模计划' : '今天没有排定的光刻任务'}
              </p>
            )}

            {totalCount > 0 ? (
              <p className="today-breakdown litho-breakdown">
                <span>题目 {questionTotal}</span>
                <span>记忆卡 {cardTotal}</span>
                <span>已完成 {doneCount} / {totalCount}</span>
                {hasConcepts && <span>本周已学 {weeklyStudyDays} 天</span>}
              </p>
            ) : !loading && (
              <p className="today-breakdown litho-breakdown">
                <Link to="/questions">去题库选题</Link>
                <Link to="/lab">做一个实验</Link>
              </p>
            )}

            {newbieGuide}
            {continuationControl && (
              <div className="litho-continuation">{continuationControl}</div>
            )}
          </div>

          {hasConcepts && (
            <div className="litho-quad-grid" role="group" aria-label="四科晶圆象限聚焦">
              {SUBJECTS.map((subject) => {
                const spec = QUADRANT_SPECS[subject];
                const mark = SUBJECT_MARKS[subject];
                const counts = countsBySubject.get(subject);
                const total = counts
                  ? STATE_ORDER.reduce((sum, state) => sum + counts[state], 0)
                  : 0;
                const isFocused = focusedSubject === subject;
                return (
                  <button
                    key={subject}
                    type="button"
                    className={`litho-quad-cell${isFocused ? ' is-focused' : ''}`}
                    disabled={total === 0}
                    aria-pressed={isFocused}
                    aria-label={`${spec.code} ${mark.label}，共 ${total} 核，稳定 ${counts?.stable ?? 0}，待巩固 ${counts?.consolidating ?? 0}`}
                    onClick={() => toggleQuadrantFocus(subject)}
                  >
                    <span className="litho-quad-head">
                      <strong>
                        <i aria-hidden="true">{spec.glyph}</i> {mark.label}
                      </strong>
                      <small>{total}核</small>
                    </span>
                    <span className="litho-quad-counts">
                      稳定 {counts?.stable ?? 0} · 待巩固 {counts?.consolidating ?? 0}
                    </span>
                    <span className="litho-quad-meter" aria-hidden="true">
                      {STATE_ORDER.map((state) => {
                        const count = counts?.[state] ?? 0;
                        return count > 0 ? <span key={state} className={`is-${state}`} style={{ flexGrow: count }} /> : null;
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="litho-wafer-stage" aria-labelledby="litho-wafer-heading">
          <div className="litho-wafer-head">
            <h2 id="litho-wafer-heading" className="litho-wafer-heading">
              Ø300mm 硅晶圆概念版图
            </h2>
            <span className="litho-wafer-count">
              {hasConcepts ? `${concepts.length} DIES · ${todaySet.size} TODAY` : 'BLANK WAFER'}
            </span>
          </div>

          <div className="litho-wafer-wrap">
            {/* Layer 1: Metrology substrate & unetched dummy grid */}
            <svg
              className="litho-wafer-svg"
              viewBox={`0 0 ${WAFER_SIZE} ${WAFER_SIZE}`}
              aria-hidden="true"
            >
              <circle
                cx={WAFER_CX}
                cy={WAFER_CY}
                r={WAFER_RADIUS + 13}
                fill="none"
                stroke="var(--litho-line-heavy)"
                strokeWidth="1.2"
                strokeDasharray="6 4"
                opacity="0.72"
              />
              {/* 4 cardinal metrology alignment ticks */}
              <line x1={WAFER_CX} y1="3" x2={WAFER_CX} y2="15" stroke="var(--litho-euv)" strokeWidth="2" />
              <line x1={WAFER_CX} y1="405" x2={WAFER_CX} y2="417" stroke="var(--litho-euv)" strokeWidth="2" />
              <line x1="3" y1={WAFER_CY} x2="15" y2={WAFER_CY} stroke="var(--litho-euv)" strokeWidth="2" />
              <line x1="405" y1={WAFER_CY} x2="417" y2={WAFER_CY} stroke="var(--litho-euv)" strokeWidth="2" />

              {/* Silicon wafer disc */}
              <circle
                cx={WAFER_CX}
                cy={WAFER_CY}
                r={WAFER_RADIUS}
                fill="var(--paper)"
                stroke="var(--litho-line-heavy)"
                strokeWidth="2"
              />
              {/* SEMI orientation notch at bottom rim */}
              <path
                d={`M ${WAFER_CX - 10} ${WAFER_CY + WAFER_RADIUS} L ${WAFER_CX} ${WAFER_CY + WAFER_RADIUS - 8} L ${WAFER_CX + 10} ${WAFER_CY + WAFER_RADIUS}`}
                fill="var(--bone)"
                stroke="var(--litho-line-heavy)"
                strokeWidth="1.6"
              />
              {/* Quadrant crosshair axes */}
              <line
                x1={WAFER_CX - WAFER_RADIUS}
                y1={WAFER_CY}
                x2={WAFER_CX + WAFER_RADIUS}
                y2={WAFER_CY}
                stroke="var(--line)"
                strokeWidth="1.2"
              />
              <line
                x1={WAFER_CX}
                y1={WAFER_CY - WAFER_RADIUS}
                x2={WAFER_CX}
                y2={WAFER_CY + WAFER_RADIUS}
                stroke="var(--line)"
                strokeWidth="1.2"
              />

              {/* Quadrant etched codes */}
              {SUBJECTS.map((subject) => {
                const spec = QUADRANT_SPECS[subject];
                const isFocused = focusedSubject === subject;
                return (
                  <text
                    key={subject}
                    x={spec.labelX}
                    y={spec.labelY}
                    textAnchor={spec.anchor}
                    fill={isFocused ? 'var(--litho-euv)' : 'var(--muted)'}
                    fontFamily="Cascadia Mono, JetBrains Mono, Consolas, monospace"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {spec.code}·{spec.short}
                  </text>
                );
              })}

              {/* Faint dummy outer silicon test structures for unused edge slots */}
              {wafer.dummySlots.map((slot, index) => (
                <rect
                  key={index}
                  x={slot.x - wafer.dieSize / 2}
                  y={slot.y - wafer.dieSize / 2}
                  width={wafer.dieSize}
                  height={wafer.dieSize}
                  fill="none"
                  stroke="var(--line)"
                  strokeWidth="0.75"
                  opacity="0.45"
                />
              ))}

              {!hasConcepts && (
                <text
                  x={WAFER_CX}
                  y={WAFER_CY + 4}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontFamily="Cascadia Mono, JetBrains Mono, Consolas, monospace"
                  fontSize="12"
                  fontWeight="700"
                >
                  NO CONCEPT MASK LOADED
                </text>
              )}
            </svg>

            {/* Layer 2: Interactive native <button> silicon dies */}
            {hasConcepts && (
              <div className="litho-die-layer" role="group" aria-label="硅晶圆概念晶粒阵列">
                {wafer.dies.map((die) => {
                  const isToday = todaySet.has(die.row.conceptId);
                  const isSelected = selectedDie?.row.conceptId === die.row.conceptId;
                  const isPartner = partnerDie?.row.conceptId === die.row.conceptId;
                  const isDimmed = (focusedSubject !== null && die.row.subject !== focusedSubject)
                    || (activeTodayMask && !isToday);
                  const isPulsing = lighting.pulsing.has(die.row.conceptId);
                  const isPromoted = lighting.recent.has(die.row.conceptId);
                  const spec = QUADRANT_SPECS[die.row.subject];
                  const classes = [
                    'litho-die',
                    'concept-light-mark',
                    `is-${die.row.state}`,
                    isToday ? 'is-today' : '',
                    isSelected ? 'is-selected' : '',
                    isPartner ? 'is-partner' : '',
                    isDimmed ? 'is-dimmed' : '',
                    isPulsing ? 'is-concept-lit' : '',
                    isPromoted ? 'is-concept-promoted' : '',
                  ].filter(Boolean).join(' ');

                  return (
                    <button
                      key={die.row.conceptId}
                      ref={(el) => {
                        if (el) dieButtonRefs.current.set(die.row.conceptId, el);
                        else dieButtonRefs.current.delete(die.row.conceptId);
                      }}
                      type="button"
                      className={classes}
                      data-concept={die.row.conceptId}
                      data-die-number={die.dieNumber}
                      data-promoted={isPromoted ? 'true' : undefined}
                      aria-pressed={isSelected}
                      aria-label={`DIE #${String(die.dieNumber).padStart(2, '0')} ${spec.short} · ${describeConcept(die.row, isToday)}`}
                      title={`${die.row.name}（${STATE_LABELS[die.row.state]}）`}
                      style={{
                        left: `${(die.x / WAFER_SIZE) * 100}%`,
                        top: `${(die.y / WAFER_SIZE) * 100}%`,
                        width: `${dieSizePct}%`,
                        height: `${dieSizePct}%`,
                      }}
                      onClick={() => selectDie(die.row.conceptId, 'tap')}
                      onKeyDown={(event) => handleDieKeyDown(event, die)}
                    >
                      {isPulsing && <span className="concept-light-pulse" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Layer 3: Copper dual-ring laser reticle & Manhattan interconnect trace */}
            {selectedDie && (
              <svg
                className="litho-reticle-overlay"
                viewBox={`0 0 ${WAFER_SIZE} ${WAFER_SIZE}`}
                aria-hidden="true"
              >
                {partnerDie && (
                  <>
                    <polyline
                      className="litho-copper-trace"
                      points={`${selectedDie.x},${selectedDie.y} ${selectedDie.x},${partnerDie.y} ${partnerDie.x},${partnerDie.y}`}
                      fill="none"
                      stroke="var(--litho-copper)"
                      strokeWidth="2.4"
                      strokeLinejoin="miter"
                    />
                    <circle
                      cx={selectedDie.x}
                      cy={partnerDie.y}
                      r="3"
                      fill="var(--litho-copper)"
                    />
                    <rect
                      x={partnerDie.x - wafer.dieSize / 2 - 2.5}
                      y={partnerDie.y - wafer.dieSize / 2 - 2.5}
                      width={wafer.dieSize + 5}
                      height={wafer.dieSize + 5}
                      fill="none"
                      stroke="var(--litho-euv)"
                      strokeWidth="2"
                    />
                  </>
                )}

                {/* Dual-ring copper laser reticle crosshair */}
                <circle
                  className="litho-reticle-outer"
                  cx={selectedDie.x}
                  cy={selectedDie.y}
                  r={wafer.dieSize * 0.88}
                  fill="none"
                  stroke="var(--litho-copper)"
                  strokeWidth="1.8"
                />
                <circle
                  className="litho-reticle-inner"
                  cx={selectedDie.x}
                  cy={selectedDie.y}
                  r={wafer.dieSize * 0.6}
                  fill="none"
                  stroke="var(--litho-copper)"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <line
                  x1={selectedDie.x - wafer.dieSize * 1.18}
                  y1={selectedDie.y}
                  x2={selectedDie.x - wafer.dieSize * 0.72}
                  y2={selectedDie.y}
                  stroke="var(--litho-copper)"
                  strokeWidth="1.6"
                />
                <line
                  x1={selectedDie.x + wafer.dieSize * 0.72}
                  y1={selectedDie.y}
                  x2={selectedDie.x + wafer.dieSize * 1.18}
                  y2={selectedDie.y}
                  stroke="var(--litho-copper)"
                  strokeWidth="1.6"
                />
                <line
                  x1={selectedDie.x}
                  y1={selectedDie.y - wafer.dieSize * 1.18}
                  x2={selectedDie.x}
                  y2={selectedDie.y - wafer.dieSize * 0.72}
                  stroke="var(--litho-copper)"
                  strokeWidth="1.6"
                />
                <line
                  x1={selectedDie.x}
                  y1={selectedDie.y + wafer.dieSize * 0.72}
                  x2={selectedDie.x}
                  y2={selectedDie.y + wafer.dieSize * 1.18}
                  stroke="var(--litho-copper)"
                  strokeWidth="1.6"
                />
              </svg>
            )}
          </div>

          {selectedDie ? (
            <div className="litho-reticle-hud" aria-live="polite">
              <div className="litho-hud-copy">
                <div className="litho-hud-line">
                  <span className="litho-hud-die-id">
                    DIE #{String(selectedDie.dieNumber).padStart(2, '0')} · {QUADRANT_SPECS[selectedDie.row.subject].short}
                  </span>
                  <strong className="litho-hud-name">{selectedDie.row.name}</strong>
                  <span className={`litho-hud-state is-${selectedDie.row.state}`}>
                    {STATE_LABELS[selectedDie.row.state]}
                  </span>
                  {activePromotion && (
                    <ConceptPromotionBadge promotion={activePromotion} pulsing={activePulsing} compact />
                  )}
                </div>
                <div className="litho-hud-meta">
                  <span>
                    已练 {selectedDie.row.attemptedQuestions}/{selectedDie.row.questionCount} 题
                    {selectedDie.row.cardCount > 0 ? ` · 卡片 ${selectedDie.row.cardCount}` : ''}
                    {todaySet.has(selectedDie.row.conceptId) ? ' · 今日涉及' : ''}
                  </span>
                  {partnerDie && (
                    <span className="litho-hud-couple">
                      ⇄ 铜互连 DIE #{String(partnerDie.dieNumber).padStart(2, '0')} ({QUADRANT_SPECS[partnerDie.row.subject].short} · {partnerDie.row.name})
                    </span>
                  )}
                </div>
              </div>
              <Link
                className="litho-coord-btn litho-hud-link"
                to={`/knowledge?subject=${selectedDie.row.subject}&node=${encodeURIComponent(selectedDie.row.conceptId)}`}
              >
                查看晶粒详情 ↗
              </Link>
            </div>
          ) : (
            <div className="litho-reticle-hud">
              <div className="litho-hud-copy">
                <span className="litho-hud-meta">尚未载入学习包概念，可前往知识页或数据管理安装。</span>
              </div>
              <Link className="litho-coord-btn litho-hud-link" to="/knowledge">
                打开知识页 ↗
              </Link>
            </div>
          )}

          <ul className="litho-wafer-legend" aria-label="晶粒状态图例">
            {[...STATE_ORDER].reverse().map((state) => (
              <li key={state}>
                <i className={`litho-legend-die is-${state}`} aria-hidden="true" />
                <span>{STATE_LABELS[state]}</span>
              </li>
            ))}
            <li>
              <i className="litho-legend-die is-today-sample" aria-hidden="true" />
              <span>今日涉及</span>
            </li>
          </ul>
        </aside>
      </div>

      {/* Full-Width 6-Stage Instruction Fetch Pipeline Track */}
      <div className="litho-pipeline-strip" data-step={stepSeq}>
        <div className="litho-pipe-bar">
          <div className="litho-pipe-heading">
            <span className="litho-pipe-kicker">6-STAGE PIPELINE TRACK</span>
            <h2>
              INSTRUCTION FETCH PIPELINE ({String(doneCount).padStart(2, '0')} / {String(totalCount).padStart(2, '0')} EXECUTED)
            </h2>
          </div>
          <button
            type="button"
            className={`litho-fire-btn${allCompleted ? ' is-complete' : ''}`}
            disabled={!canAdvance}
            aria-label={
              allCompleted
                ? '今日流水线已全部提交完成'
                : totalCount > 0
                  ? '步进指令流水线并推进今日下一项（快捷键 Space）'
                  : '今日暂无待办任务'
            }
            title={canAdvance ? '点击或按 Space 推进今日下一项待办' : undefined}
            onClick={fireSpaceAdvance}
          >
            <Play size={13} aria-hidden="true" />
            <span>
              {allCompleted
                ? 'ALL COMMITTED · 今日已毕'
                : totalCount > 0
                  ? 'STEP PC ▶ 步进下一项 (Space)'
                  : 'PIPELINE IDLE · 无待办'}
            </span>
          </button>
        </div>

        <ol className="litho-pipe-cards" aria-label="六级指令流水线进度轨道">
          {PIPELINE_STAGES.map((stage, index) => {
            const isDone = totalCount > 0 && index < completedStages;
            const isPc = canAdvance && index === completedStages;
            const isIdle = totalCount === 0;
            const stageStatus = isDone
              ? 'COMMITTED ✓'
              : isPc
                ? 'PC ACTIVE ▶'
                : isIdle
                  ? 'STANDBY'
                  : stage.slot;
            const rangeText = isDone
              ? `已提交 · ${stageRangeLabel(index, totalCount)}`
              : isPc
                ? `剩余 ${remainingTotal} 项 · 点击推进`
                : stageRangeLabel(index, totalCount);
            const stageAria = isDone
              ? `${stage.code} ${stage.zh}阶段，已完成，${canAdvance ? '点击推进今日下一项' : '今日全部完成'}`
              : isPc
                ? `${stage.code} ${stage.zh}阶段，当前活跃指令，剩余 ${remainingTotal} 项，点击推进今日下一项`
                : isIdle
                  ? `${stage.code} ${stage.zh}阶段，今日暂无待办`
                  : `${stage.code} ${stage.zh}阶段，待执行，点击推进今日下一项`;

            return (
              <li key={stage.code}>
                <button
                  ref={(el) => { stageButtonRefs.current[index] = el; }}
                  type="button"
                  className={[
                    'litho-pipe-stage',
                    isDone ? 'is-done' : '',
                    isPc ? 'is-pc' : '',
                    isIdle ? 'is-idle' : '',
                  ].filter(Boolean).join(' ')}
                  disabled={!canAdvance}
                  aria-current={isPc ? 'step' : undefined}
                  aria-label={stageAria}
                  onClick={fireSpaceAdvance}
                  onKeyDown={(event) => handleStageKeyDown(event, index)}
                >
                  <span className="litho-stage-code">{stageStatus}</span>
                  <strong className="litho-stage-name">
                    <span>{stage.code}</span> · {stage.zh}
                  </strong>
                  <span className="litho-stage-meta">{rangeText}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
