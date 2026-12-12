'use client';

import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import ForceGraph2D, {
  type ForceGraphMethods,
  type LinkObject,
  type NodeObject,
} from 'react-force-graph-2d';
import type { SnaEdge, SnaNode } from '@/lib/analytics';

export interface ForceGraphHandle {
  zoomToFit: () => void;
  focusNode: (nodeId: string) => void;
  exportPng: (filename: string) => boolean;
}

interface ForceGraphCanvasProps {
  nodes: SnaNode[];
  edges: SnaEdge[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  clusterColors: Record<SnaNode['cluster'], string>;
  graphRef?: React.Ref<ForceGraphHandle>;
}

type GraphNode = NodeObject<SnaNode & { val: number }>;
type GraphLink = LinkObject<SnaNode & { val: number }, SnaEdge>;

function getEndpointId(endpoint: unknown): string | undefined {
  if (typeof endpoint === 'string' || typeof endpoint === 'number') {
    return String(endpoint);
  }
  if (endpoint && typeof endpoint === 'object' && 'id' in endpoint) {
    const idVal = (endpoint as { id?: string | number }).id;
    return idVal !== undefined ? String(idVal) : undefined;
  }
  return undefined;
}

export default function ForceGraphCanvas({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  clusterColors,
  graphRef,
}: ForceGraphCanvasProps) {
  const fgRef = useRef<ForceGraphMethods<SnaNode & { val: number }, SnaEdge> | undefined>(undefined);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 760, height: 520 });

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100) {
        setSize({ width: Math.floor(rect.width), height: 520 });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const graphData = useMemo(() => {
    const gNodes: GraphNode[] = nodes.map((n) => {
      const score = n.inDegree * 3 + n.mentionCount;
      return {
        ...n,
        val: Math.max(1.5, 1 + Math.sqrt(score) * 1.4),
      };
    });
    const gLinks: GraphLink[] = edges.map((e) => ({
      ...e,
      source: e.source,
      target: e.target,
    }));
    return { nodes: gNodes, links: gLinks };
  }, [nodes, edges]);

  useImperativeHandle(
    graphRef,
    () => ({
      zoomToFit: () => {
        fgRef.current?.zoomToFit(400, 48);
      },
      focusNode: (nodeId: string) => {
        const target = graphData.nodes.find((n) => n.id === nodeId);
        if (target && typeof target.x === 'number' && typeof target.y === 'number') {
          fgRef.current?.centerAt(target.x, target.y, 450);
          fgRef.current?.zoom(2.4, 450);
        }
      },
      exportPng: (filename: string) => {
        const canvas = wrapperRef.current?.querySelector('canvas');
        if (!canvas) return false;
        const offscreen = document.createElement('canvas');
        offscreen.width = canvas.width;
        offscreen.height = canvas.height;
        const ctx = offscreen.getContext('2d');
        if (!ctx) return false;
        ctx.fillStyle = '#050914';
        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        ctx.drawImage(canvas, 0, 0);
        const link = document.createElement('a');
        link.href = offscreen.toDataURL('image/png');
        link.download = filename;
        link.click();
        return true;
      },
    }),
    [graphData.nodes]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fgRef.current?.zoomToFit(400, 45);
    }, 450);
    return () => clearTimeout(timer);
  }, [nodes.length, edges.length]);

  return (
    <div
      ref={wrapperRef}
      className="h-[520px] w-full overflow-hidden rounded-xl border border-slate-800/80 bg-[#050914]"
    >
      <ForceGraph2D
        ref={fgRef}
        width={size.width}
        height={size.height}
        backgroundColor="#050914"
        graphData={graphData}
        nodeId="id"
        nodeRelSize={5}
        nodeVal={(n) => n.val}
        nodeLabel={(n) => `${n.label} (${n.authorName}) • In-Degree: ${n.inDegree} • Mentions: ${n.mentionCount}`}
        linkWidth={(l) => Math.min(4, 0.8 + (l.weight || 1) * 0.35)}
        linkDirectionalArrowLength={3.5}
        linkDirectionalArrowRelPos={1}
        linkLineDash={(l) => (l.type === 'mention' ? [4, 3] : null)}
        linkColor={(l) => {
          const srcId = getEndpointId(l.source);
          const tgtId = getEndpointId(l.target);
          if (selectedNodeId && (srcId === selectedNodeId || tgtId === selectedNodeId)) {
            return '#38bdf8';
          }
          const s = srcId ? nodeMap.get(srcId) : undefined;
          const t = tgtId ? nodeMap.get(tgtId) : undefined;
          if (s?.isBotSuspected && t?.isBotSuspected) {
            return 'rgba(239, 68, 68, 0.72)';
          }
          return 'rgba(148, 163, 184, 0.32)';
        }}
        onNodeClick={(node) => {
          if (node.id !== undefined) {
            onSelectNode(String(node.id));
          }
        }}
        nodeCanvasObject={(node, ctx, globalScale) => {
          const x = node.x ?? 0;
          const y = node.y ?? 0;
          const score = (node.inDegree || 0) * 3 + (node.mentionCount || 0);
          const radius = Math.min(20, Math.max(4.5, 4 + Math.sqrt(score) * 2.1));
          const isSelected = selectedNodeId === node.id;
          const fill = clusterColors[node.cluster] || '#eab308';

          if (isSelected) {
            ctx.beginPath();
            ctx.arc(x, y, radius + 3.5, 0, 2 * Math.PI, false);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 / globalScale;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, 2 * Math.PI, false);
          ctx.fillStyle = fill;
          ctx.fill();

          if (globalScale >= 0.75 || isSelected || score >= 4) {
            const label = node.label || `@${node.id}`;
            const fontSize = Math.max(3.5, Math.min(11, 10 / Math.sqrt(globalScale)));
            ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(226, 232, 240, 0.9)';
            ctx.fillText(label, x, y + radius + 2.5);
          }
        }}
        nodePointerAreaPaint={(node, color, ctx) => {
          const x = node.x ?? 0;
          const y = node.y ?? 0;
          const score = (node.inDegree || 0) * 3 + (node.mentionCount || 0);
          const radius = Math.min(22, Math.max(6, 5 + Math.sqrt(score) * 2.2));
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, 2 * Math.PI, false);
          ctx.fill();
        }}
        cooldownTicks={90}
      />
    </div>
  );
}
