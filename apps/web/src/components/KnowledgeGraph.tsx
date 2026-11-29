import cytoscape, { type Core, type ElementDefinition, type StylesheetStyle } from 'cytoscape';
import { useEffect, useMemo, useRef } from 'react';
import type { KnowledgeForest, Subject } from '@408os/domain';
import type { ConceptState } from '../app/concept-register';
import { currentSkin, useSkin, type Skin } from './skin';

interface KnowledgeGraphProps {
  forest: KnowledgeForest;
  /** Concept states for leaf nodes; a leaf without an entry is drawn as not started. */
  states: ReadonlyMap<string, ConceptState>;
  subject: Subject;
  selectedId: string | null;
  onSelect: (knowledgePointId: string) => void;
}

/*
 * The graph always sits on the dark exhibit canvas, so it uses the night palette directly
 * (Cytoscape draws to <canvas> and cannot read CSS custom properties). Values mirror the
 * night tokens in styles/tokens.css. States are told apart by fill geometry and border style,
 * the same vocabulary as the concept register, never by hue alone.
 */
const NIGHT = {
  ink: '#D6D6D0',
  inkStrong: '#ECECE7',
  muted: '#A3A39C',
  paper: '#1E1E1C',
  paper2: '#262624',
  off: '#2C2C2A',
  lit: '#9EC22E',
  line: '#4A4A45',
} as const;

/*
 * Almanac obsidian-gold lacquer scroll palette (乌金河图长卷):
 * high-contrast warm ivory on deep walnut/lacquer ground, mud-gold prerequisite trails,
 * cinnabar active/practicing highlights, and malachite stable nodes.
 */
const ALMANAC_SCROLL = {
  ink: '#EFE5D6',
  inkStrong: '#FBF5EC',
  muted: '#C4B39D',
  paper: '#221B17',
  paper2: '#2B221C',
  off: '#1F1915',
  cinnabar: '#FF826E',
  cinnabarWash: '#341A16',
  gold: '#EBB94C',
  goldMuted: '#B68E45',
  malachite: '#5EE0A0',
  line: '#6E5A43',
} as const;

const GRAPH_FONT = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", system-ui, sans-serif';
const ALMANAC_GRAPH_SERIF = '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STZhongsong", Georgia, serif';

/*
 * Cytoscape sizes labels in graph units, so fitting a large subject would shrink them below
 * readable size. Labels are counter-scaled against the zoom so they stay at the design size
 * on screen; above 1x zoom they grow naturally.
 */
const LABEL_PX = 13;
const ROOT_LABEL_PX = 15;

function buildGraphStyles(skin: Skin, getZoom: () => number): StylesheetStyle[] {
  if (skin === 'almanac') {
    return [
      {
        selector: 'node',
        style: {
          width: 30,
          height: 30,
          shape: 'rectangle',
          'background-color': ALMANAC_SCROLL.off,
          'border-color': ALMANAC_SCROLL.muted,
          'border-width': 1.5,
          color: ALMANAC_SCROLL.ink,
          label: 'data(label)',
          'font-family': GRAPH_FONT,
          'font-size': () => LABEL_PX / Math.min(1, getZoom()),
          'font-weight': 600,
          'text-valign': 'bottom',
          'text-margin-y': 5,
          'text-wrap': 'wrap',
          'text-max-width': '96px',
        },
      },
      {
        selector: 'node[state = "practicing"]',
        style: {
          'background-color': ALMANAC_SCROLL.cinnabarWash,
          'border-color': ALMANAC_SCROLL.cinnabar,
          'border-width': 2,
          'border-style': 'dashed',
        },
      },
      {
        selector: 'node[state = "consolidating"]',
        style: {
          'border-color': ALMANAC_SCROLL.gold,
          'border-width': 2,
          'background-fill': 'linear-gradient',
          'background-gradient-direction': 'to-top',
          'background-gradient-stop-colors': [ALMANAC_SCROLL.gold, ALMANAC_SCROLL.gold, ALMANAC_SCROLL.paper, ALMANAC_SCROLL.paper],
          'background-gradient-stop-positions': ['0%', '50%', '50%', '100%'],
        },
      },
      {
        selector: 'node[state = "stable"]',
        style: {
          'background-color': ALMANAC_SCROLL.malachite,
          'border-color': ALMANAC_SCROLL.inkStrong,
          'border-width': 1.5,
        },
      },
      {
        selector: 'node[kind = "group"]',
        style: {
          width: 42,
          height: 26,
          'background-color': ALMANAC_SCROLL.paper2,
          'border-color': ALMANAC_SCROLL.goldMuted,
          'border-width': 1.5,
          color: '#E6CFA0',
        },
      },
      {
        selector: 'node[kind = "root"]',
        style: {
          width: 'label',
          height: 40,
          'padding-left': '16px',
          'padding-right': '16px',
          'background-color': ALMANAC_SCROLL.paper2,
          'border-color': ALMANAC_SCROLL.gold,
          'border-width': 2.2,
          color: ALMANAC_SCROLL.inkStrong,
          'font-family': ALMANAC_GRAPH_SERIF,
          'font-size': () => ROOT_LABEL_PX / Math.min(1, getZoom()),
          'font-weight': 700,
          'text-valign': 'center',
          'text-margin-y': 0,
          'text-max-width': '200px',
        },
      },
      {
        selector: 'node:selected',
        style: {
          'border-color': ALMANAC_SCROLL.cinnabar,
          'border-width': 3,
          'border-style': 'solid',
          'underlay-color': ALMANAC_SCROLL.cinnabar,
          'underlay-opacity': 0.24,
          'underlay-padding': 7,
        },
      },
      {
        selector: 'edge',
        style: {
          width: 1.25,
          'line-color': ALMANAC_SCROLL.line,
          'target-arrow-color': ALMANAC_SCROLL.goldMuted,
          'target-arrow-shape': 'triangle',
          'arrow-scale': 0.78,
          'curve-style': 'bezier',
        },
      },
      {
        selector: 'edge.is-ancestor-edge',
        style: {
          width: 2.2,
          'line-color': ALMANAC_SCROLL.gold,
          'target-arrow-color': ALMANAC_SCROLL.gold,
          'z-index': 6,
        },
      },
      {
        selector: 'edge.is-descendant-edge',
        style: {
          width: 2.2,
          'line-color': ALMANAC_SCROLL.cinnabar,
          'target-arrow-color': ALMANAC_SCROLL.cinnabar,
          'z-index': 7,
        },
      },
    ];
  }

  return [
    {
      selector: 'node',
      style: {
        width: 30,
        height: 30,
        shape: 'round-rectangle',
        'background-color': NIGHT.off,
        'border-color': NIGHT.muted,
        'border-width': 1.5,
        color: NIGHT.ink,
        label: 'data(label)',
        'font-family': GRAPH_FONT,
        'font-size': () => LABEL_PX / Math.min(1, getZoom()),
        'font-weight': 600,
        // Labels sit under the node on the canvas itself, so their contrast never depends on the fill.
        'text-valign': 'bottom',
        'text-margin-y': 5,
        'text-wrap': 'wrap',
        'text-max-width': '96px',
      },
    },
    { selector: 'node[state = "practicing"]', style: { 'background-color': NIGHT.paper, 'border-color': NIGHT.inkStrong, 'border-style': 'dashed' } },
    {
      selector: 'node[state = "consolidating"]',
      style: {
        'border-color': NIGHT.inkStrong,
        'background-fill': 'linear-gradient',
        'background-gradient-direction': 'to-top',
        'background-gradient-stop-colors': [NIGHT.lit, NIGHT.lit, NIGHT.paper, NIGHT.paper],
        'background-gradient-stop-positions': ['0%', '50%', '50%', '100%'],
      },
    },
    { selector: 'node[state = "stable"]', style: { 'background-color': NIGHT.lit, 'border-color': NIGHT.inkStrong } },
    {
      selector: 'node[kind = "group"]',
      style: { width: 40, height: 26, 'background-color': NIGHT.paper2, 'border-color': NIGHT.muted, color: NIGHT.muted },
    },
    {
      selector: 'node[kind = "root"]',
      style: {
        width: 'label',
        height: 40,
        'padding-left': '16px',
        'padding-right': '16px',
        'background-color': NIGHT.paper2,
        'border-color': NIGHT.inkStrong,
        color: NIGHT.inkStrong,
        'font-size': () => ROOT_LABEL_PX / Math.min(1, getZoom()),
        'font-weight': 700,
        'text-valign': 'center',
        'text-margin-y': 0,
        'text-max-width': '200px',
      },
    },
    {
      selector: 'node:selected',
      style: {
        'border-color': NIGHT.inkStrong,
        'border-width': 3,
        'border-style': 'solid',
        'underlay-color': NIGHT.inkStrong,
        'underlay-opacity': 0.18,
        'underlay-padding': 6,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 1.25,
        'line-color': NIGHT.line,
        'target-arrow-color': NIGHT.line,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 0.8,
        'curve-style': 'bezier',
      },
    },
  ];
}

export function KnowledgeGraph({ forest, states, subject, selectedId, onSelect }: KnowledgeGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Core | null>(null);
  const skin = useSkin();

  const graphData = useMemo(() => {
    const subjectNodes = forest.nodes.filter((node) => node.point.subject === subject);
    const subjectNodeById = new Map(subjectNodes.map((node) => [node.point.id, node]));
    const included = new Set(subjectNodes.map((node) => node.point.id));
    const elements: ElementDefinition[] = [];
    const depthById = new Map<string, number>();
    const depthOf = (id: string): number => {
      const existing = depthById.get(id);
      if (existing !== undefined) return existing;
      const parentId = subjectNodeById.get(id)?.point.parentId;
      const depth = parentId && included.has(parentId) ? depthOf(parentId) + 1 : 0;
      depthById.set(id, depth);
      return depth;
    };

    // Radial tree: leaves take evenly spaced angular slots in tree order, each parent sits at the
    // angular centre of its children, and depth sets the ring. Siblings therefore never share a spot,
    // unlike a concentric layout, whose 2π sweep puts the first and last node of a ring together.
    const childrenOf = (id: string) => (subjectNodeById.get(id)?.childIds ?? []).filter((childId) => included.has(childId));
    const roots = subjectNodes.filter((node) => depthOf(node.point.id) === 0).map((node) => node.point.id);
    const leafOrder: string[] = [];
    const collect = (id: string) => {
      const children = childrenOf(id);
      if (!children.length) leafOrder.push(id);
      children.forEach(collect);
    };
    roots.forEach(collect);
    const slots = Math.max(leafOrder.length, 1);
    const angleById = new Map<string, number>();
    leafOrder.forEach((id, index) => angleById.set(id, -Math.PI / 2 + (index * 2 * Math.PI) / slots));
    const angleOf = (id: string): number => {
      const known = angleById.get(id);
      if (known !== undefined) return known;
      const childAngles = childrenOf(id).map(angleOf);
      const angle = childAngles.length ? childAngles.reduce((sum, value) => sum + value, 0) / childAngles.length : -Math.PI / 2;
      angleById.set(id, angle);
      return angle;
    };
    // Ring spacing grows with the leaf count so neighbouring labels keep about 70 units apart.
    const leafRadius = Math.max(220, (slots * 70) / (2 * Math.PI));
    const maxDepth = Math.max(1, ...subjectNodes.map((node) => depthOf(node.point.id)));
    const positionOf = (id: string) => {
      const depth = depthOf(id);
      if (depth === 0) return { x: 0, y: 0 };
      const radius = (leafRadius * depth) / maxDepth;
      const angle = angleOf(id);
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    };

    for (const node of subjectNodes) {
      const questionLabel = node.questionIds.length === 1
        ? `Q${node.questionIds[0]!.slice(-2)}`
        : `${node.questionIds.length} 题`;
      elements.push({
        position: positionOf(node.point.id),
        data: {
          id: node.point.id,
          label: node.point.parentId ? questionLabel : node.point.name,
          kind: !node.point.parentId ? 'root' : node.childIds.length ? 'group' : 'leaf',
          state: node.childIds.length ? 'none' : states.get(node.point.id) ?? 'unstarted',
          depth: depthOf(node.point.id),
        },
      });
      if (node.point.parentId && included.has(node.point.parentId)) {
        elements.push({
          data: {
            id: `${node.point.parentId}->${node.point.id}`,
            source: node.point.parentId,
            target: node.point.id,
          },
        });
      }
    }
    return elements;
  }, [forest, states, subject]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const graph = cytoscape({
      container,
      elements: graphData,
      minZoom: 0.45,
      maxZoom: 2.4,
      wheelSensitivity: 0.18,
      style: buildGraphStyles(currentSkin(), () => graphRef.current?.zoom() ?? 1),
      layout: { name: 'preset', fit: true, padding: 32 },
    });

    graph.on('tap', 'node', (event) => onSelect(event.target.id()));
    let zoomBucket = graph.zoom();
    graph.on('zoom', () => {
      // Re-evaluate the label mappers only when the zoom has moved enough to matter.
      if (Math.abs(graph.zoom() - zoomBucket) / zoomBucket < 0.04) return;
      zoomBucket = graph.zoom();
      graph.style().update();
    });
    const observer = new ResizeObserver(() => {
      graph.resize();
      graph.fit(undefined, 32);
      zoomBucket = graph.zoom();
      graph.style().update();
    });
    observer.observe(container);
    graphRef.current = graph;
    return () => {
      observer.disconnect();
      graph.destroy();
      graphRef.current = null;
    };
  }, [graphData, onSelect, subject]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.style(buildGraphStyles(skin, () => graphRef.current?.zoom() ?? 1));
    graph.style().update();
  }, [skin]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.$(':selected').unselect();
    graph.edges().removeClass('is-ancestor-edge is-descendant-edge');
    if (!selectedId) return;
    const target = graph.getElementById(selectedId);
    if (target.nonempty()) {
      target.select();
      // Mark ancestor trail (mud-gold) and descendant connections (cinnabar) for Almanac scroll styling.
      target.predecessors('edge').addClass('is-ancestor-edge');
      target.outgoers('edge').addClass('is-descendant-edge');
      // Keep the whole subject in view; only pan when the selection is outside the visible area.
      const box = target.renderedBoundingBox({ includeLabels: true });
      const margin = 24;
      const outside = box.x1 < margin || box.y1 < margin || box.x2 > graph.width() - margin || box.y2 > graph.height() - margin;
      if (outside) graph.animate({ center: { eles: target }, duration: 180 });
    }
  }, [selectedId, graphData]);

  return (
    <div
      ref={containerRef}
      className="knowledge-graph-canvas"
      role="img"
      aria-label="当前科目的知识点与题目证据关系图"
    />
  );
}
