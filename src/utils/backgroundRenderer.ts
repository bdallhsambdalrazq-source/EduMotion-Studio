import type { EnvironmentPresetId } from '../types/studio';

export function renderProceduralEnvironment(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: EnvironmentPresetId,
  baseColor: string,
  cameraPanX: number = 0,
  parallaxStrength: number = 0.4,
  localTimeSec: number = 0
): void {
  const px = -cameraPanX * width * 0.005 * parallaxStrength;

  // Base fill
  ctx.fillStyle = baseColor || '#0F172A';
  ctx.fillRect(0, 0, width, height);

  if (preset === 'solid') return;

  ctx.save();

  if (preset === 'classroom') {
    // Wall & wainscot
    const wallGrad = ctx.createLinearGradient(0, 0, 0, height * 0.78);
    wallGrad.addColorStop(0, '#E2E8F0');
    wallGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, height * 0.78);

    // Sunlit window on left
    ctx.fillStyle = '#BAE6FD';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = Math.max(2, width * 0.004);
    const wx = width * 0.06 + px * 0.4;
    const wy = height * 0.12;
    const ww = width * 0.18;
    const wh = height * 0.34;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy);
    ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 2);
    ctx.lineTo(wx + ww, wy + wh / 2);
    ctx.stroke();

    // Wainscot & wooden floor
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(0, height * 0.68, width, height * 0.1);
    const floorGrad = ctx.createLinearGradient(0, height * 0.78, 0, height);
    floorGrad.addColorStop(0, '#B45309');
    floorGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, height * 0.78, width, height * 0.22);

    // Desk silhouette in foreground edge
    ctx.fillStyle = '#92400E';
    ctx.fillRect(width * 0.05 + px * 0.9, height * 0.73, width * 0.16, height * 0.04);
    ctx.fillStyle = '#475569';
    ctx.fillRect(width * 0.07 + px * 0.9, height * 0.77, width * 0.015, height * 0.1);
    ctx.fillRect(width * 0.17 + px * 0.9, height * 0.77, width * 0.015, height * 0.1);
  } else if (preset === 'science_lab') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(0.75, '#1E293B');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle hexagonal science grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1.5;
    const step = width * 0.06;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + (px % step), 0);
      ctx.lineTo(x + (px % step), height * 0.78);
      ctx.stroke();
    }

    // Lab shelf & flasks
    ctx.fillStyle = '#334155';
    ctx.fillRect(width * 0.06 + px * 0.5, height * 0.26, width * 0.24, height * 0.02);
    const flaskColors = ['#38BDF8', '#22C55E', '#A855F7'];
    flaskColors.forEach((col, i) => {
      const fx = width * (0.1 + i * 0.065) + px * 0.5;
      const fy = height * 0.26;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(fx - width * 0.014, fy);
      ctx.lineTo(fx + width * 0.014, fy);
      ctx.lineTo(fx + width * 0.006, fy - height * 0.07);
      ctx.lineTo(fx - width * 0.006, fy - height * 0.07);
      ctx.closePath();
      ctx.fill();
    });

    // Lab bench
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, height * 0.78, width, height * 0.22);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(0, height * 0.78, width, height * 0.01);
  } else if (preset === 'home') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#FEF3C7');
    grad.addColorStop(0.75, '#FDE68A');
    grad.addColorStop(1, '#92400E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Bookshelf
    ctx.fillStyle = '#78350F';
    ctx.fillRect(width * 0.07 + px * 0.5, height * 0.2, width * 0.2, height * 0.55);
    const shelfColors = ['#EF4444', '#2563EB', '#10B981', '#F59E0B'];
    for (let s = 0; s < 3; s += 1) {
      const sy = height * (0.31 + s * 0.14);
      ctx.fillStyle = '#451A03';
      ctx.fillRect(width * 0.08 + px * 0.5, sy, width * 0.18, height * 0.015);
      for (let b = 0; b < 4; b += 1) {
        ctx.fillStyle = shelfColors[(s + b) % shelfColors.length];
        ctx.fillRect(
          width * (0.09 + b * 0.036) + px * 0.5,
          sy - height * 0.08,
          width * 0.026,
          height * 0.08
        );
      }
    }
    ctx.fillStyle = '#B45309';
    ctx.fillRect(0, height * 0.75, width, height * 0.25);
  } else if (preset === 'park' || preset === 'forest') {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.75);
    skyGrad.addColorStop(0, preset === 'forest' ? '#064E3B' : '#38BDF8');
    skyGrad.addColorStop(1, preset === 'forest' ? '#059669' : '#BAE6FD');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Sun
    if (preset === 'park') {
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(width * 0.85 + px * 0.2, height * 0.18, width * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rolling hills
    ctx.fillStyle = preset === 'forest' ? '#065F46' : '#22C55E';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.7);
    ctx.quadraticCurveTo(width * 0.25 + px * 0.4, height * 0.58, width * 0.55 + px * 0.4, height * 0.68);
    ctx.quadraticCurveTo(width * 0.8 + px * 0.4, height * 0.76, width, height * 0.65);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Trees
    const treeCount = preset === 'forest' ? 6 : 3;
    for (let i = 0; i < treeCount; i += 1) {
      const tx = width * (0.08 + i * (0.82 / treeCount)) + px * 0.75;
      const ty = height * 0.72;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(tx - width * 0.012, ty - height * 0.16, width * 0.024, height * 0.18);
      ctx.fillStyle = preset === 'forest' ? '#047857' : '#15803D';
      ctx.beginPath();
      ctx.arc(tx, ty - height * 0.2, width * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#16A34A';
    ctx.fillRect(0, height * 0.76, width, height * 0.24);
  } else if (preset === 'street' || preset === 'city') {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.75);
    skyGrad.addColorStop(0, '#0F172A');
    skyGrad.addColorStop(1, '#3B82F6');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Skyline buildings
    const bCount = 8;
    for (let i = 0; i < bCount; i += 1) {
      const bw = width * 0.11;
      const bh = height * (0.28 + ((i * 37) % 28) * 0.01);
      const bx = i * (width * 0.13) + px * 0.5;
      const by = height * 0.74 - bh;
      ctx.fillStyle = i % 2 === 0 ? '#1E293B' : '#334155';
      ctx.fillRect(bx, by, bw, bh);

      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      for (let wy = by + 16; wy < height * 0.7; wy += 24) {
        for (let wx = bx + 12; wx < bx + bw - 14; wx += 22) {
          ctx.fillRect(wx, wy, 10, 12);
        }
      }
    }

    // Road
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, height * 0.74, width, height * 0.26);
    ctx.fillStyle = '#FACC15';
    for (let dx = 0; dx < width; dx += width * 0.12) {
      ctx.fillRect(dx + px * 0.9, height * 0.86, width * 0.06, height * 0.016);
    }
  } else if (preset === 'space') {
    const spaceGrad = ctx.createRadialGradient(
      width * 0.65,
      height * 0.3,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      width * 0.8
    );
    spaceGrad.addColorStop(0, '#312E81');
    spaceGrad.addColorStop(0.5, '#0F172A');
    spaceGrad.addColorStop(1, '#020617');
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(0, 0, width, height);

    // Deterministic stars
    ctx.fillStyle = '#F8FAFC';
    for (let i = 0; i < 65; i += 1) {
      const sx = ((i * 197.3) % 100) * 0.01 * width + px * 0.25;
      const sy = ((i * 89.7) % 88) * 0.01 * height;
      const pulse = 0.45 + 0.55 * Math.sin(localTimeSec * 2 + i);
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(((sx % width) + width) % width, sy, (i % 3) + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ringed planet silhouette
    const planX = width * 0.82 + px * 0.35;
    const planY = height * 0.24;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(planX, planY, width * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
    ctx.lineWidth = Math.max(2, width * 0.004);
    ctx.beginPath();
    ctx.ellipse(planX, planY, width * 0.1, width * 0.025, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (preset === 'ocean') {
    const seaGrad = ctx.createLinearGradient(0, 0, 0, height);
    seaGrad.addColorStop(0, '#0284C7');
    seaGrad.addColorStop(0.6, '#0369A1');
    seaGrad.addColorStop(1, '#082F49');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, width, height);

    // Sunbeams from surface
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      const bx = width * (0.15 + i * 0.22) + px * 0.3;
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + width * 0.05, 0);
      ctx.lineTo(bx + width * 0.14, height);
      ctx.lineTo(bx - width * 0.03, height);
      ctx.closePath();
      ctx.fill();
    }

    // Seabed
    ctx.fillStyle = '#D97706';
    ctx.fillRect(0, height * 0.83, width, height * 0.17);
  } else if (preset === 'hospital') {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, height * 0.78, width, height * 0.22);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(0, height * 0.62, width, height * 0.02);

    // Medical cross emblem on wall
    const cx = width * 0.14 + px * 0.4;
    const cy = height * 0.24;
    const s = width * 0.028;
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(cx - s * 0.35, cy - s, s * 0.7, s * 2);
    ctx.fillRect(cx - s, cy - s * 0.35, s * 2, s * 0.7);
  }

  ctx.restore();
}
