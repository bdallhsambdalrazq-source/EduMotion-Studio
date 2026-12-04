import type {
  AnimatedChartConfig,
  AppLanguage,
  InteractiveMapConfig,
  ProcessDiagramConfig,
  ScienceSimulationConfig,
} from '../types/studio';
import { formatMixedRtlText } from './arabicTextTools';

function drawAcademicCardFrame(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  scaleFactor: number,
  title: string,
  badgeText: string,
  lang: AppLanguage,
  accentHex: string,
  isSelected?: boolean
): number {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 16 * scaleFactor);
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#F59E0B' : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = (isSelected ? 3 : 2) * scaleFactor;
  ctx.stroke();

  const headerH = 44 * scaleFactor;
  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.beginPath();
  ctx.roundRect(boxX + 4 * scaleFactor, boxY + 4 * scaleFactor, boxW - 8 * scaleFactor, headerH, [
    12 * scaleFactor,
    12 * scaleFactor,
    4 * scaleFactor,
    4 * scaleFactor,
  ]);
  ctx.fill();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(
    lang === 'ar' ? boxX + boxW - 22 * scaleFactor : boxX + 22 * scaleFactor,
    boxY + 4 * scaleFactor + headerH / 2,
    6 * scaleFactor,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = lang === 'ar' ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${Math.round(18 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    formatMixedRtlText(title),
    lang === 'ar' ? boxX + boxW - 38 * scaleFactor : boxX + 38 * scaleFactor,
    boxY + 4 * scaleFactor + headerH / 2,
    boxW * 0.65
  );

  ctx.textAlign = lang === 'ar' ? 'left' : 'right';
  ctx.fillStyle = accentHex;
  ctx.font = `700 ${Math.round(13 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    formatMixedRtlText(badgeText),
    lang === 'ar' ? boxX + 18 * scaleFactor : boxX + boxW - 18 * scaleFactor,
    boxY + 4 * scaleFactor + headerH / 2,
    boxW * 0.25
  );

  return boxY + headerH + 10 * scaleFactor;
}

export function renderAnimatedChart(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chart: AnimatedChartConfig,
  localTimeSec: number,
  lang: AppLanguage,
  isSelected?: boolean
): void {
  if (localTimeSec < chart.startTimeSec || localTimeSec > chart.startTimeSec + chart.durationSec) {
    return;
  }
  const scaleFactor = Math.min(width, height) / 720 || width / 1280;
  const elapsed = Math.max(0, localTimeSec - chart.startTimeSec);
  const animProgress = Math.max(0.12, Math.min(1, elapsed / 1.4));

  const boxW = (chart.width / 100) * width;
  const boxH = (chart.height / 100) * height;
  const boxX = (chart.x / 100) * width - boxW / 2;
  const boxY = (chart.y / 100) * height - boxH / 2;

  ctx.save();
  const badgeMap: Record<AnimatedChartConfig['chartType'], string> = {
    bar: lang === 'ar' ? 'رسم أعمدة' : 'Bar Chart',
    line: lang === 'ar' ? 'منحنى نمو' : 'Line Chart',
    pie: lang === 'ar' ? 'توزيع نسبي' : 'Pie Chart',
    comparison_table: lang === 'ar' ? 'جدول مقارنة' : 'Comparison Table',
  };

  const contentTop = drawAcademicCardFrame(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    scaleFactor,
    chart.title,
    badgeMap[chart.chartType],
    lang,
    '#38BDF8',
    isSelected
  );

  const legendH = 26 * scaleFactor;
  const padX = 24 * scaleFactor;
  const plotX = boxX + padX;
  const plotY = contentTop + 6 * scaleFactor;
  const plotW = boxW - padX * 2;
  const plotH = boxY + boxH - plotY - legendH - 16 * scaleFactor;

  const categories = chart.categories.length > 0 ? chart.categories : ['A', 'B', 'C'];
  const seriesList = chart.series.length > 0 ? chart.series : [];
  const allVals = seriesList.flatMap((s) => s.values);
  const maxVal = Math.max(10, ...allVals, 1);

  if (chart.chartType === 'comparison_table') {
    const colCount = Math.max(2, seriesList.length + 1);
    const rowCount = categories.length + 1;
    const cellW = plotW / colCount;
    const cellH = Math.min(46 * scaleFactor, plotH / rowCount);

    for (let r = 0; r < rowCount; r += 1) {
      const rowReveal = r === 0 ? 1 : Math.max(0, Math.min(1, (elapsed - r * 0.25) / 0.4));
      if (rowReveal <= 0.05) continue;
      ctx.save();
      ctx.globalAlpha = rowReveal;
      const ry = plotY + r * cellH;
      ctx.fillStyle = r === 0 ? 'rgba(56, 189, 248, 0.22)' : r % 2 === 0 ? 'rgba(30, 41, 59, 0.65)' : 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(plotX, ry, plotW, cellH - 3 * scaleFactor);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${r === 0 ? 700 : 600} ${Math.round(14 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;

      if (r === 0) {
        ctx.fillStyle = '#BAE6FD';
        ctx.fillText(lang === 'ar' ? 'البند' : 'Item', plotX + cellW * 0.5, ry + cellH / 2, cellW - 8);
        seriesList.forEach((s, si) => {
          ctx.fillStyle = s.color || '#F8FAFC';
          ctx.fillText(
            formatMixedRtlText(s.name),
            plotX + cellW * (si + 1.5),
            ry + cellH / 2,
            cellW - 8
          );
        });
      } else {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(
          formatMixedRtlText(categories[r - 1] ?? ''),
          plotX + cellW * 0.5,
          ry + cellH / 2,
          cellW - 8
        );
        seriesList.forEach((s, si) => {
          const val = s.values[r - 1] ?? 0;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(
            `${val}${chart.unit ? ` ${chart.unit}` : ''}`,
            plotX + cellW * (si + 1.5),
            ry + cellH / 2,
            cellW - 8
          );
        });
      }
      ctx.restore();
    }
  } else if (chart.chartType === 'pie') {
    const firstSeries = seriesList[0];
    const vals = (firstSeries?.values ?? [40, 35, 25]).map((v) => Math.max(0.01, v));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const piePalette = ['#38BDF8', '#F59E0B', '#22C55E', '#A855F7', '#F43F5E', '#14B8A6'];
    const radius = Math.min(plotW * 0.28, plotH * 0.44);
    const cx = plotX + plotW * 0.34;
    const cy = plotY + plotH * 0.5;
    let startAngle = -Math.PI / 2;

    vals.forEach((val, idx) => {
      const sliceAngle = (val / total) * Math.PI * 2 * animProgress;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
      ctx.closePath();
      ctx.fillStyle = piePalette[idx % piePalette.length];
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2 * scaleFactor;
      ctx.stroke();
      startAngle += sliceAngle;
    });

    // Donut inner hole
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    // Category labels on right
    categories.forEach((cat, idx) => {
      const ly = plotY + 24 * scaleFactor + idx * 30 * scaleFactor;
      if (ly > plotY + plotH) return;
      const lx = plotX + plotW * 0.65;
      ctx.fillStyle = piePalette[idx % piePalette.length];
      ctx.fillRect(lx, ly - 6 * scaleFactor, 12 * scaleFactor, 12 * scaleFactor);
      ctx.fillStyle = '#E2E8F0';
      ctx.textAlign = 'left';
      ctx.font = `600 ${Math.round(14 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
      const pct = Math.round(((vals[idx] ?? 0) / total) * 100);
      ctx.fillText(
        formatMixedRtlText(`${cat} (${pct}%)`),
        lx + 18 * scaleFactor,
        ly,
        plotW * 0.33
      );
    });
  } else {
    // Grid lines
    const chartLeft = plotX + 42 * scaleFactor;
    const chartBottom = plotY + plotH - 28 * scaleFactor;
    const chartW = plotW - 54 * scaleFactor;
    const chartH = plotH - 42 * scaleFactor;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1 * scaleFactor;
    for (let g = 0; g <= 4; g += 1) {
      const gy = chartBottom - (g / 4) * chartH;
      ctx.beginPath();
      ctx.moveTo(chartLeft, gy);
      ctx.lineTo(chartLeft + chartW, gy);
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'right';
      ctx.font = `600 ${Math.round(11 * scaleFactor)}px monospace`;
      ctx.fillText(`${Math.round((g / 4) * maxVal)}`, chartLeft - 8 * scaleFactor, gy);
    }

    const catCount = categories.length;
    const groupW = chartW / Math.max(1, catCount);

    if (chart.chartType === 'bar') {
      const serCount = Math.max(1, seriesList.length);
      const barW = Math.min(34 * scaleFactor, (groupW * 0.68) / serCount);

      categories.forEach((cat, ci) => {
        const groupCenter = chartLeft + (ci + 0.5) * groupW;
        const stagger = Math.max(0.08, Math.min(1, (elapsed - ci * 0.14) / 0.85));

        seriesList.forEach((ser, si) => {
          const val = ser.values[ci] ?? 0;
          const barH = (val / maxVal) * chartH * stagger;
          const bx = groupCenter - (serCount * barW) / 2 + si * barW + 2 * scaleFactor;
          const by = chartBottom - barH;

          ctx.fillStyle = ser.color || '#38BDF8';
          ctx.beginPath();
          ctx.roundRect(bx, by, Math.max(4, barW - 4 * scaleFactor), barH, [
            6 * scaleFactor,
            6 * scaleFactor,
            0,
            0,
          ]);
          ctx.fill();

          if (stagger > 0.65) {
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.font = `700 ${Math.round(11 * scaleFactor)}px sans-serif`;
            ctx.fillText(`${val}`, bx + (barW - 4 * scaleFactor) / 2, by - 10 * scaleFactor);
          }
        });

        ctx.fillStyle = '#CBD5E1';
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(12 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
        ctx.fillText(formatMixedRtlText(cat), groupCenter, chartBottom + 16 * scaleFactor, groupW * 0.9);
      });
    } else {
      // Line chart
      categories.forEach((cat, ci) => {
        const px = chartLeft + (ci + 0.5) * groupW;
        ctx.fillStyle = '#CBD5E1';
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(12 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
        ctx.fillText(formatMixedRtlText(cat), px, chartBottom + 16 * scaleFactor, groupW * 0.9);
      });

      seriesList.forEach((ser) => {
        const pts = categories.map((_, ci) => ({
          x: chartLeft + (ci + 0.5) * groupW,
          y: chartBottom - ((ser.values[ci] ?? 0) / maxVal) * chartH,
        }));
        const maxSeg = Math.max(1, pts.length - 1);
        const drawCount = animProgress * maxSeg;

        ctx.strokeStyle = ser.color || '#38BDF8';
        ctx.lineWidth = 3.5 * scaleFactor;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          if (idx === 0) {
            ctx.moveTo(pt.x, pt.y);
          } else if (idx <= drawCount) {
            ctx.lineTo(pt.x, pt.y);
          } else if (idx - 1 < drawCount) {
            const frac = drawCount - (idx - 1);
            const prev = pts[idx - 1];
            ctx.lineTo(prev.x + (pt.x - prev.x) * frac, prev.y + (pt.y - prev.y) * frac);
          }
        });
        ctx.stroke();

        pts.forEach((pt, idx) => {
          if (idx <= drawCount + 0.05) {
            ctx.fillStyle = ser.color || '#38BDF8';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5 * scaleFactor, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#F8FAFC';
            ctx.font = `700 ${Math.round(11 * scaleFactor)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`${ser.values[idx] ?? 0}`, pt.x, pt.y - 12 * scaleFactor);
          }
        });
      });
    }
  }

  // Series Legend Footer
  if (seriesList.length > 0 && chart.chartType !== 'pie') {
    const legY = boxY + boxH - 16 * scaleFactor;
    let legX = boxX + 24 * scaleFactor;
    ctx.textAlign = 'left';
    ctx.font = `600 ${Math.round(12 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
    seriesList.forEach((s) => {
      ctx.fillStyle = s.color || '#38BDF8';
      ctx.fillRect(legX, legY - 5 * scaleFactor, 10 * scaleFactor, 10 * scaleFactor);
      ctx.fillStyle = '#E2E8F0';
      const label = formatMixedRtlText(s.name);
      ctx.fillText(label, legX + 14 * scaleFactor, legY);
      legX += ctx.measureText(label).width + 32 * scaleFactor;
    });
  }

  ctx.restore();
}

function drawLandmassPolygons(
  ctx: CanvasRenderingContext2D,
  mapX: number,
  mapY: number,
  mapW: number,
  mapH: number,
  region: InteractiveMapConfig['region'],
  scaleFactor: number
): void {
  const toPx = (nx: number, ny: number): [number, number] => [
    mapX + (nx / 100) * mapW,
    mapY + (ny / 100) * mapH,
  ];

  const drawPoly = (pts: Array<[number, number]>, fill: string, stroke: string) => {
    if (pts.length < 3) return;
    ctx.beginPath();
    pts.forEach(([nx, ny], i) => {
      const [px, py] = toPx(nx, ny);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6 * scaleFactor;
    ctx.stroke();
  };

  if (region === 'arab_world') {
    // North Africa
    drawPoly(
      [[10, 32], [28, 28], [46, 33], [58, 36], [59, 64], [38, 66], [12, 58]],
      '#1E4E46',
      '#34D399'
    );
    // Arabian Peninsula & Levant
    drawPoly(
      [[60, 26], [70, 24], [78, 36], [85, 50], [74, 70], [63, 66], [60, 40]],
      '#25584E',
      '#34D399'
    );
  } else if (region === 'egypt_nile') {
    drawPoly(
      [[24, 16], [76, 16], [80, 42], [74, 84], [24, 84]],
      '#234E52',
      '#38BDF8'
    );
    // Sinai triangle
    drawPoly([[68, 18], [82, 20], [76, 42]], '#2C5E58', '#34D399');
    // Animated Nile river & Delta
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4 * scaleFactor;
    ctx.beginPath();
    const [nx0, ny0] = toPx(54, 84);
    const [nx1, ny1] = toPx(50, 52);
    const [nx2, ny2] = toPx(52, 28);
    ctx.moveTo(nx0, ny0);
    ctx.quadraticCurveTo(nx1, ny1, nx2, ny2);
    ctx.stroke();
    // Delta branches
    ctx.lineWidth = 2.5 * scaleFactor;
    const [dxL, dyL] = toPx(44, 16);
    const [dxR, dyR] = toPx(60, 16);
    ctx.beginPath();
    ctx.moveTo(nx2, ny2);
    ctx.lineTo(dxL, dyL);
    ctx.moveTo(nx2, ny2);
    ctx.lineTo(dxR, dyR);
    ctx.stroke();
  } else if (region === 'gulf') {
    drawPoly(
      [[18, 18], [52, 16], [76, 38], [86, 62], [64, 82], [20, 74]],
      '#25584E',
      '#34D399'
    );
  } else if (region === 'europe') {
    drawPoly(
      [[18, 66], [24, 42], [40, 20], [68, 18], [82, 36], [76, 70], [50, 74], [36, 60]],
      '#1E4958',
      '#60A5FA'
    );
  } else if (region === 'world') {
    // Stylized continents
    drawPoly([[10, 22], [28, 20], [32, 42], [18, 46]], '#1E4E46', '#34D399'); // N America
    drawPoly([[24, 52], [36, 54], [32, 82], [22, 76]], '#1E4E46', '#34D399'); // S America
    drawPoly([[44, 20], [62, 18], [60, 38], [46, 36]], '#1E4958', '#60A5FA'); // Europe
    drawPoly([[45, 40], [60, 40], [58, 76], [46, 68]], '#25584E', '#34D399'); // Africa
    drawPoly([[62, 20], [90, 22], [86, 54], [64, 50]], '#234E52', '#34D399'); // Asia
    drawPoly([[74, 64], [88, 64], [86, 80], [74, 78]], '#25584E', '#34D399'); // Australia
  }
}

export function renderInteractiveMap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  map: InteractiveMapConfig,
  localTimeSec: number,
  lang: AppLanguage,
  isSelected?: boolean
): void {
  if (localTimeSec < map.startTimeSec || localTimeSec > map.startTimeSec + map.durationSec) {
    return;
  }
  const scaleFactor = Math.min(width, height) / 720 || width / 1280;
  const elapsed = Math.max(0, localTimeSec - map.startTimeSec);

  const boxW = (map.width / 100) * width;
  const boxH = (map.height / 100) * height;
  const boxX = (map.x / 100) * width - boxW / 2;
  const boxY = (map.y / 100) * height - boxH / 2;

  ctx.save();
  const contentTop = drawAcademicCardFrame(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    scaleFactor,
    map.title,
    map.highlightLabel || (lang === 'ar' ? 'خريطة تفاعلية' : 'Interactive Map'),
    lang,
    '#34D399',
    isSelected
  );

  const mapX = boxX + 18 * scaleFactor;
  const mapY = contentTop;
  const mapW = boxW - 36 * scaleFactor;
  const mapH = boxY + boxH - mapY - 18 * scaleFactor;

  // Sea background + coordinate graticule
  ctx.fillStyle = '#082F49';
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 10 * scaleFactor);
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
  ctx.lineWidth = 1 * scaleFactor;
  for (let i = 1; i < 6; i += 1) {
    const gx = mapX + (i / 6) * mapW;
    ctx.beginPath();
    ctx.moveTo(gx, mapY);
    ctx.lineTo(gx, mapY + mapH);
    ctx.stroke();
  }
  for (let j = 1; j < 4; j += 1) {
    const gy = mapY + (j / 4) * mapH;
    ctx.beginPath();
    ctx.moveTo(mapX, gy);
    ctx.lineTo(mapX + mapW, gy);
    ctx.stroke();
  }

  drawLandmassPolygons(ctx, mapX, mapY, mapW, mapH, map.region, scaleFactor);

  // Routes between markers
  const markerById = new Map(map.markers.map((m) => [m.id, m]));
  const routeAnim = Math.max(0.15, Math.min(1, elapsed / 1.8));
  for (const rt of map.routes) {
    const fromM = markerById.get(rt.fromMarkerId);
    const toM = markerById.get(rt.toMarkerId);
    if (!fromM || !toM) continue;
    const x1 = mapX + (fromM.x / 100) * mapW;
    const y1 = mapY + (fromM.y / 100) * mapH;
    const x2 = mapX + (toM.x / 100) * mapW;
    const y2 = mapY + (toM.y / 100) * mapH;
    const cx = (x1 + x2) / 2;
    const cy = Math.min(y1, y2) - 24 * scaleFactor;

    ctx.save();
    ctx.strokeStyle = rt.color || '#FBBF24';
    ctx.lineWidth = 2.6 * scaleFactor;
    ctx.setLineDash([8 * scaleFactor, 6 * scaleFactor]);
    ctx.lineDashOffset = -elapsed * 22 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const tx = x1 + (x2 - x1) * routeAnim;
    const ty = y1 + (y2 - y1) * routeAnim;
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  // Animated sequenced pins
  const sortedMarkers = [...map.markers].sort((a, b) => a.stepOrder - b.stepOrder);
  sortedMarkers.forEach((m, idx) => {
    const revealAt = idx * 0.45;
    if (elapsed < revealAt) return;
    const pop = Math.min(1, (elapsed - revealAt) / 0.35);
    const px = mapX + (m.x / 100) * mapW;
    const py = mapY + (m.y / 100) * mapH;
    const pulse = 1 + Math.sin(localTimeSec * 4 + idx) * 0.2;

    // Pulse ring
    ctx.strokeStyle = m.color || '#38BDF8';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.globalAlpha = 0.45 * pop;
    ctx.beginPath();
    ctx.arc(px, py, 14 * pulse * scaleFactor, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = pop;
    ctx.fillStyle = m.color || '#38BDF8';
    ctx.beginPath();
    ctx.arc(px, py, 7.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8 * scaleFactor;
    ctx.stroke();

    // Label pill
    ctx.font = `700 ${Math.round(13 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
    const lbl = formatMixedRtlText(`${m.stepOrder}. ${m.label}`);
    const lblW = ctx.measureText(lbl).width + 16 * scaleFactor;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(px - lblW / 2, py - 30 * scaleFactor, lblW, 20 * scaleFactor, 6 * scaleFactor);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, px, py - 20 * scaleFactor);
    ctx.globalAlpha = 1;
  });

  ctx.restore();
}

export function renderScienceSimulation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sim: ScienceSimulationConfig,
  localTimeSec: number,
  lang: AppLanguage,
  isSelected?: boolean
): void {
  if (localTimeSec < sim.startTimeSec || localTimeSec > sim.startTimeSec + sim.durationSec) {
    return;
  }
  const scaleFactor = Math.min(width, height) / 720 || width / 1280;
  const boxW = (sim.width / 100) * width;
  const boxH = (sim.height / 100) * height;
  const boxX = (sim.x / 100) * width - boxW / 2;
  const boxY = (sim.y / 100) * height - boxH / 2;

  ctx.save();
  const contentTop = drawAcademicCardFrame(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    scaleFactor,
    sim.title,
    lang === 'ar' ? 'مختبر محاكاة تفاعلي' : 'Interactive Lab',
    lang,
    '#A855F7',
    isSelected
  );

  const areaX = boxX + 22 * scaleFactor;
  const areaY = contentTop + 4 * scaleFactor;
  const areaW = boxW - 44 * scaleFactor;
  const areaH = boxY + boxH - areaY - 42 * scaleFactor;

  if (sim.simType === 'electric_circuit') {
    const V = Math.max(1, sim.paramAValue || 12);
    const R = Math.max(0.5, sim.paramBValue || 4);
    const I = V / R;
    const speed = Math.min(4, 0.4 + I * 0.35);

    const loopX = areaX + areaW * 0.14;
    const loopY = areaY + areaH * 0.18;
    const loopW = areaW * 0.72;
    const loopH = areaH * 0.64;

    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 4 * scaleFactor;
    ctx.strokeRect(loopX, loopY, loopW, loopH);

    // Battery on left
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(loopX - 18 * scaleFactor, loopY + loopH * 0.35, 36 * scaleFactor, loopH * 0.3);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(loopX - 16 * scaleFactor, loopY + loopH * 0.44);
    ctx.lineTo(loopX + 16 * scaleFactor, loopY + loopH * 0.44);
    ctx.moveTo(loopX - 8 * scaleFactor, loopY + loopH * 0.56);
    ctx.lineTo(loopX + 8 * scaleFactor, loopY + loopH * 0.56);
    ctx.stroke();

    // Glowing Bulb on top center
    const bulbX = loopX + loopW * 0.5;
    const bulbY = loopY;
    const glowAlpha = Math.min(0.85, 0.2 + I * 0.12);
    const rad = ctx.createRadialGradient(bulbX, bulbY, 4, bulbX, bulbY, 44 * scaleFactor);
    rad.addColorStop(0, `rgba(253, 224, 71, ${glowAlpha})`);
    rad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(bulbX, bulbY, 44 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(bulbX, bulbY, 14 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    // Resistor zig-zag on bottom
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(bulbX - 36 * scaleFactor, loopY + loopH - 12 * scaleFactor, 72 * scaleFactor, 24 * scaleFactor);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5 * scaleFactor;
    ctx.strokeRect(bulbX - 36 * scaleFactor, loopY + loopH - 12 * scaleFactor, 72 * scaleFactor, 24 * scaleFactor);

    // Animated electrons around perimeter
    const perimeter = 2 * (loopW + loopH);
    const numElectrons = 10;
    for (let e = 0; e < numElectrons; e += 1) {
      const dist = ((e / numElectrons) * perimeter + localTimeSec * speed * 140 * scaleFactor) % perimeter;
      let ex = loopX;
      let ey = loopY;
      if (dist < loopW) {
        ex = loopX + dist;
        ey = loopY;
      } else if (dist < loopW + loopH) {
        ex = loopX + loopW;
        ey = loopY + (dist - loopW);
      } else if (dist < 2 * loopW + loopH) {
        ex = loopX + loopW - (dist - (loopW + loopH));
        ey = loopY + loopH;
      } else {
        ex = loopX;
        ey = loopY + loopH - (dist - (2 * loopW + loopH));
      }
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5 * scaleFactor, 0, Math.PI * 2);
      ctx.fill();
    }

    if (sim.showFormulas) {
      ctx.fillStyle = '#FEF08A';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(16 * scaleFactor)}px monospace`;
      ctx.fillText(`V=${V}V  |  R=${R}Ω  →  I = V/R = ${I.toFixed(2)} A`, areaX + areaW / 2, areaY + areaH * 0.52);
    }
  } else if (sim.simType === 'pendulum_gravity') {
    const lengthNorm = Math.max(20, Math.min(100, sim.paramAValue || 60));
    const gravity = Math.max(1, sim.paramBValue || 9.8);
    const omega = Math.sqrt(gravity / (lengthNorm * 0.035));
    const maxAngle = 0.55;
    const theta = maxAngle * Math.cos(omega * localTimeSec);

    const pivotX = areaX + areaW * 0.5;
    const pivotY = areaY + 18 * scaleFactor;
    const rodLen = (areaH * 0.68) * (0.45 + 0.55 * (lengthNorm / 100));
    const bobX = pivotX + Math.sin(theta) * rodLen;
    const bobY = pivotY + Math.cos(theta) * rodLen;

    // Arc trail
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.setLineDash([5 * scaleFactor, 5 * scaleFactor]);
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, rodLen, Math.PI / 2 - maxAngle, Math.PI / 2 + maxAngle);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(bobX, bobY, 18 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    if (sim.showFormulas) {
      const period = 2 * Math.PI * Math.sqrt((lengthNorm / 100) / gravity);
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(14 * scaleFactor)}px monospace`;
      ctx.fillText(`T = 2π·√(L/g) ≈ ${period.toFixed(2)}s  (g=${gravity})`, pivotX, areaY + areaH - 6 * scaleFactor);
    }
  } else if (sim.simType === 'optics_refraction') {
    const midY = areaY + areaH * 0.5;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fillRect(areaX, midY, areaW, areaH * 0.5);

    const hitX = areaX + areaW * 0.5;
    const n1 = 1.0;
    const n2 = Math.max(1.1, Math.min(2.4, (sim.paramBValue || 15) / 10));
    const theta1 = ((sim.paramAValue || 42) * Math.PI) / 180;
    const theta2 = Math.asin(Math.min(0.98, (n1 / n2) * Math.sin(theta1)));

    // Normal dashed line
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.setLineDash([5 * scaleFactor, 5 * scaleFactor]);
    ctx.beginPath();
    ctx.moveTo(hitX, areaY + 10 * scaleFactor);
    ctx.lineTo(hitX, areaY + areaH - 10 * scaleFactor);
    ctx.stroke();
    ctx.setLineDash([]);

    // Incident + Refracted laser ray
    const rayLen = areaH * 0.44;
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 3.5 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(hitX - Math.sin(theta1) * rayLen, midY - Math.cos(theta1) * rayLen);
    ctx.lineTo(hitX, midY);
    ctx.lineTo(hitX + Math.sin(theta2) * rayLen, midY + Math.cos(theta2) * rayLen);
    ctx.stroke();

    if (sim.showFormulas) {
      ctx.fillStyle = '#FEF08A';
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(13 * scaleFactor)}px monospace`;
      ctx.fillText(`n₁·sin(θ₁) = n₂·sin(θ₂)  | n₂=${n2.toFixed(2)}`, areaX + 12 * scaleFactor, areaY + 20 * scaleFactor);
    }
  } else if (sim.simType === 'states_of_matter') {
    const temp = Math.max(0, Math.min(100, sim.paramAValue || 55));
    const jitter = temp > 70 ? 18 : temp > 35 ? 8 : 2.2;
    const spread = temp > 70 ? 1.0 : temp > 35 ? 0.55 : 0.25;
    const rows = 4;
    const cols = 6;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const baseX = areaX + areaW * (0.24 + (c / cols) * 0.52 * (0.6 + spread * 0.5));
        const baseY =
          areaY +
          areaH * (temp > 70 ? 0.22 + (r / rows) * 0.65 : 0.48 + (r / rows) * 0.36);
        const mx = baseX + Math.sin(localTimeSec * (3 + temp * 0.08) + idx * 1.7) * jitter * scaleFactor;
        const my = baseY + Math.cos(localTimeSec * (3.4 + temp * 0.08) + idx * 2.1) * jitter * scaleFactor;
        ctx.fillStyle = temp > 70 ? '#FB7185' : temp > 35 ? '#38BDF8' : '#A78BFA';
        ctx.beginPath();
        ctx.arc(mx, my, 8 * scaleFactor, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(14 * scaleFactor)}px Cairo, sans-serif`;
    const stateLabel =
      temp > 70
        ? lang === 'ar' ? 'الحالة الغازية (طاقة حركة عالية)' : 'Gas State (High Kinetic Energy)'
        : temp > 35
        ? lang === 'ar' ? 'الحالة السائلة (انزلاق الجزيئات)' : 'Liquid State'
        : lang === 'ar' ? 'الحالة الصلبة (ترابط بلوري)' : 'Solid State';
    ctx.fillText(stateLabel, areaX + areaW / 2, areaY + 20 * scaleFactor);
  } else if (sim.simType === 'photosynthesis') {
    const sunX = areaX + areaW * 0.16;
    const sunY = areaY + areaH * 0.22;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 22 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    // Leaf silhouette
    const leafX = areaX + areaW * 0.56;
    const leafY = areaY + areaH * 0.58;
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.ellipse(leafX, leafY, areaW * 0.22, areaH * 0.24, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Animated light photons & O2 bubbles
    for (let i = 0; i < 4; i += 1) {
      const p = ((localTimeSec * 0.6 + i * 0.25) % 1);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(sunX + (leafX - sunX) * p, sunY + (leafY - sunY) * p, 4 * scaleFactor, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(leafX + 20 * i * scaleFactor, leafY - p * 60 * scaleFactor, 4.5 * scaleFactor, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sim.showFormulas) {
      ctx.fillStyle = '#DCFCE7';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(13 * scaleFactor)}px monospace`;
      ctx.fillText('6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂', areaX + areaW / 2, areaY + areaH - 6 * scaleFactor);
    }
  } else {
    // accounting_balance
    const assets = Math.max(10, sim.paramAValue || 100);
    const liabPlusEq = Math.max(10, sim.paramBValue || 100);
    const diff = (assets - liabPlusEq) / Math.max(assets, liabPlusEq);
    const tilt = Math.max(-0.28, Math.min(0.28, -diff * 0.4));

    const pivotX = areaX + areaW * 0.5;
    const pivotY = areaY + areaH * 0.45;
    const beamLen = areaW * 0.32;

    // Fulcrum triangle
    ctx.fillStyle = '#64748B';
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(pivotX - 24 * scaleFactor, pivotY + 60 * scaleFactor);
    ctx.lineTo(pivotX + 24 * scaleFactor, pivotY + 60 * scaleFactor);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(tilt);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 4 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(-beamLen, 0);
    ctx.lineTo(beamLen, 0);
    ctx.stroke();

    // Left Pan (Assets)
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.roundRect(-beamLen - 44 * scaleFactor, 12 * scaleFactor, 88 * scaleFactor, 34 * scaleFactor, 8 * scaleFactor);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(13 * scaleFactor)}px Cairo, sans-serif`;
    ctx.fillText(`${lang === 'ar' ? 'الأصول' : 'Assets'}: ${assets}`, -beamLen, 34 * scaleFactor);

    // Right Pan (Liabilities + Equity)
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.roundRect(beamLen - 54 * scaleFactor, 12 * scaleFactor, 108 * scaleFactor, 34 * scaleFactor, 8 * scaleFactor);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`${lang === 'ar' ? 'الخصوم+الملكية' : 'L+E'}: ${liabPlusEq}`, beamLen, 34 * scaleFactor);
    ctx.restore();

    if (sim.showFormulas) {
      ctx.fillStyle = Math.abs(assets - liabPlusEq) < 0.01 ? '#86EFAC' : '#FDE047';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(14 * scaleFactor)}px Cairo, sans-serif`;
      ctx.fillText(
        lang === 'ar'
          ? 'معادلة الميزانية: الأصول = الالتزامات + حقوق الملكية'
          : 'Accounting Equation: Assets = Liabilities + Equity',
        pivotX,
        areaY + areaH - 6 * scaleFactor
      );
    }
  }

  // Parameter Footer Bar
  const footY = boxY + boxH - 22 * scaleFactor;
  ctx.fillStyle = '#94A3B8';
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.round(12 * scaleFactor)}px Cairo, Segoe UI, sans-serif`;
  ctx.fillText(
    formatMixedRtlText(`${sim.paramALabel}: ${sim.paramAValue}   ·   ${sim.paramBLabel}: ${sim.paramBValue}`),
    boxX + boxW / 2,
    footY
  );

  ctx.restore();
}

export function renderProcessDiagram(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  diagram: ProcessDiagramConfig,
  localTimeSec: number,
  lang: AppLanguage,
  isSelected?: boolean
): void {
  if (localTimeSec < diagram.startTimeSec || localTimeSec > diagram.startTimeSec + diagram.durationSec) {
    return;
  }
  const scaleFactor = Math.min(width, height) / 720 || width / 1280;
  const elapsed = Math.max(0, localTimeSec - diagram.startTimeSec);

  const boxW = (diagram.width / 100) * width;
  const boxH = (diagram.height / 100) * height;
  const boxX = (diagram.x / 100) * width - boxW / 2;
  const boxY = (diagram.y / 100) * height - boxH / 2;

  ctx.save();
  const badge =
    diagram.style === 'code_walkthrough'
      ? `${diagram.codeLanguage || 'code'}`
      : diagram.style === 'timeline'
      ? lang === 'ar' ? 'خط زمني' : 'Timeline'
      : lang === 'ar' ? 'خطوات منظمة' : 'Step-by-Step';

  const contentTop = drawAcademicCardFrame(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    scaleFactor,
    diagram.title,
    badge,
    lang,
    '#F59E0B',
    isSelected
  );

  const areaX = boxX + 20 * scaleFactor;
  const areaY = contentTop + 4 * scaleFactor;
  const areaW = boxW - 40 * scaleFactor;
  const areaH = boxY + boxH - areaY - 16 * scaleFactor;
  const items = diagram.items.slice(0, 6);

  if (diagram.style === 'code_walkthrough') {
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.roundRect(areaX, areaY, areaW, areaH, 10 * scaleFactor);
    ctx.fill();

    let activeIdx = -1;
    items.forEach((it, idx) => {
      if (elapsed >= it.revealSec) activeIdx = idx;
    });

    const rowH = Math.min(48 * scaleFactor, (areaH - 16 * scaleFactor) / Math.max(1, items.length));
    items.forEach((it, idx) => {
      const ry = areaY + 10 * scaleFactor + idx * rowH;
      const isCurrent = idx === activeIdx;
      const visible = elapsed >= it.revealSec * 0.35;
      ctx.globalAlpha = visible ? 1 : 0.3;

      if (isCurrent) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.fillRect(areaX + 6 * scaleFactor, ry, areaW - 12 * scaleFactor, rowH - 4 * scaleFactor);
      }

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = isCurrent ? '#FBBF24' : '#64748B';
      ctx.font = `700 ${Math.round(13 * scaleFactor)}px monospace`;
      ctx.fillText(`${idx + 1}`, areaX + 16 * scaleFactor, ry + rowH * 0.48);

      ctx.fillStyle = isCurrent ? '#F8FAFC' : '#38BDF8';
      ctx.font = `600 ${Math.round(14 * scaleFactor)}px monospace`;
      ctx.fillText(it.codeLine || it.title, areaX + 42 * scaleFactor, ry + rowH * 0.48, areaW * 0.52);

      if (isCurrent && it.detail) {
        ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
        ctx.textAlign = lang === 'ar' ? 'right' : 'left';
        ctx.fillStyle = '#FDE68A';
        ctx.font = `600 ${Math.round(12 * scaleFactor)}px Cairo, sans-serif`;
        ctx.fillText(
          formatMixedRtlText(it.detail),
          lang === 'ar' ? areaX + areaW - 14 * scaleFactor : areaX + areaW * 0.58,
          ry + rowH * 0.48,
          areaW * 0.38
        );
      }
      ctx.globalAlpha = 1;
    });
  } else {
    const rowH = Math.min(64 * scaleFactor, areaH / Math.max(1, items.length));
    items.forEach((it, idx) => {
      const reveal = Math.max(0, Math.min(1, (elapsed - it.revealSec) / 0.35 + 0.15));
      const isHighlighted =
        elapsed >= it.revealSec &&
        (idx === items.length - 1 || elapsed < items[idx + 1].revealSec);
      const ry = areaY + idx * rowH;

      ctx.save();
      ctx.globalAlpha = reveal;
      ctx.fillStyle = isHighlighted ? 'rgba(245, 158, 11, 0.2)' : 'rgba(30, 41, 59, 0.72)';
      ctx.beginPath();
      ctx.roundRect(areaX, ry + 3 * scaleFactor, areaW, rowH - 8 * scaleFactor, 10 * scaleFactor);
      ctx.fill();

      if (isHighlighted) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.8 * scaleFactor;
        ctx.stroke();
      }

      const circleX = lang === 'ar' ? areaX + areaW - 26 * scaleFactor : areaX + 26 * scaleFactor;
      const circleY = ry + (rowH - 4 * scaleFactor) / 2;
      ctx.fillStyle = isHighlighted ? '#F59E0B' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(circleX, circleY, 13 * scaleFactor, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(13 * scaleFactor)}px sans-serif`;
      ctx.fillText(`${idx + 1}`, circleX, circleY);

      ctx.direction = lang === 'ar' ? 'rtl' : 'ltr';
      ctx.textAlign = lang === 'ar' ? 'right' : 'left';
      const textX = lang === 'ar' ? areaX + areaW - 50 * scaleFactor : areaX + 50 * scaleFactor;
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${Math.round(15 * scaleFactor)}px Cairo, sans-serif`;
      ctx.fillText(formatMixedRtlText(it.title), textX, circleY - 9 * scaleFactor, areaW - 68 * scaleFactor);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 ${Math.round(12 * scaleFactor)}px Cairo, sans-serif`;
      ctx.fillText(formatMixedRtlText(it.detail), textX, circleY + 11 * scaleFactor, areaW - 68 * scaleFactor);
      ctx.restore();
    });
  }

  ctx.restore();
}
