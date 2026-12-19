import { getNationalMapGeometry } from '../data/mapGeometry.js';
import {
  EMPTY_MAP_FILL,
  formatTempText,
  getTempColor,
  isValidTemp,
  NEUTRAL_COLOR,
} from './bayesian.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPolygon(ctx, pts) {
  if (!pts.length) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
}

export async function renderCaptureCard(canvas, vm, userState, options = {}) {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed with fallback font
    }
  }

  const ratio = options.ratio === '1:1' ? '1:1' : '4:5';
  const theme = options.theme === 'dark' ? 'dark' : 'light';
  const is45 = ratio === '4:5';
  const W = 1080;
  const H = is45 ? 1350 : 1080;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dark = theme === 'dark';
  const fontFam = 'Pretendard, -apple-system, BlinkMacSystemFont, sans-serif';

  // 배경
  if (dark) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#101622');
    g.addColorStop(1, '#1B2234');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#F2F4F6';
    ctx.fillRect(0, 0, W, H);
  }

  const txtMain = dark ? '#FFFFFF' : '#191F28';
  const txtSub = dark ? '#B0B8C1' : '#4E5968';
  const txtCap = '#8B95A1';
  const padX = 54;
  const cardY = 54;
  const cardH = H - 108;

  drawRoundedRect(ctx, padX, cardY, W - padX * 2, cardH, 48);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(25,31,40,0.05)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 상단 헤더
  ctx.textAlign = 'left';
  ctx.fillStyle = dark ? '#60A5FA' : '#3182F6';
  ctx.font = `700 28px ${fontFam}`;
  ctx.fillText(vm.dateTag, padX + 50, cardY + 74);

  ctx.textAlign = 'right';
  ctx.fillStyle = txtSub;
  ctx.font = `700 28px ${fontFam}`;
  ctx.fillText('지금 현타 온도계', W - padX - 50, cardY + 74);

  // 대형 온도 + 한 줄 평 (null 안전)
  const hasTemp = isValidTemp(vm.avgTemp);
  const tempColor = hasTemp ? getTempColor(vm.avgTemp) : NEUTRAL_COLOR;
  const tempDisplay = hasTemp ? `${Math.round(vm.avgTemp)}℃` : '--℃';
  ctx.textAlign = 'center';
  ctx.fillStyle = tempColor;
  ctx.font = `800 ${is45 ? 160 : 124}px ${fontFam}`;
  ctx.fillText(tempDisplay, W / 2, cardY + (is45 ? 242 : 196));

  const summaryLine =
    vm.totalVotes > 0 && vm.topBtn
      ? `${vm.totalVotes.toLocaleString()}명 중 ${vm.topPct}%가 '${vm.topBtn.label}'`
      : '아직 집계 중 · 첫 온도를 남겨보세요';
  ctx.fillStyle = txtMain;
  ctx.font = `800 ${is45 ? 38 : 32}px ${fontFam}`;
  ctx.fillText(summaryLine, W / 2, cardY + (is45 ? 306 : 252));

  // 6시간 스파크라인 (Canvas 도형, null 안전)
  const spW = 540;
  const spH = 64;
  const spX = (W - spW) / 2;
  const spY = cardY + (is45 ? 336 : 274);
  const validPts = vm.sparkline
    .map((pt, i) => ({ i, v: pt.avgTemp }))
    .filter((p) => isValidTemp(p.v));

  if (validPts.length >= 2) {
    const vals = validPts.map((p) => p.v);
    const sMin = Math.min(...vals) - 4;
    const sMax = Math.max(...vals) + 4;
    const denom = Math.max(1, vm.sparkline.length - 1);
    const sPts = validPts.map((p) => [
      spX + (p.i / denom) * spW,
      spY + (1 - (p.v - sMin) / Math.max(1, sMax - sMin)) * (spH - 12) + 6,
    ]);
    ctx.beginPath();
    sPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.strokeStyle = tempColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([10, 10]);
    ctx.moveTo(spX, spY + spH / 2);
    ctx.lineTo(spX + spW, spY + spH / 2);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : '#CBD5E1';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // 미니 보로노이 지도 (본토 + 제주)
  const mapW = 340;
  const mapH = is45 ? 410 : 320;
  const mapX = (W - mapW) / 2;
  const mapY = spY + (is45 ? 88 : 74);
  const geom = getNationalMapGeometry(mapW, mapH, 16);
  const cityById = new Map(vm.natCities.map((c) => [c.id, c]));

  const drawClippedCells = (outlinePts, cells) => {
    ctx.save();
    ctx.translate(mapX, mapY);
    drawPolygon(ctx, outlinePts);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.1)' : '#E5E8EB';
    ctx.fill();
    ctx.clip();

    cells.forEach((cell) => {
      const city = cityById.get(cell.id);
      if (!city || !cell.poly.length) return;
      drawPolygon(ctx, cell.poly);
      if (city.displayTemp === null) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = dark ? '#3B4659' : EMPTY_MAP_FILL;
      } else {
        ctx.globalAlpha = city.isFallback ? 0.45 : 0.94;
        ctx.fillStyle = getTempColor(city.displayTemp);
      }
      ctx.fill();
    });
    ctx.restore();
  };

  drawClippedCells(geom.mainlandPts, geom.cellsMain);
  drawClippedCells(geom.jejuPts, geom.cellsJeju);

  // 울릉도 · 독도
  const gyeongbukTemp = vm.provinces?.['경상북도']?.avgTemp ?? null;
  const islandFill = gyeongbukTemp === null ? (dark ? '#4B5563' : EMPTY_MAP_FILL) : getTempColor(gyeongbukTemp);
  ctx.save();
  ctx.translate(mapX, mapY);
  ctx.fillStyle = islandFill;
  ctx.beginPath();
  ctx.arc(geom.ulleung[0], geom.ulleung[1], 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(geom.dokdo[0], geom.dokdo[1], 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 도장 스탬프
  const votedBtn = userState?.selectedVoteId ? vm.getMoodBtn(userState.selectedVoteId) : null;
  const stampText = votedBtn ? `나는 [${votedBtn.label}] 찍음` : '지금 내 온도 체크 중';
  ctx.save();
  ctx.translate(W / 2 + 215, mapY + 120);
  ctx.rotate(-0.16);
  ctx.font = `800 24px ${fontFam}`;
  const stW = Math.max(250, ctx.measureText(stampText).width + 44);
  drawRoundedRect(ctx, -stW / 2, -28, stW, 56, 16);
  ctx.fillStyle = dark ? 'rgba(16,22,34,0.88)' : 'rgba(255,255,255,0.96)';
  ctx.fill();
  ctx.strokeStyle = tempColor;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = tempColor;
  ctx.textAlign = 'center';
  ctx.fillText(stampText, 0, 9);
  ctx.restore();

  // 하단 핵심 2칩 (TOP 1 도시 + 1순위 이유 태그)
  const chipY = mapY + mapH + (is45 ? 36 : 22);
  const chipW = 412;
  const chipH = 82;
  const drawChip = (x, label, value, accentColor) => {
    drawRoundedRect(ctx, x, chipY, chipW, chipH, 20);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : '#F2F4F6';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = txtCap;
    ctx.font = `600 21px ${fontFam}`;
    ctx.fillText(label, x + 24, chipY + 32);
    ctx.fillStyle = accentColor || txtMain;
    ctx.font = `800 27px ${fontFam}`;
    ctx.fillText(value, x + 24, chipY + 64);
  };

  const hotVal = vm.hottestRegion
    ? `${vm.hottestRegion.name} ${formatTempText(vm.hottestRegion.adjustedTemp, 1)}`
    : '집계 중 (5명 이상)';
  const hotColor = vm.hottestRegion ? getTempColor(vm.hottestRegion.adjustedTemp) : txtSub;
  const reasonVal = vm.topReasonLabel || '집계 중';

  drawChip(padX + 50, '가장 뜨거운 도시 (보정)', hotVal, hotColor);
  drawChip(W - padX - 50 - chipW, '1순위 이유 태그', reasonVal, txtMain);

  // 하단 브랜드 텍스트 (외부 이탈 URL 금지)
  ctx.textAlign = 'center';
  ctx.fillStyle = txtCap;
  ctx.font = `600 24px ${fontFam}`;
  ctx.fillText('토스 · 지금 현타 온도계', W / 2, H - cardY - 40);
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

