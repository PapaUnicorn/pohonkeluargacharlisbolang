import type { FamilyMember } from '../types/family';

export const CARD_W = 216;
export const CARD_H = 104;
export const SPOUSE_GAP = 32;
export const UNIT_GAP = 54;
export const GEN_GAP = 98;
export const CANVAS_PAD_X = 72;
export const CANVAS_PAD_Y = 64;

export interface PositionedNode {
  member: FamilyMember;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface MarriageLink {
  id: string;
  a: PositionedNode;
  b: PositionedNode;
  midX: number;
  midY: number;
  y: number;
}

export interface ParentChildLink {
  id: string;
  pathD: string;
  parentMidX: number;
  parentMidY: number;
  childIds: string[];
  busY: number;
}

export interface GenerationBand {
  generation: number;
  y: number;
  height: number;
  count: number;
}

export interface TreeLayoutResult {
  nodes: PositionedNode[];
  nodeMap: Map<string, PositionedNode>;
  marriageLinks: MarriageLink[];
  parentChildLinks: ParentChildLink[];
  generationBands: GenerationBand[];
  width: number;
  height: number;
}

interface Unit {
  id: string;
  members: FamilyMember[];
  generation: number;
  x: number;
  width: number;
  anchorX: number | null;
}

export function computeTreeLayout(members: FamilyMember[]): TreeLayoutResult {
  if (members.length === 0) {
    return {
      nodes: [],
      nodeMap: new Map(),
      marriageLinks: [],
      parentChildLinks: [],
      generationBands: [],
      width: 900,
      height: 520,
    };
  }

  const byId = new Map<string, FamilyMember>();
  members.forEach((m) => byId.set(m.id, m));

  // Normalize generation levels so min generation starts at 0
  const uniqueGens = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b);
  const genToRow = new Map<number, number>();
  uniqueGens.forEach((g, idx) => genToRow.set(g, idx));

  const membersByRow = new Map<number, FamilyMember[]>();
  members.forEach((m) => {
    const row = genToRow.get(m.generation) ?? 0;
    if (!membersByRow.has(row)) membersByRow.set(row, []);
    membersByRow.get(row)!.push(m);
  });

  const unitsByRow = new Map<number, Unit[]>();
  const memberToUnit = new Map<string, Unit>();
  const memberCenterX = new Map<string, number>();

  const rows = Array.from(membersByRow.keys()).sort((a, b) => a - b);

  // Build couple units per row (deterministic, zero duplicates)
  for (const row of rows) {
    const rowMembers = [...membersByRow.get(row)!].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.fullName.localeCompare(b.fullName, 'id');
    });

    const visited = new Set<string>();
    const units: Unit[] = [];

    for (const m of rowMembers) {
      if (visited.has(m.id)) continue;
      const group: FamilyMember[] = [m];
      visited.add(m.id);

      // Attach spouses that live in the same generation row
      for (const sId of m.spouseIds) {
        const spouse = byId.get(sId);
        if (spouse && !visited.has(spouse.id) && (genToRow.get(spouse.generation) ?? 0) === row) {
          group.push(spouse);
          visited.add(spouse.id);
        }
      }

      // Order spouses cleanly: member with parents in tree first, else order/gender L before P
      group.sort((a, b) => {
        const aHasP = a.parentIds.some((id) => byId.has(id)) ? 0 : 1;
        const bHasP = b.parentIds.some((id) => byId.has(id)) ? 0 : 1;
        if (aHasP !== bHasP) return aHasP - bHasP;
        if (a.order !== b.order) return a.order - b.order;
        return a.gender === 'L' ? -1 : 1;
      });

      const unitWidth = group.length * CARD_W + (group.length - 1) * SPOUSE_GAP;
      const unit: Unit = {
        id: group.map((g) => g.id).join('__'),
        members: group,
        generation: uniqueGens[row],
        x: 0,
        width: unitWidth,
        anchorX: null,
      };
      units.push(unit);
      group.forEach((gm) => memberToUnit.set(gm.id, unit));
    }

    unitsByRow.set(row, units);
  }

  // Initial top-down placement based on parent positions
  let maxRowWidth = 0;
  for (const row of rows) {
    const units = unitsByRow.get(row)!;

    // Compute preferred anchor X from parents in upper rows
    for (const unit of units) {
      const parentXs: number[] = [];
      for (const m of unit.members) {
        for (const pId of m.parentIds) {
          const px = memberCenterX.get(pId);
          if (px !== undefined) parentXs.push(px);
        }
      }
      if (parentXs.length > 0) {
        unit.anchorX = parentXs.reduce((sum, v) => sum + v, 0) / parentXs.length;
      }
    }

    units.sort((a, b) => {
      if (a.anchorX !== null && b.anchorX !== null && Math.abs(a.anchorX - b.anchorX) > 2) {
        return a.anchorX - b.anchorX;
      }
      if (a.anchorX !== null && b.anchorX === null) return -1;
      if (a.anchorX === null && b.anchorX !== null) return 1;
      return (a.members[0]?.order ?? 0) - (b.members[0]?.order ?? 0);
    });

    // Place left-to-right respecting preferred anchors with zero overlap
    let cursorX = 0;
    for (const unit of units) {
      const desiredX = unit.anchorX !== null ? unit.anchorX - unit.width / 2 : cursorX;
      unit.x = Math.max(cursorX, desiredX);
      cursorX = unit.x + unit.width + UNIT_GAP;

      // Record member centers
      unit.members.forEach((m, idx) => {
        const cx = unit.x + idx * (CARD_W + SPOUSE_GAP) + CARD_W / 2;
        memberCenterX.set(m.id, cx);
      });
    }

    const rowEnd = units.length > 0 ? units[units.length - 1].x + units[units.length - 1].width : 0;
    maxRowWidth = Math.max(maxRowWidth, rowEnd);
  }

  // Bottom-up centering pass: shift parent units toward midpoint of their children (if safe)
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    const units = unitsByRow.get(row)!;

    for (const unit of units) {
      const memberIds = new Set(unit.members.map((m) => m.id));
      const childrenCenters: number[] = [];
      for (const m of members) {
        if (m.parentIds.some((pid) => memberIds.has(pid))) {
          const cx = memberCenterX.get(m.id);
          if (cx !== undefined) childrenCenters.push(cx);
        }
      }
      if (childrenCenters.length > 0) {
        const minC = Math.min(...childrenCenters);
        const maxC = Math.max(...childrenCenters);
        unit.anchorX = (minC + maxC) / 2;
      }
    }

    // Re-pack preserving order and zero overlap
    let cursorX = 0;
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const unit = units[uIdx];
      if (unit.anchorX !== null) {
        const target = unit.anchorX - unit.width / 2;
        unit.x = Math.max(cursorX, target);
      } else {
        unit.x = Math.max(cursorX, unit.x);
      }
      cursorX = unit.x + unit.width + UNIT_GAP;
    }

    // Update centers
    for (const unit of units) {
      unit.members.forEach((m, idx) => {
        memberCenterX.set(m.id, unit.x + idx * (CARD_W + SPOUSE_GAP) + CARD_W / 2);
      });
    }
    const rowEnd = units.length > 0 ? units[units.length - 1].x + units[units.length - 1].width : 0;
    maxRowWidth = Math.max(maxRowWidth, rowEnd);
  }

  // Center every row horizontally against the widest row (or align cleanly)
  const nodes: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();
  const generationBands: GenerationBand[] = [];

  for (const row of rows) {
    const units = unitsByRow.get(row)!;
    const rowMinX = units.length > 0 ? Math.min(...units.map((u) => u.x)) : 0;
    const rowMaxX = units.length > 0 ? Math.max(...units.map((u) => u.x + u.width)) : 0;
    const rowSpan = rowMaxX - rowMinX;
    const offsetX = CANVAS_PAD_X + (maxRowWidth - rowSpan) / 2 - rowMinX;
    const rowY = CANVAS_PAD_Y + row * (CARD_H + GEN_GAP);

    let rowCount = 0;
    for (const unit of units) {
      unit.members.forEach((m, idx) => {
        const x = unit.x + offsetX + idx * (CARD_W + SPOUSE_GAP);
        const y = rowY;
        const pNode: PositionedNode = {
          member: m,
          x,
          y,
          width: CARD_W,
          height: CARD_H,
          centerX: x + CARD_W / 2,
          centerY: y + CARD_H / 2,
        };
        nodes.push(pNode);
        nodeMap.set(m.id, pNode);
        rowCount++;
      });
    }

    generationBands.push({
      generation: uniqueGens[row],
      y: rowY,
      height: CARD_H,
      count: rowCount,
    });
  }

  // Build Marriage Links
  const marriageLinks: MarriageLink[] = [];
  const seenPairs = new Set<string>();
  for (const m of members) {
    const nodeA = nodeMap.get(m.id);
    if (!nodeA) continue;
    for (const sId of m.spouseIds) {
      const pairKey = [m.id, sId].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      const nodeB = nodeMap.get(sId);
      if (!nodeB) continue;
      seenPairs.add(pairKey);

      const left = nodeA.x <= nodeB.x ? nodeA : nodeB;
      const right = nodeA.x <= nodeB.x ? nodeB : nodeA;
      marriageLinks.push({
        id: pairKey,
        a: left,
        b: right,
        midX: (left.x + left.width + right.x) / 2,
        midY: (left.centerY + right.centerY) / 2,
        y: left.centerY,
      });
    }
  }

  // Build Parent -> Children Orthogonal Connectors grouped by parent-set
  const parentGroups = new Map<string, { parentIds: string[]; children: PositionedNode[] }>();
  for (const m of members) {
    const validParents = m.parentIds.filter((pid) => nodeMap.has(pid)).sort();
    if (validParents.length === 0) continue;
    const childNode = nodeMap.get(m.id);
    if (!childNode) continue;
    const key = validParents.join('__');
    if (!parentGroups.has(key)) {
      parentGroups.set(key, { parentIds: validParents, children: [] });
    }
    parentGroups.get(key)!.children.push(childNode);
  }

  const parentChildLinks: ParentChildLink[] = [];
  let busIdx = 0;

  parentGroups.forEach(({ parentIds, children }, groupKey) => {
    const parentNodes = parentIds.map((pid) => nodeMap.get(pid)!);
    let anchorX = 0;
    let anchorY = 0;

    if (parentNodes.length >= 2) {
      const pairKey = [parentNodes[0].member.id, parentNodes[1].member.id].sort().join('::');
      const mLink = marriageLinks.find((l) => l.id === pairKey);
      if (mLink && Math.abs(parentNodes[0].y - parentNodes[1].y) < 10) {
        anchorX = mLink.midX;
        anchorY = mLink.midY;
      } else {
        anchorX = (parentNodes[0].centerX + parentNodes[1].centerX) / 2;
        anchorY = Math.max(parentNodes[0].y + parentNodes[0].height, parentNodes[1].y + parentNodes[1].height);
      }
    } else {
      anchorX = parentNodes[0].centerX;
      anchorY = parentNodes[0].y + parentNodes[0].height;
    }

    const minChildTopY = Math.min(...children.map((c) => c.y));
    const maxParentBottomY = Math.max(...parentNodes.map((p) => p.y + p.height));
    // Stagger bus lines gently to avoid collisions when multiple sibling groups share the gap
    const stagger = (busIdx % 3) * 8;
    const busY = maxParentBottomY + Math.max(28, (minChildTopY - maxParentBottomY) * 0.45) + stagger - 4;
    busIdx++;

    const paths: string[] = [];
    // Vertical trunk from anchor to bus
    paths.push(`M ${anchorX} ${anchorY} L ${anchorX} ${busY}`);

    // Horizontal bus connecting anchorX and all children
    const xs = [anchorX, ...children.map((c) => c.centerX)];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    if (maxX - minX > 1) {
      paths.push(`M ${minX} ${busY} L ${maxX} ${busY}`);
    }

    // Vertical drops down to each child top center
    for (const c of children) {
      paths.push(`M ${c.centerX} ${busY} L ${c.centerX} ${c.y}`);
    }

    parentChildLinks.push({
      id: groupKey,
      pathD: paths.join(' '),
      parentMidX: anchorX,
      parentMidY: anchorY,
      childIds: children.map((c) => c.member.id),
      busY,
    });
  });

  // Normalize min X/Y so canvas always starts cleanly with padding
  const totalWidth = Math.max(920, maxRowWidth + CANVAS_PAD_X * 2);
  const totalHeight = Math.max(
    520,
    CANVAS_PAD_Y * 2 + rows.length * CARD_H + Math.max(0, rows.length - 1) * GEN_GAP
  );

  return {
    nodes,
    nodeMap,
    marriageLinks,
    parentChildLinks,
    generationBands,
    width: totalWidth,
    height: totalHeight,
  };
}
