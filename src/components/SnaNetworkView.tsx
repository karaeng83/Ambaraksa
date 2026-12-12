'use client';

import React, { useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertCircle,
  Bot,
  Download,
  GitBranch,
  Info,
  Maximize2,
  MessageSquare,
  Network as NetworkIcon,
  Radio,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { useDashboard } from '@/context/DashboardContext';
import {
  PLATFORM_META,
  buildSnaGraph,
  formatCompactNumber,
  limitSnaGraph,
  type SnaNode,
} from '@/lib/analytics';
import type { InteractionType } from '@/types/database';
import type { ForceGraphHandle } from './ForceGraphCanvas';

const DynamicForceGraph = dynamic(() => import('./ForceGraphCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] w-full items-center justify-center rounded-xl border border-slate-800/80 bg-[#050914] text-xs text-slate-400">
      Memuat kanvas jaringan interaktif react-force-graph-2d...
    </div>
  ),
});

const CLUSTER_COLORS: Record<
  SnaNode['cluster'],
  { fill: string; label: string; badgeClass: string }
> = {
  pro: {
    fill: '#3b82f6',
    label: 'Klaster Pro / Informatif',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  contra: {
    fill: '#ef4444',
    label: 'Klaster Kontra / Kritis',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
  media_neutral: {
    fill: '#eab308',
    label: 'Media / Netral',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
};

export function SnaNetworkView() {
  const { projectMentions, projectInteractions, showToast } = useDashboard();
  const [edgeFilter, setEdgeFilter] = useState<InteractionType | 'all'>('all');
  const [maxNodes, setMaxNodes] = useState<number>(150);
  const [nodeSearch, setNodeSearch] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const graphHandleRef = useRef<ForceGraphHandle | null>(null);

  const filteredInteractions = useMemo(() => {
    if (edgeFilter === 'all') return projectInteractions;
    return projectInteractions.filter((it) => it.interaction_type === edgeFilter);
  }, [projectInteractions, edgeFilter]);

  const fullGraph = useMemo(
    () => buildSnaGraph(projectMentions, filteredInteractions),
    [projectMentions, filteredInteractions]
  );

  const { nodes, edges } = useMemo(
    () => limitSnaGraph(fullGraph.nodes, fullGraph.edges, maxNodes),
    [fullGraph, maxNodes]
  );

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : nodes[0] ?? null),
    [nodeMap, selectedNodeId, nodes]
  );

  const selectedNodeNeighbors = useMemo(() => {
    if (!selectedNode) return [];
    const agg = new Map<string, { peer: string; weight: number; types: Set<string> }>();
    for (const e of edges) {
      if (e.source === selectedNode.id || e.target === selectedNode.id) {
        const peer = e.source === selectedNode.id ? e.target : e.source;
        const cur = agg.get(peer) || { peer, weight: 0, types: new Set<string>() };
        cur.weight += e.weight;
        cur.types.add(e.type);
        agg.set(peer, cur);
      }
    }
    return Array.from(agg.values()).sort((a, b) => b.weight - a.weight);
  }, [edges, selectedNode]);

  const buzzerEdgesCount = useMemo(
    () =>
      edges.filter((e) => {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        return s?.isBotSuspected && t?.isBotSuspected;
      }).length,
    [edges, nodeMap]
  );

  const clusterColorMap = useMemo(
    () => ({
      pro: CLUSTER_COLORS.pro.fill,
      contra: CLUSTER_COLORS.contra.fill,
      media_neutral: CLUSTER_COLORS.media_neutral.fill,
    }),
    []
  );

  const handleSearchActor = (e: React.FormEvent) => {
    e.preventDefault();
    const query = nodeSearch.trim().replace(/^@/, '').toLowerCase();
    if (!query) return;
    const match = nodes.find(
      (n) => n.id.toLowerCase().includes(query) || n.authorName.toLowerCase().includes(query)
    );
    if (!match) {
      showToast(`Aktor "@${query}" tidak ditemukan di ${nodes.length} node aktif.`);
      return;
    }
    setSelectedNodeId(match.id);
    graphHandleRef.current?.focusNode(match.id);
  };

  const handleZoomToFit = () => {
    graphHandleRef.current?.zoomToFit();
  };

  const handleExportPng = () => {
    const ok = graphHandleRef.current?.exportPng(`ambaraksa-sna-top${nodes.length}.png`);
    if (ok) {
      showToast('Graf jaringan SNA berhasil diekspor sebagai PNG.');
    }
  };

  const focusNodeFromList = (actorId: string) => {
    setSelectedNodeId(actorId);
    graphHandleRef.current?.focusNode(actorId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
            <NetworkIcon className="h-6 w-6 text-sky-500" />
            Network Map (SNA View — Drone Emprit Style)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Graf interaktif <code>react-force-graph-2d</code>: ukuran node sesuai In-Degree
            Centrality &amp; mention, warna otomatis per klaster sentimen.
          </p>
        </div>

        {/* Interaction Filter */}
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0f172a]">
          {(['all', 'repost', 'reply', 'mention'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setEdgeFilter(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                edgeFilter === t
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {t === 'all' ? 'Semua Interaksi' : t}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Graph Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
        {/* Slider Top 50 - Top 500 Nodes */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <SlidersHorizontal className="h-4 w-4 text-sky-500" />
            <span>Maksimal Node:</span>
            <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-500">
              Top {maxNodes}
            </span>
          </div>
          <input
            type="range"
            aria-label="Slider jumlah maksimal node"
            min={50}
            max={500}
            step={25}
            value={maxNodes}
            onChange={(e) => setMaxNodes(Number(e.target.value))}
            className="w-40 accent-sky-500 cursor-pointer"
          />
          <span className="text-[11px] text-slate-400">
            Menampilkan {nodes.length} dari {fullGraph.nodes.length} aktor
          </span>
        </div>

        {/* Search Actor + Zoom to Fit + Export PNG */}
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearchActor} className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={nodeSearch}
              onChange={(e) => setNodeSearch(e.target.value)}
              placeholder="Cari @username di graf..."
              className="w-48 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="ml-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 cursor-pointer"
            >
              Fokus
            </button>
          </form>

          <button
            onClick={handleZoomToFit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 text-sky-500" />
            Zoom to Fit
          </button>

          <button
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-400 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Graph as PNG
          </button>
        </div>
      </div>

      {/* SNA Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Aktor Terrender</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {nodes.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Relasi (Edges)</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {edges.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Top In-Degree Hub</div>
          <div className="mt-1 truncate text-lg font-bold text-sky-500">
            {nodes[0] ? nodes[0].label : '-'}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Klaster Koordinasi Buzzer</div>
          <div className="mt-1 flex items-center gap-2 text-lg font-bold text-rose-500">
            <ShieldAlert className="h-4 w-4" />
            {buzzerEdgesCount} tautan internal
          </div>
        </div>
      </div>

      {/* ForceGraph2D Canvas + Right Panel Detail Aktor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 p-4 dark:border-slate-800 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
              {Object.entries(CLUSTER_COLORS).map(([key, meta]) => (
                <span key={key} className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: meta.fill }}
                  />
                  {meta.label}
                </span>
              ))}
            </div>
            <span className="text-[11px] text-slate-400">
              Scroll untuk zoom • Drag node/kanvas • Klik node untuk detail
            </span>
          </div>

          <DynamicForceGraph
            graphRef={graphHandleRef}
            nodes={nodes}
            edges={edges}
            selectedNodeId={selectedNode?.id ?? null}
            onSelectNode={(id) => setSelectedNodeId(id)}
            clusterColors={clusterColorMap}
          />

          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            <Info className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            Ukuran simpul membesar sesuai In-Degree Centrality &amp; jumlah mention. Garis merah
            menunjukkan interaksi antar-akun terindikasi buzzer.
          </p>
        </div>

        {/* Panel Detail Aktor */}
        <div className="space-y-4 xl:col-span-4">
          {selectedNode ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      CLUSTER_COLORS[selectedNode.cluster].badgeClass
                    }`}
                  >
                    {selectedNode.isBotSuspected ? (
                      <Bot className="h-3 w-3" />
                    ) : selectedNode.role === 'media' ? (
                      <Radio className="h-3 w-3" />
                    ) : (
                      <UserCheck className="h-3 w-3" />
                    )}
                    {CLUSTER_COLORS[selectedNode.cluster].label}
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                    {selectedNode.label}
                  </h3>
                  <div className="text-xs text-slate-400">{selectedNode.authorName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Followers</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {formatCompactNumber(selectedNode.followers)}
                  </div>
                </div>
              </div>

              {/* Centrality Metrics */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <div className="text-[10px] text-slate-400">In-Degree</div>
                  <div className="text-base font-bold text-sky-500">{selectedNode.inDegree}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <div className="text-[10px] text-slate-400">Out-Degree</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedNode.outDegree}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <div className="text-[10px] text-slate-400">Centrality</div>
                  <div className="text-base font-bold text-indigo-400">
                    {selectedNode.weightedDegree}
                  </div>
                </div>
              </div>

              {/* Most Frequent Interacting Accounts */}
              <div className="mt-4">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <GitBranch className="h-3.5 w-3.5" />
                  Akun Paling Sering Berinteraksi ({selectedNodeNeighbors.length})
                </h4>
                {selectedNodeNeighbors.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-800">
                    Belum ada relasi interaksi tercatat pada filter aktif.
                  </div>
                ) : (
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {selectedNodeNeighbors.slice(0, 6).map((nb) => (
                      <button
                        key={nb.peer}
                        onClick={() => focusNodeFromList(nb.peer)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-1.5 text-left text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 cursor-pointer"
                      >
                        <div className="truncate">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            @{nb.peer}
                          </span>
                          <span className="ml-2 text-[10px] uppercase text-slate-400">
                            {Array.from(nb.types).join(', ')}
                          </span>
                        </div>
                        <span className="font-bold text-sky-500">w:{nb.weight}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Posts by This Actor */}
              <div className="mt-4">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Unggahan Teratas ({selectedNode.topMentions.length})
                </h4>
                {selectedNode.topMentions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-800">
                    Akun ini hanya muncul sebagai target mention/reply.
                  </div>
                ) : (
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {selectedNode.topMentions.map((post) => (
                      <div
                        key={post.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold uppercase text-sky-500">
                            {PLATFORM_META[post.platform].shortLabel}
                          </span>
                          <span className="text-slate-400">
                            Reach {formatCompactNumber(post.reach)} • Skor{' '}
                            {post.sentiment_score.toFixed(2)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-slate-700 dark:text-slate-200">
                          {post.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-400 dark:border-slate-800 dark:bg-[#0f172a]">
              Klik salah satu node di peta untuk melihat detail aktor.
            </div>
          )}

          {/* Top Hub Ranking */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0f172a]">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
              <AlertCircle className="h-4 w-4 text-sky-500" />
              Top Aktor Sentral
            </h3>
            <div className="mt-3 space-y-1.5">
              {nodes.slice(0, 6).map((n) => (
                <button
                  key={n.id}
                  onClick={() => focusNodeFromList(n.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
                    selectedNode?.id === n.id
                      ? 'bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: CLUSTER_COLORS[n.cluster].fill }}
                    />
                    <span className="truncate font-semibold">{n.label}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    in:{n.inDegree} • post:{n.mentionCount}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
