import { SUBJECTS, type Subject } from '@408os/domain';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { describeConcept, STATE_LABELS, STATE_ORDER, SUBJECT_MARKS } from './concept-labels';
import { useConceptLighting } from './concept-lighting';
import { ConceptLightButton, ConceptLightDot, ConceptPromotionBadge } from './ConceptLightMark';

const VOLUME_LABELS: Record<Subject, string> = {
  'data-structures': '卷壹',
  'computer-organization': '卷贰',
  'operating-systems': '卷叁',
  'computer-networks': '卷肆',
};

interface AlmanacBookSpinesProps {
  concepts: readonly ConceptStateRow[];
  subjects: readonly SubjectStateCounts[];
  todayConceptIds: readonly string[];
}

export function AlmanacBookSpines({ concepts, subjects, todayConceptIds }: AlmanacBookSpinesProps) {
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
    <aside className="almanac-shelf" aria-labelledby="almanac-shelf-title">
      <div className="almanac-shelf-head">
        <h2 id="almanac-shelf-title">
          四科藏书脊 <span>（{concepts.length} 概念）</span>
        </h2>
        <Link to="/knowledge">概念寄存器 →</Link>
      </div>

      <div className="almanac-spines">
        {SUBJECTS.map((subject) => {
          const rows = conceptsBySubject.get(subject) ?? [];
          if (!rows.length) return null;
          const counts = countsBySubject.get(subject);
          const stableCount = counts?.stable ?? 0;
          const mark = SUBJECT_MARKS[subject];
          return (
            <article key={subject} className="almanac-spine">
              <span className="almanac-spine-vol">{VOLUME_LABELS[subject]}</span>
              <Link
                className="almanac-spine-title"
                to={`/knowledge?subject=${subject}`}
                aria-label={`${mark.label}，共 ${rows.length} 个概念，稳定 ${stableCount} 个`}
              >
                {mark.label}
              </Link>
              <span className="almanac-spine-meta" aria-hidden="true">
                {stableCount}/{rows.length}
              </span>
              <div className="almanac-spine-beads" role="group" aria-label={`${mark.label}概念状态`}>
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
                      onClick={() => setPinnedId((current) => (current === row.conceptId ? null : row.conceptId))}
                    />
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>

      {activeRow && (
        <div className="almanac-shelf-colophon">
          <div className="almanac-colophon-copy">
            <span className="almanac-colophon-vol">
              {VOLUME_LABELS[activeRow.subject]} · {SUBJECT_MARKS[activeRow.subject].label}
            </span>
            <strong>「{activeRow.name}」</strong>
            <span className={`almanac-colophon-state is-${activeRow.state}`}>
              {STATE_LABELS[activeRow.state]}
            </span>
            {activePromotion && (
              <ConceptPromotionBadge promotion={activePromotion} pulsing={activePulsing} compact />
            )}
            <span className="almanac-colophon-nums">
              已练 {activeRow.attemptedQuestions}/{activeRow.questionCount} 题
              {activeRow.cardCount > 0 ? ` · 卡片 ${activeRow.cardCount}` : ''}
              {todaySet.has(activeRow.conceptId) ? ' · 今日涉及' : ''}
            </span>
          </div>
          <Link
            className="almanac-colophon-link"
            to={`/knowledge?subject=${activeRow.subject}&node=${encodeURIComponent(activeRow.conceptId)}`}
          >
            披阅概念详情 →
          </Link>
        </div>
      )}

      <ul className="almanac-bead-legend" aria-label="书脊珠色图例">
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
