import { SUBJECTS, type Subject } from '@408os/domain';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { describeConcept, STATE_LABELS, STATE_ORDER, SUBJECT_MARKS } from './concept-labels';
import { useConceptLighting } from './concept-lighting';
import { ConceptLightButton, ConceptLightDot, ConceptPromotionBadge } from './ConceptLightMark';
import { applySoundEnabled, playSkinSound, useSoundEnabled } from './ui-sound';

const CHANNEL_CODES: Record<Subject, string> = {
  'data-structures': 'CH1',
  'computer-organization': 'CH2',
  'operating-systems': 'CH3',
  'computer-networks': 'CH4',
};

interface SplitFlapConsoleBarProps {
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

export function SplitFlapConsoleBar({
  dateLabel,
  weekdayZh,
  weekdayEn,
  doneCount,
  totalCount,
  allCompleted,
  stableConcepts,
  totalConcepts,
  weeklyStudyDays,
}: SplitFlapConsoleBarProps) {
  const [frameIndex, setFrameIndex] = useState(0);
  const soundEnabled = useSoundEnabled();

  const frames = useMemo(() => {
    const primary = allCompleted
      ? 'FLT 408 · ALL BOARDED'
      : totalCount > 0
        ? `FLT 408 · GATE ${String(Math.min(doneCount + 1, totalCount)).padStart(2, '0')}`
        : 'FLT 408 · STANDBY';
    const list = [
      primary,
      `PLAN · ${String(doneCount).padStart(2, '0')}/${String(totalCount).padStart(2, '0')} DONE`,
      `WEEK · ${weeklyStudyDays}/7 DAYS`,
    ];
    if (totalConcepts > 0) {
      list.splice(2, 0, `MATRIX · ${stableConcepts}/${totalConcepts} OK`);
    }
    return list;
  }, [allCompleted, doneCount, stableConcepts, totalConcepts, totalCount, weeklyStudyDays]);

  const activeFrame = frames[frameIndex % frames.length] ?? frames[0]!;

  return (
    <div className="splitflap-bezel">
      <div className="splitflap-grille" aria-hidden="true" />
      <div className="splitflap-bezel-row">
        <div className="splitflap-bezel-id">
          <span className="splitflap-led-pip" aria-hidden="true" />
          <h1 className="splitflap-console-title">今日时刻台</h1>
          <span className="splitflap-date-readout">
            {dateLabel} · {weekdayZh} · {weekdayEn}
          </span>
        </div>
        <div className="splitflap-bezel-controls">
          <button
            type="button"
            className="splitflap-status-flap"
            aria-label="切换时刻牌播报信息"
            title="点击翻转时刻牌播报"
            onClick={() => {
              setFrameIndex((index) => (index + 1) % frames.length);
              playSkinSound('flip', 'splitflap');
            }}
          >
            <span key={`${frameIndex}:${activeFrame}`} className="splitflap-status-face">
              {activeFrame}
            </span>
          </button>
          <button
            type="button"
            className={`splitflap-sound-btn${soundEnabled ? ' is-on' : ''}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭机械微音' : '开启机械微音'}
            title={soundEnabled ? '关闭机械微音' : '开启机械微音'}
            onClick={() => {
              const next = !soundEnabled;
              applySoundEnabled(next);
              if (next) playSkinSound('flip', 'splitflap');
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

interface SplitFlapCounterProps {
  value: string;
  allCompleted: boolean;
  isEmpty: boolean;
  ariaLabel: string;
}

const FLIP_CASCADE_FRAMES = ['88', '40'] as const;

export function SplitFlapCounter({ value, allCompleted, isEmpty, ariaLabel }: SplitFlapCounterProps) {
  const normalized = value.slice(0, 2).padStart(2, '0');
  const [cascadeDisplay, setCascadeDisplay] = useState<string | null>(null);
  const [flipSeq, setFlipSeq] = useState(0);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => () => {
    for (const timer of timersRef.current) clearTimeout(timer);
    timersRef.current = [];
  }, []);

  const triggerTestFlip = () => {
    for (const timer of timersRef.current) clearTimeout(timer);
    timersRef.current = [];
    playSkinSound('flip', 'splitflap');
    setFlipSeq((seq) => seq + 1);
    setCascadeDisplay(FLIP_CASCADE_FRAMES[0]);
    const t1 = setTimeout(() => {
      setCascadeDisplay(FLIP_CASCADE_FRAMES[1]);
      setFlipSeq((seq) => seq + 1);
      playSkinSound('tap', 'splitflap');
    }, 105);
    const t2 = setTimeout(() => {
      setCascadeDisplay(null);
      setFlipSeq((seq) => seq + 1);
      playSkinSound('flip', 'splitflap');
    }, 215);
    timersRef.current = [t1, t2];
  };

  const chars = (cascadeDisplay ?? normalized).split('');
  return (
    <div
      className={`splitflap-counter${allCompleted ? ' is-complete' : ''}${isEmpty ? ' is-empty' : ''}${cascadeDisplay ? ' is-cycling' : ''}`}
      aria-label={ariaLabel}
    >
      <button
        type="button"
        className="splitflap-digits"
        aria-label="点击试翻剩余时刻牌"
        title="点击试翻机械时刻牌"
        onClick={triggerTestFlip}
      >
        {chars.map((char, index) => (
          <span key={index} className="splitflap-digit-slot">
            <span key={`${index}:${char}:${flipSeq}`} className="splitflap-digit-face">
              {char}
            </span>
          </span>
        ))}
      </button>
      <small>{allCompleted ? 'ALL BOARDED' : 'REMAINING'}</small>
    </div>
  );
}

interface SplitFlapConceptRackProps {
  concepts: readonly ConceptStateRow[];
  subjects: readonly SubjectStateCounts[];
  todayConceptIds: readonly string[];
}

export function SplitFlapConceptRack({ concepts, subjects, todayConceptIds }: SplitFlapConceptRackProps) {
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
    <aside className="splitflap-rack" aria-labelledby="splitflap-rack-title">
      <div className="splitflap-rack-head">
        <h2 id="splitflap-rack-title">
          四科翻点阵 <span>({concepts.length})</span>
        </h2>
        <Link to="/knowledge">概念寄存器 →</Link>
      </div>

      <div className="splitflap-channels">
        {SUBJECTS.map((subject) => {
          const rows = conceptsBySubject.get(subject) ?? [];
          if (!rows.length) return null;
          const counts = countsBySubject.get(subject);
          const stableCount = counts?.stable ?? 0;
          const mark = SUBJECT_MARKS[subject];
          return (
            <article key={subject} className="splitflap-channel">
              <div className="splitflap-channel-head">
                <span className="splitflap-ch-code">{CHANNEL_CODES[subject]}</span>
                <Link
                  className="splitflap-ch-title"
                  to={`/knowledge?subject=${subject}`}
                  aria-label={`${mark.label}，共 ${rows.length} 个概念，稳定 ${stableCount} 个`}
                >
                  {mark.label}
                </Link>
                <span className="splitflap-ch-meta" aria-hidden="true">
                  {String(stableCount).padStart(2, '0')}/{String(rows.length).padStart(2, '0')}
                </span>
              </div>
              <div className="splitflap-ch-meter" aria-hidden="true">
                {STATE_ORDER.map((state) => {
                  const count = counts?.[state] ?? 0;
                  return count > 0 ? <span key={state} className={`is-${state}`} style={{ flexGrow: count }} /> : null;
                })}
              </div>
              <div className="splitflap-dot-bed" role="group" aria-label={`${mark.label}概念状态`}>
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
                        playSkinSound('tap', 'splitflap');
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
        <div className="splitflap-readout">
          <div className="splitflap-readout-copy">
            <span className="splitflap-readout-ch">
              {CHANNEL_CODES[activeRow.subject]} · {SUBJECT_MARKS[activeRow.subject].label}
            </span>
            <strong>{activeRow.name}</strong>
            <span className={`splitflap-readout-state is-${activeRow.state}`}>
              {STATE_LABELS[activeRow.state]}
            </span>
            {activePromotion && (
              <ConceptPromotionBadge promotion={activePromotion} pulsing={activePulsing} compact />
            )}
            <span className="splitflap-readout-nums">
              已练 {activeRow.attemptedQuestions}/{activeRow.questionCount} 题
              {activeRow.cardCount > 0 ? ` · 卡片 ${activeRow.cardCount}` : ''}
              {todaySet.has(activeRow.conceptId) ? ' · 今日涉及' : ''}
            </span>
          </div>
          <Link
            className="splitflap-readout-link"
            to={`/knowledge?subject=${activeRow.subject}&node=${encodeURIComponent(activeRow.conceptId)}`}
          >
            查看概念详情 →
          </Link>
        </div>
      )}

      <ul className="splitflap-dot-legend" aria-label="翻点状态图例">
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
    </aside>
  );
}
