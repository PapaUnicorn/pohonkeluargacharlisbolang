import { jsPDF } from 'jspdf';
import {
  formatDisplayName,
  formatIndonesianDate,
  formatLifespan,
  getDeceasedLabel,
  getRoleIconMeta,
  isMemberDeceased,
  stripCrossPrefix,
  type FamilyMember,
  type FamilyMetadata,
  type RoleIconType,
} from '../types/family';
import { buildRoleAvatarSvgString } from '../components/RoleAvatar';
import { CARD_H, CARD_W, computeTreeLayout } from './treeLayout';

function loadSvgAsImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup);
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = encoded;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(clipped + '…').width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + '…';
}

/**
 * Draws a crisp memorial cross (♱) glyph on HTML5 canvas so PDF diagrams
 * never render missing-glyph boxes on devices without East Syriac font coverage.
 */
function drawMemorialCrossCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  height: number,
  color: string
) {
  const armW = height * 0.66;
  const barY = topY + height * 0.34;
  const strokeW = Math.max(1.2, height * 0.11);
  const dotR = Math.max(0.9, height * 0.085);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(centerX, topY + dotR);
  ctx.lineTo(centerX, topY + height - dotR);
  ctx.moveTo(centerX - armW / 2 + dotR, barY);
  ctx.lineTo(centerX + armW / 2 - dotR, barY);
  ctx.stroke();

  // Four terminal dots evoking ♱
  const tips: Array<[number, number]> = [
    [centerX, topY + dotR],
    [centerX, topY + height - dotR],
    [centerX - armW / 2 + dotR, barY],
    [centerX + armW / 2 - dotR, barY],
  ];
  for (const [tx, ty] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws a crisp vector memorial cross (♱) inside jsPDF pages (built-in
 * Helvetica/WinAnsiEncoding cannot encode U+2671 directly).
 */
function drawMemorialCrossPdf(
  pdf: jsPDF,
  centerX: number,
  baselineY: number,
  height: number,
  rgb: [number, number, number]
) {
  const topY = baselineY - height * 0.85;
  const armW = height * 0.66;
  const barY = topY + height * 0.34;
  const lineW = Math.max(0.22, height * 0.1);
  const dotR = Math.max(0.16, height * 0.085);

  pdf.setDrawColor(rgb[0], rgb[1], rgb[2]);
  pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
  pdf.setLineWidth(lineW);

  pdf.line(centerX, topY + dotR, centerX, topY + height - dotR);
  pdf.line(centerX - armW / 2 + dotR, barY, centerX + armW / 2 - dotR, barY);

  pdf.circle(centerX, topY + dotR, dotR, 'F');
  pdf.circle(centerX, topY + height - dotR, dotR, 'F');
  pdf.circle(centerX - armW / 2 + dotR, barY, dotR, 'F');
  pdf.circle(centerX + armW / 2 - dotR, barY, dotR, 'F');
}

async function renderTreeCanvas(
  family: FamilyMetadata,
  members: FamilyMember[]
): Promise<{ dataUrl: string; width: number; height: number }> {
  const layout = computeTreeLayout(members);
  const headerH = 92;
  const footerH = 48;
  const scale = 2; // High-DPI print clarity

  const canvasW = Math.max(960, Math.ceil(layout.width));
  const canvasH = Math.ceil(layout.height + headerH + footerH);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW * scale;
  canvas.height = canvasH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Gagal membuat kanvas untuk ekspor PDF.');

  ctx.scale(scale, scale);

  // Archival paper background
  ctx.fillStyle = '#F8F5EF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle dot grid inside tree area
  ctx.fillStyle = 'rgba(107, 98, 88, 0.14)';
  for (let gx = 24; gx < canvasW - 24; gx += 24) {
    for (let gy = headerH + 20; gy < canvasH - footerH - 12; gy += 24) {
      ctx.beginPath();
      ctx.arc(gx, gy, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Header band
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, headerH);
  ctx.strokeStyle = '#DDD4C6';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headerH);
  ctx.lineTo(canvasW, headerH);
  ctx.stroke();

  // Title & meta in header
  ctx.fillStyle = '#1F1B18';
  ctx.font = '600 28px Georgia, "Times New Roman", serif';
  ctx.fillText(family.title || 'Silsilah Keluarga', 40, 44);

  const deceasedCount = members.filter((m) => isMemberDeceased(m)).length;
  const genCount = new Set(members.map((m) => m.generation)).size;
  const todayText = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillStyle = '#6B6258';
  ctx.font = '500 12px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(
    `${members.length} Anggota  ·  ${genCount} Generasi  ·  ${deceasedCount} Telah Wafat  ·  Dicetak ${todayText}`,
    40,
    69
  );

  // Right watermark label
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1B4D3E';
  ctx.font = '600 12px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Arsip Silsilah Keluarga', canvasW - 40, 44);
  ctx.fillStyle = '#786F65';
  ctx.font = '400 11px "Helvetica Neue", Arial, sans-serif';
  const noteSuffix = ') sebelum nama menandakan telah meninggal dunia';
  const notePrefix = 'Tanda (';
  const suffixW = ctx.measureText(noteSuffix).width;
  const crossGap = 9;
  const prefixW = ctx.measureText(notePrefix).width;
  ctx.fillText(noteSuffix, canvasW - 40, 66);
  drawMemorialCrossCanvas(ctx, canvasW - 40 - suffixW - crossGap / 2, 56, 10, '#5C5349');
  ctx.fillText(notePrefix, canvasW - 40 - suffixW - crossGap, 66);
  void prefixW;
  ctx.textAlign = 'left';

  // Offset tree drawing below header
  ctx.save();
  ctx.translate(0, headerH);

  // Generation labels along left margin
  for (const band of layout.generationBands) {
    ctx.fillStyle = '#8C6239';
    ctx.font = '600 10px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(`GEN ${band.generation + 1}`, 16, band.y + band.height / 2 + 3);
  }

  // Parent-child connector lines
  ctx.strokeStyle = '#7D7265';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  for (const link of layout.parentChildLinks) {
    const p2d = new Path2D(link.pathD);
    ctx.stroke(p2d);
  }

  // Marriage connector lines
  for (const mLink of layout.marriageLinks) {
    ctx.strokeStyle = '#8C6239';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mLink.a.x + mLink.a.width, mLink.y);
    ctx.lineTo(mLink.b.x, mLink.y);
    ctx.stroke();

    // Small union ring knot
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(mLink.midX, mLink.midY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8C6239';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Preload unique avatar SVGs used in this tree
  const avatarCache = new Map<string, HTMLImageElement>();
  const uniqueKeys = new Set<string>();
  for (const n of layout.nodes) {
    uniqueKeys.add(`${n.member.roleIcon}|${isMemberDeceased(n.member) ? '1' : '0'}`);
  }
  await Promise.all(
    Array.from(uniqueKeys).map(async (key) => {
      const [role, dec] = key.split('|');
      const svgStr = buildRoleAvatarSvgString(role as RoleIconType, dec === '1', 56);
      const img = await loadSvgAsImage(svgStr);
      avatarCache.set(key, img);
    })
  );

  // Draw member cards
  for (const node of layout.nodes) {
    const m = node.member;
    const deceased = isMemberDeceased(m);
    const displayName = formatDisplayName(m);
    const roleMeta = getRoleIconMeta(m.roleIcon);

    // Subtle shadow
    ctx.fillStyle = 'rgba(31, 27, 24, 0.06)';
    drawRoundedRect(ctx, node.x + 1, node.y + 3, CARD_W, CARD_H, 10);
    ctx.fill();

    // Card surface
    ctx.fillStyle = deceased ? '#F1EEE8' : '#FFFFFF';
    drawRoundedRect(ctx, node.x, node.y, CARD_W, CARD_H, 10);
    ctx.fill();

    ctx.strokeStyle = deceased ? '#BDB5A9' : '#D9D0C3';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Avatar
    const img = avatarCache.get(`${m.roleIcon}|${deceased ? '1' : '0'}`);
    if (img) {
      ctx.drawImage(img, node.x + 12, node.y + 22, 52, 52);
    }

    // Role caption
    ctx.fillStyle = deceased ? '#6B635A' : '#8C6239';
    ctx.font = '600 9.5px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(roleMeta.shortLabel.toUpperCase(), node.x + 74, node.y + 26);

    // Full name (with vector ♱ prefix if deceased)
    ctx.fillStyle = deceased ? '#3A3531' : '#1F1B18';
    ctx.font = '600 13px Georgia, "Times New Roman", serif';
    if (deceased) {
      const cleanName = stripCrossPrefix(m.fullName);
      drawMemorialCrossCanvas(ctx, node.x + 78, node.y + 35, 11.5, '#3A3531');
      ctx.fillText(truncateText(ctx, cleanName, CARD_W - 99), node.x + 87, node.y + 46);
    } else {
      ctx.fillText(truncateText(ctx, displayName, CARD_W - 86), node.x + 74, node.y + 46);
    }

    // Lifespan
    ctx.fillStyle = '#5C5349';
    ctx.font = '500 10.5px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(truncateText(ctx, formatLifespan(m), CARD_W - 86), node.x + 74, node.y + 65);

    // Birth place
    if (m.birthPlace) {
      ctx.fillStyle = '#786F65';
      ctx.font = '400 10px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(truncateText(ctx, m.birthPlace, CARD_W - 86), node.x + 74, node.y + 82);
    }
  }

  ctx.restore();

  // Footer band
  ctx.strokeStyle = '#DDD4C6';
  ctx.beginPath();
  ctx.moveTo(40, canvasH - footerH);
  ctx.lineTo(canvasW - 40, canvasH - footerH);
  ctx.stroke();

  ctx.fillStyle = '#786F65';
  ctx.font = '400 11px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(
    'Bolang Family Tree  ·  Garis horizontal perunggu menandakan ikatan pernikahan  ·  Garis vertikal menandakan keturunan',
    40,
    canvasH - 20
  );

  return {
    dataUrl: canvas.toDataURL('image/png', 0.95),
    width: canvasW,
    height: canvasH,
  };
}

/**
 * Generates a complete multi-page printable PDF (Page 1: visual family tree diagram; Page 2+: member directory table).
 */
export async function buildFamilyTreePdfBlob(
  family: FamilyMetadata,
  members: FamilyMember[]
): Promise<{ blob: Blob; fileName: string }> {
  const safeSlug = (family.title || 'silsilah-keluarga')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${safeSlug || 'silsilah-keluarga'}-${dateStamp}.pdf`;

  const treeImg = await renderTreeCanvas(family, members);
  const aspect = treeImg.width / treeImg.height;
  const pageFormat = treeImg.width > 1600 ? 'a3' : 'a4';
  const orientation = aspect >= 0.95 ? 'landscape' : 'portrait';

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: pageFormat,
  });

  const pw = pdf.internal.pageSize.getWidth();
  const ph = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const availW = pw - margin * 2;
  const availH = ph - margin * 2;

  let drawW = availW;
  let drawH = drawW / aspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * aspect;
  }
  const offsetX = margin + (availW - drawW) / 2;
  const offsetY = margin + (availH - drawH) / 2;

  pdf.setFillColor(248, 245, 239);
  pdf.rect(0, 0, pw, ph, 'F');
  pdf.addImage(treeImg.dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');

  // Directory Pages (Portrait A4)
  if (members.length > 0) {
    pdf.addPage('a4', 'portrait');
    const dpW = pdf.internal.pageSize.getWidth();
    const dpH = pdf.internal.pageSize.getHeight();
    const byId = new Map<string, FamilyMember>();
    members.forEach((m) => byId.set(m.id, m));

    let y = 18;
    const drawDirHeader = (pageNum: number) => {
      pdf.setFont('times', 'bold');
      pdf.setFontSize(18);
      pdf.setTextColor(31, 27, 24);
      pdf.text(`Daftar Anggota — ${family.title}`, 14, 16);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(107, 98, 88);
      const legendPrefix = 'Tanda (';
      const legendSuffix = ') sebelum nama menandakan anggota telah meninggal dunia.';
      pdf.text(legendPrefix, 14, 22);
      const prefixW = pdf.getTextWidth(legendPrefix);
      drawMemorialCrossPdf(pdf, 14 + prefixW + 1.3, 22, 2.7, [107, 98, 88]);
      pdf.text(legendSuffix, 14 + prefixW + 2.6, 22);

      // Divider
      pdf.setDrawColor(216, 207, 194);
      pdf.setLineWidth(0.3);
      pdf.line(14, 25, dpW - 14, 25);

      // Table column headers
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(27, 77, 62);
      pdf.text('GEN', 14, 31);
      pdf.text('NAMA LENGKAP', 24, 31);
      pdf.text('JK', 72, 31);
      pdf.text('IKON', 80, 31);
      pdf.text('TEMPAT / TGL LAHIR', 102, 31);
      pdf.text('STATUS / WAFAT', 144, 31);
      pdf.text('ORANG TUA', 173, 31);
      pdf.line(14, 33, dpW - 14, 33);

      // Footer
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(120, 111, 101);
      pdf.text(`Bolang Family Tree  ·  Halaman ${pageNum}`, dpW / 2, dpH - 10, { align: 'center' });
    };

    let pageNum = 2;
    drawDirHeader(pageNum);
    y = 39;

    const sorted = [...members].sort((a, b) => {
      if (a.generation !== b.generation) return a.generation - b.generation;
      if (a.order !== b.order) return a.order - b.order;
      return a.fullName.localeCompare(b.fullName, 'id');
    });

    for (const m of sorted) {
      if (y > dpH - 18) {
        pdf.addPage('a4', 'portrait');
        pageNum++;
        drawDirHeader(pageNum);
        y = 39;
      }

      const deceased = isMemberDeceased(m);
      const birthInfo = [m.birthPlace, formatIndonesianDate(m.birthDate, true)].filter(Boolean).join(', ') || '-';
      const deathInfo = deceased
        ? `${getDeceasedLabel(m)}${m.deathDate ? `, ${formatIndonesianDate(m.deathDate, true)}` : ''}`
        : 'Hidup';
      const parentNames = m.parentIds
        .map((id) => byId.get(id))
        .filter((p): p is FamilyMember => Boolean(p))
        .map((p) => (isMemberDeceased(p) ? `Alm. ${stripCrossPrefix(p.fullName)}` : stripCrossPrefix(p.fullName)))
        .join(', ') || '-';

      pdf.setFont('helvetica', deceased ? 'bold' : 'normal');
      pdf.setFontSize(8.2);
      const nameRgb: [number, number, number] = deceased ? [70, 65, 60] : [31, 27, 24];
      pdf.setTextColor(nameRgb[0], nameRgb[1], nameRgb[2]);

      pdf.text(`${m.generation + 1}`, 15, y);
      if (deceased) {
        drawMemorialCrossPdf(pdf, 25.1, y, 2.5, nameRgb);
        pdf.text(pdf.splitTextToSize(stripCrossPrefix(m.fullName), 41.5)[0] || '', 27.6, y);
      } else {
        pdf.text(pdf.splitTextToSize(stripCrossPrefix(m.fullName), 45)[0] || '', 24, y);
      }

      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(92, 83, 73);
      pdf.text(m.gender, 73, y);
      pdf.text(getRoleIconMeta(m.roleIcon).shortLabel, 80, y);
      pdf.text(pdf.splitTextToSize(birthInfo, 40)[0] || '', 102, y);
      pdf.text(pdf.splitTextToSize(deathInfo, 27)[0] || '', 144, y);
      pdf.text(pdf.splitTextToSize(parentNames, 23)[0] || '', 173, y);

      pdf.setDrawColor(235, 229, 220);
      pdf.setLineWidth(0.2);
      pdf.line(14, y + 3, dpW - 14, y + 3);
      y += 8;
    }
  }

  return {
    blob: pdf.output('blob'),
    fileName,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
