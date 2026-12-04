import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_EXPORT_SETTINGS, validateExportSettings } from './exportValidation';

test('uses safe defaults for missing export settings', () => {
  assert.deepEqual(validateExportSettings({}), DEFAULT_EXPORT_SETTINGS);
});

test('accepts valid bounded export settings', () => {
  assert.deepEqual(validateExportSettings({ width: 1920, height: 1080, fps: 30, totalFrames: 1800 }), {
    width: 1920, height: 1080, fps: 30, totalFrames: 1800,
  });
});

test('rejects invalid dimensions, excessive pixel area, frame rates and frame counts', () => {
  for (const input of [
    { width: 100, height: 720 },
    { width: 4096, height: 2160 },
    { width: 3000, height: 3000 },
    { width: 1280, height: 720, fps: 61 },
    { width: 1280, height: 720, fps: 24, totalFrames: 200001 },
    { width: 1280.5, height: 720 },
    { width: -1, height: 720 },
    { width: true, height: 720 },
  ]) {
    assert.throws(() => validateExportSettings(input));
  }
});
