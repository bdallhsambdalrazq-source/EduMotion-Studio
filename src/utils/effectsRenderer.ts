import type {
  CanvasElement,
  ElementMaskKind,
  ParticleEffectConfig,
  SceneEnvironmentConfig,
} from '../types/studio';

export function applyElementMaskClip(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask?: ElementMaskKind
): void {
  if (!mask || mask === 'none') return;
  ctx.beginPath();
  if (mask === 'circle') {
    ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (mask === 'arch') {
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w / 2, 0);
    ctx.ellipse(0, 0, w / 2, h / 2, 0, Math.PI, 0, false);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
  } else if (mask === 'star') {
    const spikes = 5;
    const outerR = Math.min(w, h) * 0.48;
    const innerR = outerR * 0.45;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.rect(-w / 2, -h / 2, w, h);
  }
  ctx.clip();
}

export function drawExtendedShape(
  ctx: CanvasRenderingContext2D,
  el: CanvasElement,
  w: number,
  h: number,
  scaleFactor: number
): void {
  const kind = el.shapeKind ?? 'rect';
  ctx.fillStyle = el.backgroundColor || '#2563EB';

  if (kind === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'arrow') {
    const shaftH = h * 0.42;
    const headX = w * 0.14;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -shaftH / 2);
    ctx.lineTo(headX, -shaftH / 2);
    ctx.lineTo(headX, -h / 2);
    ctx.lineTo(w / 2, 0);
    ctx.lineTo(headX, h / 2);
    ctx.lineTo(headX, shaftH / 2);
    ctx.lineTo(-w / 2, shaftH / 2);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'speech_bubble') {
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h * 0.82, 16 * scaleFactor);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, h * 0.31);
    ctx.lineTo(-w * 0.28, h * 0.5);
    ctx.lineTo(-w * 0.04, h * 0.31);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'thought_bubble') {
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h * 0.78, Math.min(w, h) * 0.36);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-w * 0.22, h * 0.36, 7 * scaleFactor, 0, Math.PI * 2);
    ctx.arc(-w * 0.3, h * 0.46, 4.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'star') {
    const spikes = 5;
    const outerR = Math.min(w, h) * 0.48;
    const innerR = outerR * 0.48;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    const radius = kind === 'pill' ? Math.min(w, h) / 2 : 14 * scaleFactor;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, radius);
    ctx.fill();
    if (kind === 'callout') {
      ctx.strokeStyle = el.color || '#FFFFFF';
      ctx.lineWidth = 2.5 * scaleFactor;
      ctx.stroke();
    }
  }
}

export function renderParticleEffects(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  particles: ParticleEffectConfig | undefined,
  localTimeSec: number
): void {
  if (!particles || particles.type === 'none') return;
  const intensity = Math.max(0.1, Math.min(1, particles.intensity ?? 0.5));
  const count = Math.round(28 + intensity * 64);

  ctx.save();
  const baseColor = particles.color;

  for (let i = 0; i < count; i += 1) {
    const seedX = (i * 0.61803398875) % 1;
    const seedY = ((i * 1.32471795) % 1);
    const phase = (i * 0.37) % (Math.PI * 2);

    if (particles.type === 'rain') {
      const x = ((seedX * width + localTimeSec * 45) % width);
      const y = ((seedY * height + localTimeSec * 520) % height);
      ctx.strokeStyle = baseColor || 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4, y + 18);
      ctx.stroke();
    } else if (particles.type === 'snow') {
      const x = ((seedX * width + Math.sin(localTimeSec * 1.5 + phase) * 24 + width) % width);
      const y = ((seedY * height + localTimeSec * 70) % height);
      ctx.fillStyle = baseColor || 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    } else if (particles.type === 'bubbles') {
      const x = ((seedX * width + Math.sin(localTimeSec * 2 + phase) * 14 + width) % width);
      const y = height - ((seedY * height + localTimeSec * 65) % height);
      ctx.strokeStyle = baseColor || 'rgba(186, 230, 253, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 3 + (i % 6) * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (particles.type === 'smoke') {
      const x = ((seedX * width + Math.sin(localTimeSec * 0.8 + phase) * 35 + width) % width);
      const y = height - ((seedY * height + localTimeSec * 36) % height);
      ctx.fillStyle = baseColor || 'rgba(226, 232, 240, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, 14 + (i % 5) * 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (particles.type === 'sparks') {
      const x = ((seedX * width + Math.cos(localTimeSec * 3 + phase) * 30 + width) % width);
      const y = height - ((seedY * height + localTimeSec * 130) % height);
      ctx.fillStyle = baseColor || (i % 2 === 0 ? '#FBBF24' : '#38BDF8');
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(localTimeSec * 6 + phase));
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (particles.type === 'fireflies') {
      const x = ((seedX * width + Math.sin(localTimeSec * 1.1 + phase) * 42 + width) % width);
      const y = ((seedY * height + Math.cos(localTimeSec * 0.9 + phase) * 28 + height) % height);
      ctx.fillStyle = baseColor || '#BEF264';
      ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(localTimeSec * 2.6 + phase));
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (particles.type === 'stars') {
      const x = seedX * width;
      const y = seedY * height;
      ctx.fillStyle = baseColor || '#FEF08A';
      ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(localTimeSec * 3.1 + phase));
      ctx.beginPath();
      ctx.arc(x, y, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function renderLightingAndVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  env: SceneEnvironmentConfig | undefined
): void {
  if (!env) return;

  ctx.save();

  // Optional lighting tint wash
  if (env.lightingIntensity > 0.01 && env.lightingTint) {
    ctx.globalAlpha = Math.min(0.65, env.lightingIntensity * 0.5);
    ctx.fillStyle = env.lightingTint;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  // Optional dramatic spotlight
  if (env.spotlightEnabled) {
    const sx = (env.spotlightX / 100) * width;
    const sy = (env.spotlightY / 100) * height;
    const rad = Math.max(width, height) * 0.55;
    const spot = ctx.createRadialGradient(sx, sy, rad * 0.14, sx, sy, rad);
    spot.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    spot.addColorStop(0.48, 'rgba(2, 6, 23, 0.18)');
    spot.addColorStop(1, 'rgba(2, 6, 23, 0.72)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
  }

  // Optional edge vignette
  if (env.vignette > 0.01) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 6, 23, ${Math.min(0.85, env.vignette)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}
