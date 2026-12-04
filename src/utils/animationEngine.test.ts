import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEasing,
  evaluate3DAtTime,
  evaluateElementAtTime,
} from './animationEngine';
import type { CanvasElement, Scene3DConfig } from '../types/studio';

test('evaluateElementAtTime respects start/end window and interpolates keyframes', () => {
  const el: CanvasElement = {
    id: 'el_1',
    type: 'text',
    label: 'عنوان',
    x: 20,
    y: 50,
    width: 40,
    height: 15,
    startTimeSec: 1,
    durationSec: 4,
    rotationDeg: 0,
    opacity: 1,
    color: '#FFFFFF',
    backgroundColor: 'transparent',
    fontSize: 28,
    text: 'نص',
    keyframes: [
      { id: 'k1', timeSec: 0, x: 10, y: 50, scale: 0.5, rotationDeg: 0, opacity: 0, easing: 'linear' },
      { id: 'k2', timeSec: 2, x: 50, y: 50, scale: 1.5, rotationDeg: 90, opacity: 1, easing: 'linear' },
    ],
  };

  assert.equal(evaluateElementAtTime(el, 0.5).visible, false);
  assert.equal(evaluateElementAtTime(el, 6.0).visible, false);

  const mid = evaluateElementAtTime(el, 2.0); // relTime = 1.0 -> halfway between 0 and 2
  assert.equal(mid.visible, true);
  assert.equal(mid.x, 30);
  assert.equal(mid.scale, 1.0);
  assert.equal(mid.rotationDeg, 45);
  assert.equal(mid.opacity, 0.5);
});

test('evaluate3DAtTime interpolates 3D keyframes and applies orbit speed', () => {
  const cfg: Scene3DConfig = {
    enabled: true,
    preset: 'atom',
    primaryColor: '#38BDF8',
    secondaryColor: '#F59E0B',
    orbitSpeed: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    keyframes: [
      { id: 'k3d1', timeSec: 0, rotationXDeg: 0, rotationYDeg: 0, scale: 0.8, posX: -1, posY: 0 },
      { id: 'k3d2', timeSec: 4, rotationXDeg: 40, rotationYDeg: 180, scale: 1.2, posX: 1, posY: 0 },
    ],
  };

  const mid = evaluate3DAtTime(cfg, 2);
  assert.equal(mid.rotationXDeg, 20);
  assert.equal(mid.rotationYDeg, 90);
  assert.equal(mid.scale, 1);
  assert.equal(mid.posX, 0);
  assert.equal(applyEasing(0.5, 'easeInOut'), 0.5);
});
