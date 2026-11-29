import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConceptState } from '../app/concept-register';
import {
  clearSurfacePromotions,
  consumeSurfacePromotions,
  detectConceptPromotions,
  formatConceptPromotion,
  getConceptLightingSnapshot,
  isConceptPromoted,
  resetConceptLighting,
  syncConceptStates,
} from './concept-lighting';

function makeConcept(conceptId: string, state: ConceptState, name = `概念 ${conceptId}`) {
  return { conceptId, name, state };
}

describe('concept-lighting promotion detection and per-surface consumption', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetConceptLighting();
  });

  afterEach(() => {
    resetConceptLighting();
    vi.useRealTimers();
  });

  it('detects only upward state promotions and formats transition labels', () => {
    expect(isConceptPromoted('unstarted', 'practicing')).toBe(true);
    expect(isConceptPromoted('practicing', 'consolidating')).toBe(true);
    expect(isConceptPromoted('consolidating', 'stable')).toBe(true);
    expect(isConceptPromoted('unstarted', 'stable')).toBe(true);
    expect(isConceptPromoted('practicing', 'practicing')).toBe(false);
    expect(isConceptPromoted('stable', 'consolidating')).toBe(false);

    const previous = new Map<string, ConceptState>([
      ['ds.queue', 'unstarted'],
      ['os.disk', 'consolidating'],
      ['cn.tcp', 'stable'],
      ['co.cache', 'practicing'],
    ]);
    const current = [
      makeConcept('ds.queue', 'practicing', '队列与循环队列'),
      makeConcept('os.disk', 'stable', '磁盘调度'),
      makeConcept('cn.tcp', 'practicing', 'TCP 拥塞控制'),
      makeConcept('co.cache', 'practicing', 'Cache 映射'),
      makeConcept('ds.new', 'practicing', '新增概念'),
    ];

    const promotions = detectConceptPromotions(previous, current);
    expect(promotions).toEqual([
      { conceptId: 'ds.queue', name: '队列与循环队列', from: 'unstarted', to: 'practicing' },
      { conceptId: 'os.disk', name: '磁盘调度', from: 'consolidating', to: 'stable' },
    ]);
    expect(formatConceptPromotion(promotions[0]!)).toBe('未开始 → 练习中');
    expect(formatConceptPromotion(promotions[1]!)).toBe('待巩固 → 稳定');
  });

  it('suppresses initial baseline hydration and queues promotions independently per surface', () => {
    // First observation seeds baseline with no promotions.
    expect(syncConceptStates([
      makeConcept('ds.queue', 'unstarted', '队列与循环队列'),
      makeConcept('os.disk', 'consolidating', '磁盘调度'),
    ])).toEqual([]);

    // Next observation promotes ds.queue -> practicing.
    const detected = syncConceptStates([
      makeConcept('ds.queue', 'practicing', '队列与循环队列'),
      makeConcept('os.disk', 'consolidating', '磁盘调度'),
    ]);
    expect(detected).toHaveLength(1);
    expect(detected[0]?.conceptId).toBe('ds.queue');

    // Practice surface consumes it and pulses for 1200ms, then settles into recent-only.
    const practiceConsumed = consumeSurfacePromotions('practice', new Set(['ds.queue']), 1_200);
    expect(practiceConsumed).toHaveLength(1);
    expect(getConceptLightingSnapshot('practice').pulsing.has('ds.queue')).toBe(true);
    expect(getConceptLightingSnapshot('practice').recent.has('ds.queue')).toBe(true);

    vi.advanceTimersByTime(1_250);
    expect(getConceptLightingSnapshot('practice').pulsing.size).toBe(0);
    expect(getConceptLightingSnapshot('practice').recent.has('ds.queue')).toBe(true);

    // Register and spines surfaces still have the pending promotion queued for when visited.
    expect(consumeSurfacePromotions('register')).toHaveLength(1);
    expect(getConceptLightingSnapshot('register').pulsing.has('ds.queue')).toBe(true);
    expect(consumeSurfacePromotions('spines')).toHaveLength(1);
    expect(getConceptLightingSnapshot('spines').pulsing.has('ds.queue')).toBe(true);

    // A second consume on register does not re-fire.
    expect(consumeSurfacePromotions('register')).toEqual([]);
  });

  it('drops stale pending promotions if the concept regresses before consumption', () => {
    syncConceptStates([makeConcept('ds.queue', 'unstarted', '队列')]);
    syncConceptStates([makeConcept('ds.queue', 'consolidating', '队列')]);
    // Regression before register surface reads it
    syncConceptStates([makeConcept('ds.queue', 'practicing', '队列')]);

    expect(consumeSurfacePromotions('register')).toEqual([]);
    clearSurfacePromotions('practice');
    expect(getConceptLightingSnapshot('practice').recent.size).toBe(0);
  });
});
