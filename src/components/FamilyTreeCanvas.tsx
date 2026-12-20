import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Maximize2,
  Minus,
  Plus,
} from 'lucide-react';
import {
  formatDisplayName,
  formatLifespan,
  getRoleIconMeta,
  isMemberDeceased,
  type FamilyMember,
} from '../types/family';
import {
  CARD_H,
  CARD_W,
  computeTreeLayout,
  type TreeOrientation,
} from '../lib/treeLayout';
import { RoleAvatar } from './RoleAvatar';

interface FamilyTreeCanvasProps {
  members: FamilyMember[];
  orientation: TreeOrientation;
  selectedMemberId: string | null;
  highlightedMemberId: string | null;
  matchingIds: Set<string>;
  searchActive: boolean;
  focusRequest: { memberId: string; nonce: number } | null;
  onSelectMember: (member: FamilyMember) => void;
  onToggleOrientation: () => void;
}

const MIN_SCALE = 0.28;
const MAX_SCALE = 2.0;

interface PointerPoint {
  x: number;
  y: number;
}

export function FamilyTreeCanvas({
  members,
  orientation,
  selectedMemberId,
  highlightedMemberId,
  matchingIds,
  searchActive,
  focusRequest,
  onSelectMember,
  onToggleOrientation,
}: FamilyTreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);

  const activePointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const dragStartRef = useRef<{ clientX: number; clientY: number; startX: number; startY: number } | null>(null);
  const pinchStartRef = useRef<{
    distance: number;
    midX: number;
    midY: number;
    startScale: number;
    startX: number;
    startY: number;
  } | null>(null);
  const movedRef = useRef(false);

  const layout = useMemo(
    () => computeTreeLayout(members, orientation),
    [members, orientation]
  );

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) {
      setTransform({ x: 0, y: 0, scale: 1 });
      return;
    }
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const isNarrow = vw < 768;
    const padX = isNarrow ? 20 : 40;
    const topSafe = isNarrow ? 68 : 64;
    const bottomSafe = isNarrow ? 72 : 56;
    const availW = Math.max(200, vw - padX * 2);
    const availH = Math.max(200, vh - topSafe - bottomSafe);

    const sx = availW / layout.width;
    const sy = availH / layout.height;
    const fitScale = Math.min(sx, sy);

    // On mobile left-to-right, prefer readable scale aligned to the left generation column if tree is wide
    if (orientation === 'horizontal' && isNarrow && fitScale < 0.52) {
      const mobileScale = 0.62;
      setTransform({
        scale: mobileScale,
        x: 12,
        y: Math.max(topSafe, (vh - layout.height * mobileScale) / 2),
      });
      return;
    }

    const nextScale = Math.max(0.36, Math.min(1.02, fitScale));
    const nextX = (vw - layout.width * nextScale) / 2;
    const nextY = topSafe + (availH - layout.height * nextScale) / 2;
    setTransform({ x: nextX, y: nextY, scale: nextScale });
  }, [layout.width, layout.height, layout.nodes.length, orientation]);

  // Fit on mount, when orientation changes, or when empty -> non-empty
  const lastFitKeyRef = useRef('');
  useEffect(() => {
    const key = `${layout.nodes.length > 0 ? 'has' : 'empty'}:${orientation}`;
    if (layout.nodes.length > 0 && lastFitKeyRef.current !== key) {
      lastFitKeyRef.current = key;
      const timer = requestAnimationFrame(() => fitToView());
      return () => cancelAnimationFrame(timer);
    }
    if (layout.nodes.length === 0) {
      lastFitKeyRef.current = '';
    }
  }, [layout.nodes.length, orientation, fitToView]);

  // Focus & pan smoothly to a specific searched or linked member
  useEffect(() => {
    if (!focusRequest) return;
    const el = containerRef.current;
    const node = layout.nodeMap.get(focusRequest.memberId);
    if (!el || !node) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const targetScale = Math.max(0.82, Math.min(1.05, transform.scale < 0.68 ? 0.9 : transform.scale));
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
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-node-card="true"]')) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    const pts = Array.from(activePointersRef.current.values());
    if (pts.length === 1) {
      setIsDragging(true);
      movedRef.current = false;
      pinchStartRef.current = null;
      dragStartRef.current = {
        clientX: pts[0].x,
        clientY: pts[0].y,
        startX: transform.x,
        startY: transform.y,
      };
    } else if (pts.length === 2) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const distance = Math.hypot(dx, dy);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      movedRef.current = true;
      dragStartRef.current = null;
      pinchStartRef.current = {
        distance: Math.max(10, distance),
        midX,
        midY,
        startScale: transform.scale,
        startX: transform.x,
        startY: transform.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(activePointersRef.current.values());

    if (pts.length >= 2 && pinchStartRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const distance = Math.max(10, Math.hypot(dx, dy));
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const pinch = pinchStartRef.current;

      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, pinch.startScale * (distance / pinch.distance)));
      const ratio = nextScale / pinch.startScale;
      setTransform({
        scale: nextScale,
        x: midX - (pinch.midX - pinch.startX) * ratio,
        y: midY - (pinch.midY - pinch.startY) * ratio,
      });
      return;
    }

    if (pts.length === 1 && dragStartRef.current) {
      const dx = pts[0].x - dragStartRef.current.clientX;
      const dy = pts[0].y - dragStartRef.current.clientY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        movedRef.current = true;
      }
      setTransform((prev) => ({
        ...prev,
        x: dragStartRef.current!.startX + dx,
        y: dragStartRef.current!.startY + dy,
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length === 1) {
      pinchStartRef.current = null;
      dragStartRef.current = {
        clientX: pts[0].x,
        clientY: pts[0].y,
        startX: transform.x,
        startY: transform.y,
      };
    } else if (pts.length === 0) {
      pinchStartRef.current = null;
      dragStartRef.current = null;
      setIsDragging(false);
    }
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
      className={`relative w-full h-full overflow-hidden tree-canvas-grid select-none touch-none ${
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
        {/* Generation labels */}
        {layout.generationBands.map((band) =>
          orientation === 'horizontal' ? (
            <div
              key={`gen-${band.generation}`}
              style={{ left: band.x, top: band.y, width: band.width }}
              className="absolute text-center text-[11px] font-semibold tracking-wider text-[#8C6239]/85 uppercase pointer-events-none tabular-nums"
            >
              Generasi {band.generation + 1}
            </div>
          ) : (
            <div
              key={`gen-${band.generation}`}
              style={{ top: band.y + band.height / 2 - 10, left: 16 }}
              className="absolute text-[11px] font-semibold tracking-wider text-[#8C6239]/85 uppercase pointer-events-none tabular-nums"
            >
              Gen {band.generation + 1}
            </div>
          )
        )}

        {/* SVG Connector Layer */}
        <svg
          width={layout.width}
          height={layout.height}
          className="absolute inset-0 pointer-events-none overflow-visible"
          aria-hidden="true"
        >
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

          {layout.marriageLinks.map((mLink) => (
            <g key={mLink.id}>
              <line
                x1={mLink.x1}
                y1={mLink.y1}
                x2={mLink.x2}
                y2={mLink.y2}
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

      {/* Minimal Bottom-Left Legend (desktop) */}
      <div className="hidden md:flex items-center gap-3.5 px-3 py-1.5 bg-white/92 backdrop-blur-sm border border-[#E0D8CC] rounded-lg absolute bottom-4 left-4 text-[11px] text-[#5C5349] pointer-events-none">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-[2px] bg-[#8C6239]" aria-hidden="true" />
          Pasangan
        </span>
        <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-[2px] bg-[#8A7F72]" aria-hidden="true" />
          Keturunan
        </span>
        <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
        <span>
          <strong className="font-semibold text-[#3F3A35]">+</strong> Almarhum/ah
        </span>
      </div>

      {/* Bottom Right Touch-Friendly Controls */}
      <div className="flex items-center gap-1 p-1 bg-white/95 backdrop-blur-sm border border-[#E0D8CC] rounded-lg absolute bottom-4 right-4 shadow-[0_2px_10px_rgba(31,27,24,0.08)]">
        <button
          type="button"
          onClick={onToggleOrientation}
          title={orientation === 'horizontal' ? 'Ubah ke atas-bawah' : 'Ubah ke kiri-kanan'}
          aria-label={orientation === 'horizontal' ? 'Ubah arah pohon ke atas bawah' : 'Ubah arah pohon ke kiri kanan'}
          className="h-10 sm:h-9 px-2.5 flex items-center gap-1 rounded-md text-[11px] font-medium text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer whitespace-nowrap"
        >
          {orientation === 'horizontal' ? (
            <>
              <ArrowRight className="w-3.5 h-3.5 text-[#1B4D3E]" />
              <span className="hidden sm:inline">Kiri-Kanan</span>
            </>
          ) : (
            <>
              <ArrowDown className="w-3.5 h-3.5 text-[#1B4D3E]" />
              <span className="hidden sm:inline">Atas-Bawah</span>
            </>
          )}
        </button>
        <div className="w-px h-5 bg-[#E0D8CC]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => handleZoomBy(0.82)}
          title="Perkecil"
          aria-label="Perkecil tampilan pohon"
          className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="hidden sm:inline-block px-1.5 text-xs font-medium text-[#5C5349] tabular-nums min-w-[42px] text-center">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => handleZoomBy(1.2)}
          title="Perbesar"
          aria-label="Perbesar tampilan pohon"
          className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={fitToView}
          title="Paskan ke layar"
          aria-label="Paskan seluruh pohon ke layar"
          className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-md text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
