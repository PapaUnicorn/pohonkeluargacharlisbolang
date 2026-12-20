import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  formatDisplayName,
  formatLifespan,
  getRoleIconMeta,
  isMemberDeceased,
  type FamilyMember,
} from '../types/family';
import { CARD_H, CARD_W, computeTreeLayout } from '../lib/treeLayout';
import { RoleAvatar } from './RoleAvatar';

interface FamilyTreeCanvasProps {
  members: FamilyMember[];
  selectedMemberId: string | null;
  highlightedMemberId: string | null;
  matchingIds: Set<string>;
  searchActive: boolean;
  focusRequest: { memberId: string; nonce: number } | null;
  onSelectMember: (member: FamilyMember) => void;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.0;

export function FamilyTreeCanvas({
  members,
  selectedMemberId,
  highlightedMemberId,
  matchingIds,
  searchActive,
  focusRequest,
  onSelectMember,
}: FamilyTreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ clientX: number; clientY: number; startX: number; startY: number } | null>(null);
  const movedRef = useRef(false);

  const layout = useMemo(() => computeTreeLayout(members), [members]);

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) {
      setTransform({ x: 0, y: 0, scale: 1 });
      return;
    }
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const pad = 40;
    const sx = (vw - pad * 2) / layout.width;
    const sy = (vh - pad * 2) / layout.height;
    const nextScale = Math.max(0.42, Math.min(1.05, Math.min(sx, sy)));
    const nextX = (vw - layout.width * nextScale) / 2;
    const nextY = Math.max(16, (vh - layout.height * nextScale) / 2);
    setTransform({ x: nextX, y: nextY, scale: nextScale });
  }, [layout.width, layout.height, layout.nodes.length]);

  // Fit on initial load or when member count changes from 0 -> >0
  const hasFittedRef = useRef(false);
  useEffect(() => {
    if (layout.nodes.length > 0 && !hasFittedRef.current) {
      hasFittedRef.current = true;
      const timer = requestAnimationFrame(() => fitToView());
      return () => cancelAnimationFrame(timer);
    }
    if (layout.nodes.length === 0) {
      hasFittedRef.current = false;
    }
  }, [layout.nodes.length, fitToView]);

  // Focus & pan smoothly to a specific searched or linked member
  useEffect(() => {
    if (!focusRequest) return;
    const el = containerRef.current;
    const node = layout.nodeMap.get(focusRequest.memberId);
    if (!el || !node) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const targetScale = Math.max(0.85, Math.min(1.1, transform.scale < 0.7 ? 0.95 : transform.scale));
    setTransform({
      scale: targetScale,
      x: vw / 2 - node.centerX * targetScale,
      y: vh / 2 - node.centerY * targetScale,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce, focusRequest?.memberId, layout.nodeMap]);

  const handleZoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    setTransform((prev) => {
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      const cx = vw / 2;
      const cy = vh / 2;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  // Mouse wheel zoom centered on cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? 1.1 : 0.91;

      setTransform((prev) => {
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * delta));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: mouseX - (mouseX - prev.x) * ratio,
          y: mouseY - (mouseY - prev.y) * ratio,
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-node-card="true"]')) return;
    setIsDragging(true);
    movedRef.current = false;
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: transform.x,
      startY: transform.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      movedRef.current = true;
    }
    setTransform((prev) => ({
      ...prev,
      x: dragStartRef.current!.startX + dx,
      y: dragStartRef.current!.startY + dy,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full h-full overflow-hidden tree-canvas-grid select-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      aria-label="Kanvas interaktif pohon silsilah keluarga"
    >
      {/* Transformed Stage */}
      <div
        style={{
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
          transformOrigin: '0 0',
          width: layout.width,
          height: layout.height,
        }}
        className={`relative ${isDragging ? '' : 'transition-transform duration-200 ease-out'}`}
      >
        {/* Generation row labels */}
        {layout.generationBands.map((band) => (
          <div
            key={`gen-${band.generation}`}
            style={{ top: band.y + band.height / 2 - 12, left: 16 }}
            className="absolute text-[11px] font-medium tracking-wider text-[#8C6239]/80 uppercase pointer-events-none tabular-nums"
          >
            Gen {band.generation + 1}
          </div>
        ))}

        {/* SVG Connector Layer */}
        <svg
          width={layout.width}
          height={layout.height}
          className="absolute inset-0 pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          {/* Parent-child orthogonal connectors */}
          {layout.parentChildLinks.map((link) => (
            <path
              key={link.id}
              d={link.pathD}
              fill="none"
              stroke="#8A7F72"
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* Marriage lines */}
          {layout.marriageLinks.map((mLink) => (
            <g key={mLink.id}>
              <line
                x1={mLink.a.x + mLink.a.width}
                y1={mLink.y}
                x2={mLink.b.x}
                y2={mLink.y}
                stroke="#8C6239"
                strokeWidth={2}
              />
              <circle
                cx={mLink.midX}
                cy={mLink.midY}
                r={5}
                fill="#FFFFFF"
                stroke="#8C6239"
                strokeWidth={1.6}
              />
            </g>
          ))}
        </svg>

        {/* Member Node Cards */}
        {layout.nodes.map((node) => {
          const m = node.member;
          const deceased = isMemberDeceased(m);
          const displayName = formatDisplayName(m);
          const roleMeta = getRoleIconMeta(m.roleIcon);
          const isSelected = selectedMemberId === m.id;
          const isHighlighted = highlightedMemberId === m.id;
          const isMatch = matchingIds.has(m.id);
          const isDimmed = searchActive && !isMatch && !isSelected && !isHighlighted;

          return (
            <button
              key={m.id}
              type="button"
              data-node-card="true"
              onClick={() => {
                if (!movedRef.current) onSelectMember(m);
              }}
              style={{
                left: node.x,
                top: node.y,
                width: CARD_W,
                height: CARD_H,
              }}
              className={`group absolute text-left rounded-[10px] p-3 flex items-center gap-3 transition-[transform,opacity,box-shadow,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E] ${
                deceased
                  ? 'bg-[#EFECE6] border border-[#BEB6AA] hover:border-[#786F65]'
                  : 'bg-white border border-[#DED6C9] hover:border-[#1B4D3E]/60'
              } ${
                isSelected
                  ? 'ring-2 ring-[#1B4D3E] border-[#1B4D3E] shadow-[0_6px_20px_rgba(27,77,62,0.14)] -translate-y-0.5'
                  : isHighlighted || (searchActive && isMatch)
                    ? 'ring-2 ring-[#8C6239] border-[#8C6239] shadow-[0_6px_18px_rgba(140,98,57,0.18)]'
                    : 'shadow-[0_1px_3px_rgba(31,27,24,0.06)] hover:shadow-[0_4px_12px_rgba(31,27,24,0.1)] hover:-translate-y-0.5'
              } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
            >
              <RoleAvatar role={m.roleIcon} isDeceased={deceased} size={50} />
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[10.5px] font-medium tracking-wide truncate ${
                    deceased ? 'text-[#6A625A]' : 'text-[#8C6239]'
                  }`}
                >
                  {roleMeta.shortLabel}
                </div>
                <div
                  title={displayName}
                  className={`font-serif text-[13.5px] font-semibold leading-snug line-clamp-2 mt-0.5 ${
                    deceased ? 'text-[#3F3A35]' : 'text-[#1F1B18]'
                  }`}
                >
                  {displayName}
                </div>
                <div className="text-[11px] text-[#6B6258] truncate mt-1 tabular-nums">
                  {formatLifespan(m)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Left Legend (Quiet unboxed inline metadata) */}
      <div className="hidden sm:flex items-center gap-4 px-3.5 py-2 bg-white/92 backdrop-blur-sm border border-[#E0D8CC] rounded-lg absolute bottom-4 left-4 text-[11.5px] text-[#5C5349] pointer-events-none">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 h-[2px] bg-[#8C6239]" aria-hidden="true" />
          Pasangan
        </span>
        <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 h-[2px] bg-[#8A7F72]" aria-hidden="true" />
          Keturunan
        </span>
        <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
        <span>
          <strong className="font-semibold text-[#3F3A35]">+</strong> Menandakan Almarhum/ah
        </span>
      </div>

      {/* Bottom Right Zoom Controls */}
      <div className="flex items-center gap-1 p-1 bg-white/95 backdrop-blur-sm border border-[#E0D8CC] rounded-lg absolute bottom-4 right-4 shadow-[0_2px_8px_rgba(31,27,24,0.06)]">
        <button
          type="button"
          onClick={() => handleZoomBy(0.84)}
          title="Perkecil"
          aria-label="Perkecil tampilan pohon"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="px-2 text-xs font-medium text-[#5C5349] tabular-nums min-w-[46px] text-center">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => handleZoomBy(1.18)}
          title="Perbesar"
          aria-label="Perbesar tampilan pohon"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-[#E0D8CC] mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onClick={fitToView}
          title="Paskan ke layar"
          aria-label="Paskan seluruh pohon ke layar"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setTransform({ x: 32, y: 24, scale: 1 })}
          title="Reset 100%"
          aria-label="Reset zoom ke 100 persen"
          className="w-9 h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
