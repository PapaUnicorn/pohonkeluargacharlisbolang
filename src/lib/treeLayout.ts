import type { FamilyMember } from '../types/family';

export type TreeOrientation = 'vertical' | 'horizontal';

export const CARD_W = 216;
export const CARD_H = 104;
export const SPOUSE_GAP = 32;
export const UNIT_GAP = 54;
export const GEN_GAP = 98;
export const H_SPOUSE_GAP = 22;
export const H_UNIT_GAP = 38;
export const H_GEN_GAP = 86;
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
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  y: number; // kept for vertical PDF renderer compatibility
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
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

export interface TreeLayoutResult {
  orientation: TreeOrientation;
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
  pos: number; // X for vertical, Y for horizontal
  size: number; // width for vertical, height for horizontal
  anchor: number | null;
}

function buildRowUnits(
  rowMembersInput: FamilyMember[],
  row: number,
  gen: number,
  byId: Map<string, FamilyMember>,
  genToRow: Map<number, number>,
  cardExtent: number,
  spouseGap: number
): Unit[] {
  const rowMembers = [...rowMembersInput].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.fullName.localeCompare(b.fullName, 'id');
  });

  const visited = new Set<string>();
  const units: Unit[] = [];

  for (const m of rowMembers) {
    if (visited.has(m.id)) continue;
    const group: FamilyMember[] = [m];
    visited.add(m.id);

    for (const sId of m.spouseIds) {
      const spouse = byId.get(sId);
      if (spouse && !visited.has(spouse.id) && (genToRow.get(spouse.generation) ?? 0) === row) {
        group.push(spouse);
        visited.add(spouse.id);
      }
    }

    group.sort((a, b) => {
      const aHasP = a.parentIds.some((id) => byId.has(id)) ? 0 : 1;
      const bHasP = b.parentIds.some((id) => byId.has(id)) ? 0 : 1;
      if (aHasP !== bHasP) return aHasP - bHasP;
      if (a.order !== b.order) return a.order - b.order;
      return a.gender === 'L' ? -1 : 1;
    });

    const unitSize = group.length * cardExtent + (group.length - 1) * spouseGap;
    units.push({
      id: group.map((g) => g.id).join('__'),
      members: group,
      generation: gen,
      pos: 0,
      size: unitSize,
      anchor: null,
    });
  }

  return units;
}

export function computeTreeLayout(
  members: FamilyMember[],
  orientation: TreeOrientation = 'vertical'
): TreeLayoutResult {
  if (members.length === 0) {
    return {
      orientation,
      nodes: [],
      nodeMap: new Map(),
      marriageLinks: [],
      parentChildLinks: [],
      generationBands: [],
      width: 900,
      height: 520,
    };
  }

  const isHorizontal = orientation === 'horizontal';
  const cardExtent = isHorizontal ? CARD_H : CARD_W;
  const spouseGap = isHorizontal ? H_SPOUSE_GAP : SPOUSE_GAP;
  const unitGap = isHorizontal ? H_UNIT_GAP : UNIT_GAP;
  const genGap = isHorizontal ? H_GEN_GAP : GEN_GAP;
  const padX = isHorizontal ? 44 : CANVAS_PAD_X;
  const padY = isHorizontal ? 60 : CANVAS_PAD_Y;

  const byId = new Map<string, FamilyMember>();
  members.forEach((m) => byId.set(m.id, m));

  const uniqueGens = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b);
  const genToRow = new Map<number, number>();
  uniqueGens.forEach((g, idx) => genToRow.set(g, idx));

  const membersByRow = new Map<number, FamilyMember[]>();
  members.forEach((m) => {
    const row = genToRow.get(m.generation) ?? 0;
    if (!membersByRow.has(row)) membersByRow.set(row, []);
    membersByRow.get(row)!.push(m);
  });

  const rows = Array.from(membersByRow.keys()).sort((a, b) => a - b);
  const unitsByRow = new Map<number, Unit[]>();
  const memberCenter = new Map<string, number>();

  for (const row of rows) {
    unitsByRow.set(
      row,
      buildRowUnits(membersByRow.get(row)!, row, uniqueGens[row], byId, genToRow, cardExtent, spouseGap)
    );
  }

  // Forward pass (top->bottom for vertical, left->right for horizontal)
  let maxCrossSpan = 0;
  for (const row of rows) {
    const units = unitsByRow.get(row)!;

    for (const unit of units) {
      const parentCenters: number[] = [];
      for (const m of unit.members) {
        for (const pId of m.parentIds) {
          const pc = memberCenter.get(pId);
          if (pc !== undefined) parentCenters.push(pc);
        }
      }
      if (parentCenters.length > 0) {
        unit.anchor = parentCenters.reduce((s, v) => s + v, 0) / parentCenters.length;
      }
    }

    units.sort((a, b) => {
      if (a.anchor !== null && b.anchor !== null && Math.abs(a.anchor - b.anchor) > 2) {
        return a.anchor - b.anchor;
      }
      if (a.anchor !== null && b.anchor === null) return -1;
      if (a.anchor === null && b.anchor !== null) return 1;
      return (a.members[0]?.order ?? 0) - (b.members[0]?.order ?? 0);
    });

    let cursor = 0;
    for (const unit of units) {
      const desired = unit.anchor !== null ? unit.anchor - unit.size / 2 : cursor;
      unit.pos = Math.max(cursor, desired);
      cursor = unit.pos + unit.size + unitGap;

      unit.members.forEach((m, idx) => {
        memberCenter.set(m.id, unit.pos + idx * (cardExtent + spouseGap) + cardExtent / 2);
      });
    }

    const rowEnd = units.length > 0 ? units[units.length - 1].pos + units[units.length - 1].size : 0;
    maxCrossSpan = Math.max(maxCrossSpan, rowEnd);
  }

  // Backward centering pass so parent units center cleanly with their children
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    const units = unitsByRow.get(row)!;

    for (const unit of units) {
      const memberIds = new Set(unit.members.map((m) => m.id));
      const childCenters: number[] = [];
      for (const m of members) {
        if (m.parentIds.some((pid) => memberIds.has(pid))) {
          const cc = memberCenter.get(m.id);
          if (cc !== undefined) childCenters.push(cc);
        }
      }
      if (childCenters.length > 0) {
        const minC = Math.min(...childCenters);
        const maxC = Math.max(...childCenters);
        unit.anchor = (minC + maxC) / 2;
      }
    }

    let cursor = 0;
    for (const unit of units) {
      if (unit.anchor !== null) {
        unit.pos = Math.max(cursor, unit.anchor - unit.size / 2);
      } else {
        unit.pos = Math.max(cursor, unit.pos);
      }
      cursor = unit.pos + unit.size + unitGap;
    }

    for (const unit of units) {
      unit.members.forEach((m, idx) => {
        memberCenter.set(m.id, unit.pos + idx * (cardExtent + spouseGap) + cardExtent / 2);
      });
    }
    const rowEnd = units.length > 0 ? units[units.length - 1].pos + units[units.length - 1].size : 0;
    maxCrossSpan = Math.max(maxCrossSpan, rowEnd);
  }

  // Place nodes
  const nodes: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();
  const generationBands: GenerationBand[] = [];

  for (const row of rows) {
    const units = unitsByRow.get(row)!;
    const rowMin = units.length > 0 ? Math.min(...units.map((u) => u.pos)) : 0;
    const rowMax = units.length > 0 ? Math.max(...units.map((u) => u.pos + u.size)) : 0;
    const rowSpan = rowMax - rowMin;
    const crossOffset = (isHorizontal ? padY : padX) + (maxCrossSpan - rowSpan) / 2 - rowMin;
    const depthPos = isHorizontal
      ? padX + row * (CARD_W + genGap)
      : padY + row * (CARD_H + genGap);

    let count = 0;
    for (const unit of units) {
      unit.members.forEach((m, idx) => {
        const x = isHorizontal ? depthPos : unit.pos + crossOffset + idx * (CARD_W + spouseGap);
        const y = isHorizontal ? unit.pos + crossOffset + idx * (CARD_H + spouseGap) : depthPos;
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
        count++;
      });
    }

    generationBands.push({
      generation: uniqueGens[row],
      x: isHorizontal ? depthPos : 16,
      y: isHorizontal ? 20 : depthPos,
      width: CARD_W,
      height: CARD_H,
      count,
    });
  }

  // Marriage links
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

      if (isHorizontal && Math.abs(nodeA.x - nodeB.x) < 10) {
        const top = nodeA.y <= nodeB.y ? nodeA : nodeB;
        const bottom = nodeA.y <= nodeB.y ? nodeB : nodeA;
        const x1 = top.centerX;
        const y1 = top.y + top.height;
        const x2 = bottom.centerX;
        const y2 = bottom.y;
        marriageLinks.push({
          id: pairKey,
          a: top,
          b: bottom,
          x1,
          y1,
          x2,
          y2,
          midX: (x1 + x2) / 2,
          midY: (y1 + y2) / 2,
          y: (y1 + y2) / 2,
        });
      } else {
        const left = nodeA.x <= nodeB.x ? nodeA : nodeB;
        const right = nodeA.x <= nodeB.x ? nodeB : nodeA;
        const x1 = left.x + left.width;
        const y1 = left.centerY;
        const x2 = right.x;
        const y2 = right.centerY;
        marriageLinks.push({
          id: pairKey,
          a: left,
          b: right,
          x1,
          y1,
          x2,
          y2,
          midX: (x1 + x2) / 2,
          midY: (y1 + y2) / 2,
          y: left.centerY,
        });
      }
    }
  }

  // Parent -> Child orthogonal connectors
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
    const stagger = (busIdx % 3) * 8;
    busIdx++;

    if (isHorizontal) {
      let anchorX = 0;
      let anchorY = 0;
      if (parentNodes.length >= 2) {
        const pairKey = [parentNodes[0].member.id, parentNodes[1].member.id].sort().join('::');
        const mLink = marriageLinks.find((l) => l.id === pairKey);
        if (mLink && Math.abs(parentNodes[0].x - parentNodes[1].x) < 10) {
          // Branch smoothly out from the right edge midpoint of the couple stack
          anchorX = Math.max(parentNodes[0].x + parentNodes[0].width, parentNodes[1].x + parentNodes[1].width);
          anchorY = mLink.midY;
        } else {
          anchorX = Math.max(parentNodes[0].x + parentNodes[0].width, parentNodes[1].x + parentNodes[1].width);
          anchorY = (parentNodes[0].centerY + parentNodes[1].centerY) / 2;
        }
      } else {
        anchorX = parentNodes[0].x + parentNodes[0].width;
        anchorY = parentNodes[0].centerY;
      }

      const maxParentRightX = Math.max(...parentNodes.map((p) => p.x + p.width));
      const minChildLeftX = Math.min(...children.map((c) => c.x));
      const busX = maxParentRightX + Math.max(24, (minChildLeftX - maxParentRightX) * 0.45) + stagger - 4;

      const paths: string[] = [];
      // Connect parents to trunk right edge neatly if stacked couple
      if (parentNodes.length >= 2 && Math.abs(parentNodes[0].x - parentNodes[1].x) < 10) {
        const topP = parentNodes[0].y <= parentNodes[1].y ? parentNodes[0] : parentNodes[1];
        const botP = parentNodes[0].y <= parentNodes[1].y ? parentNodes[1] : parentNodes[0];
        const railX = anchorX + 12;
        paths.push(`M ${anchorX} ${topP.centerY} L ${railX} ${topP.centerY} L ${railX} ${botP.centerY} L ${anchorX} ${botP.centerY}`);
        paths.push(`M ${railX} ${anchorY} L ${busX} ${anchorY}`);
      } else {
        paths.push(`M ${anchorX} ${anchorY} L ${busX} ${anchorY}`);
      }

      const ys = [anchorY, ...children.map((c) => c.centerY)];
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      if (maxY - minY > 1) {
        paths.push(`M ${busX} ${minY} L ${busX} ${maxY}`);
      }
      for (const c of children) {
        paths.push(`M ${busX} ${c.centerY} L ${c.x} ${c.centerY}`);
      }

      parentChildLinks.push({
        id: groupKey,
        pathD: paths.join(' '),
        parentMidX: anchorX,
        parentMidY: anchorY,
        childIds: children.map((c) => c.member.id),
        busY: busX,
      });
    } else {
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
      const busY = maxParentBottomY + Math.max(28, (minChildTopY - maxParentBottomY) * 0.45) + stagger - 4;

      const paths: string[] = [];
      paths.push(`M ${anchorX} ${anchorY} L ${anchorX} ${busY}`);

      const xs = [anchorX, ...children.map((c) => c.centerX)];
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      if (maxX - minX > 1) {
        paths.push(`M ${minX} ${busY} L ${maxX} ${busY}`);
      }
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
    }
  });

  const width = isHorizontal
    ? Math.max(640, padX * 2 + rows.length * CARD_W + Math.max(0, rows.length - 1) * genGap)
    : Math.max(920, maxCrossSpan + padX * 2);
  const height = isHorizontal
    ? Math.max(520, maxCrossSpan + padY * 2)
    : Math.max(520, padY * 2 + rows.length * CARD_H + Math.max(0, rows.length - 1) * genGap);

  return {
    orientation,
    nodes,
    nodeMap,
    marriageLinks,
    parentChildLinks,
    generationBands,
    width,
    height,
  };
}
