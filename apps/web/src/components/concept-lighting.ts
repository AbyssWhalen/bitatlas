import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { ConceptState, ConceptStateRow } from '../app/concept-register';
import { STATE_LABELS } from './concept-labels';

export const CONCEPT_STATE_RANK: Record<ConceptState, number> = {
  unstarted: 0,
  practicing: 1,
  consolidating: 2,
  stable: 3,
};

export type ConceptLightingSurface = 'practice' | 'register' | 'spines';

export interface ConceptPromotion {
  conceptId: string;
  name: string;
  from: ConceptState;
  to: ConceptState;
}

export interface ConceptLightingSnapshot {
  pulsing: ReadonlyMap<string, ConceptPromotion>;
  recent: ReadonlyMap<string, ConceptPromotion>;
}

const SURFACES: readonly ConceptLightingSurface[] = ['practice', 'register', 'spines'];
const PROMOTION_PENDING_TTL_MS = 10 * 60 * 1_000;
const DEFAULT_PULSE_DURATION_MS = 1_200;

export function isConceptPromoted(from: ConceptState, to: ConceptState): boolean {
  return CONCEPT_STATE_RANK[to] > CONCEPT_STATE_RANK[from];
}

export function formatConceptPromotion(promotion: Pick<ConceptPromotion, 'from' | 'to'>): string {
  return `${STATE_LABELS[promotion.from]} → ${STATE_LABELS[promotion.to]}`;
}

export function detectConceptPromotions(
  previous: ReadonlyMap<string, ConceptState>,
  current: readonly Pick<ConceptStateRow, 'conceptId' | 'name' | 'state'>[],
): ConceptPromotion[] {
  const promotions: ConceptPromotion[] = [];
  for (const row of current) {
    const prev = previous.get(row.conceptId);
    if (!prev) continue;
    if (isConceptPromoted(prev, row.state)) {
      promotions.push({
        conceptId: row.conceptId,
        name: row.name,
        from: prev,
        to: row.state,
      });
    }
  }
  return promotions;
}

interface PendingEntry {
  promotion: ConceptPromotion;
  recordedAt: number;
}

interface SurfaceStore {
  pending: Map<string, PendingEntry>;
  pulsing: Map<string, ConceptPromotion>;
  recent: Map<string, ConceptPromotion>;
  timer: ReturnType<typeof setTimeout> | null;
  snapshot: ConceptLightingSnapshot;
  listeners: Set<() => void>;
}

const EMPTY_MAP: ReadonlyMap<string, ConceptPromotion> = new Map();
const EMPTY_SNAPSHOT: ConceptLightingSnapshot = {
  pulsing: EMPTY_MAP,
  recent: EMPTY_MAP,
};

function createSurfaceStore(): SurfaceStore {
  return {
    pending: new Map(),
    pulsing: new Map(),
    recent: new Map(),
    timer: null,
    snapshot: EMPTY_SNAPSHOT,
    listeners: new Set(),
  };
}

let lastKnownStates = new Map<string, ConceptState>();
const surfaceStores: Record<ConceptLightingSurface, SurfaceStore> = {
  practice: createSurfaceStore(),
  register: createSurfaceStore(),
  spines: createSurfaceStore(),
};

function emitSurface(surface: ConceptLightingSurface) {
  const store = surfaceStores[surface];
  store.snapshot = store.pulsing.size === 0 && store.recent.size === 0
    ? EMPTY_SNAPSHOT
    : {
      pulsing: new Map(store.pulsing),
      recent: new Map(store.recent),
    };
  for (const listener of store.listeners) listener();
}

function pruneExpiredPending(store: SurfaceStore, now: number) {
  for (const [conceptId, entry] of store.pending) {
    if (now - entry.recordedAt > PROMOTION_PENDING_TTL_MS) {
      store.pending.delete(conceptId);
    }
  }
}

/**
 * Observes a fresh concept register snapshot. On first non-empty observation it seeds
 * the baseline without firing promotions; afterwards any upward rank transition is
 * queued for every surface (practice, register, spines) to consume once.
 */
export function syncConceptStates(
  concepts: readonly Pick<ConceptStateRow, 'conceptId' | 'name' | 'state'>[],
  now = Date.now(),
): ConceptPromotion[] {
  if (!concepts.length) return [];

  if (lastKnownStates.size === 0) {
    lastKnownStates = new Map(concepts.map((row) => [row.conceptId, row.state]));
    return [];
  }

  const promotions = detectConceptPromotions(lastKnownStates, concepts);
  const currentById = new Map(concepts.map((row) => [row.conceptId, row.state]));

  // Keep baseline synchronized with current states (including regressions/new concepts).
  for (const row of concepts) {
    lastKnownStates.set(row.conceptId, row.state);
  }

  // If a concept regressed after a pending promotion, drop the stale pending promotion.
  for (const surface of SURFACES) {
    const store = surfaceStores[surface];
    pruneExpiredPending(store, now);
    for (const [conceptId, entry] of store.pending) {
      const currentState = currentById.get(conceptId);
      if (!currentState || CONCEPT_STATE_RANK[currentState] < CONCEPT_STATE_RANK[entry.promotion.to]) {
        store.pending.delete(conceptId);
      }
    }
    let changed = false;
    for (const [conceptId, entry] of store.recent) {
      const currentState = currentById.get(conceptId);
      if (!currentState || CONCEPT_STATE_RANK[currentState] < CONCEPT_STATE_RANK[entry.to]) {
        store.recent.delete(conceptId);
        store.pulsing.delete(conceptId);
        changed = true;
      }
    }
    if (changed) emitSurface(surface);
  }

  if (!promotions.length) return [];

  for (const surface of SURFACES) {
    const store = surfaceStores[surface];
    for (const promotion of promotions) {
      const existing = store.pending.get(promotion.conceptId)?.promotion;
      store.pending.set(promotion.conceptId, {
        promotion: existing
          ? { ...promotion, from: existing.from }
          : promotion,
        recordedAt: now,
      });
    }
  }

  return promotions;
}

export function consumeSurfacePromotions(
  surface: ConceptLightingSurface,
  allowedIds?: ReadonlySet<string> | null,
  pulseDurationMs = DEFAULT_PULSE_DURATION_MS,
  now = Date.now(),
): ConceptPromotion[] {
  const store = surfaceStores[surface];
  pruneExpiredPending(store, now);
  if (store.pending.size === 0) return [];

  const consumed: ConceptPromotion[] = [];
  for (const [conceptId, entry] of [...store.pending.entries()]) {
    if (allowedIds && !allowedIds.has(conceptId)) continue;
    store.pending.delete(conceptId);
    store.recent.set(conceptId, entry.promotion);
    store.pulsing.set(conceptId, entry.promotion);
    consumed.push(entry.promotion);
  }

  if (!consumed.length) return [];

  if (store.timer !== null) {
    clearTimeout(store.timer);
    store.timer = null;
  }
  emitSurface(surface);

  store.timer = setTimeout(() => {
    store.timer = null;
    if (store.pulsing.size > 0) {
      store.pulsing.clear();
      emitSurface(surface);
    }
  }, pulseDurationMs);

  return consumed;
}

export function clearSurfacePromotions(surface: ConceptLightingSurface): void {
  const store = surfaceStores[surface];
  if (store.timer !== null) {
    clearTimeout(store.timer);
    store.timer = null;
  }
  if (store.pulsing.size > 0 || store.recent.size > 0) {
    store.pulsing.clear();
    store.recent.clear();
    emitSurface(surface);
  }
}

export function subscribeConceptLighting(surface: ConceptLightingSurface, listener: () => void): () => void {
  const store = surfaceStores[surface];
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
    if (store.listeners.size === 0) {
      clearSurfacePromotions(surface);
    }
  };
}

export function getConceptLightingSnapshot(surface: ConceptLightingSurface): ConceptLightingSnapshot {
  return surfaceStores[surface].snapshot;
}

export function resetConceptLighting(): void {
  lastKnownStates = new Map();
  for (const surface of SURFACES) {
    const store = surfaceStores[surface];
    if (store.timer !== null) {
      clearTimeout(store.timer);
      store.timer = null;
    }
    store.pending.clear();
    store.pulsing.clear();
    store.recent.clear();
    store.snapshot = EMPTY_SNAPSHOT;
    for (const listener of store.listeners) listener();
  }
}

/**
 * Passively tracks concept states (for example on PracticePage before a question is
 * submitted) without consuming any surface's lighting animation.
 */
export function useConceptLightingObserver(
  concepts: readonly Pick<ConceptStateRow, 'conceptId' | 'name' | 'state'>[],
): void {
  useEffect(() => {
    if (!concepts.length) return;
    syncConceptStates(concepts);
  }, [concepts]);
}

export interface UseConceptLightingOptions {
  /** Resets steady promotion pills when switching context (e.g., moving to another question). */
  scopeKey?: string;
  /** Optional subset of concept IDs this view is responsible for consuming. */
  filterIds?: readonly string[];
  pulseDurationMs?: number;
}

/**
 * Observes concept register changes and consumes pending level-up promotions for a
 * given UI surface. Multiple components sharing the same surface (such as ConceptRegister
 * and KnowledgePage's detail panel) automatically see the same active promotions.
 */
export function useConceptLighting(
  concepts: readonly Pick<ConceptStateRow, 'conceptId' | 'name' | 'state'>[],
  surface: ConceptLightingSurface,
  options: UseConceptLightingOptions = {},
): ConceptLightingSnapshot {
  const { scopeKey, filterIds, pulseDurationMs = DEFAULT_PULSE_DURATION_MS } = options;
  const subscribe = useMemo(
    () => (listener: () => void) => subscribeConceptLighting(surface, listener),
    [surface],
  );
  const getSnapshot = useMemo(
    () => () => getConceptLightingSnapshot(surface),
    [surface],
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  const previousScopeRef = useRef(scopeKey);
  useEffect(() => {
    if (previousScopeRef.current !== scopeKey) {
      previousScopeRef.current = scopeKey;
      clearSurfacePromotions(surface);
    }
  }, [scopeKey, surface]);

  useEffect(() => {
    if (!concepts.length) return;
    syncConceptStates(concepts);
    const allowed = filterIds ? new Set(filterIds) : null;
    consumeSurfacePromotions(surface, allowed, pulseDurationMs);
  }, [concepts, filterIds, scopeKey, surface, pulseDurationMs]);

  return snapshot;
}
