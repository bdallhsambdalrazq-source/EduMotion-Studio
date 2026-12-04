export interface ExportSettings {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  width: 1280,
  height: 720,
  fps: 24,
  totalFrames: 24,
};

const MAX_DIMENSION = 3840;
const MAX_PIXEL_AREA = 3840 * 2160;
const MAX_TOTAL_FRAMES = 200_000;

function positiveInteger(value: unknown, fallback: number, field: string): number {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error(`Invalid ${field}: must be a positive integer`);
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${field}: must be a positive integer`);
  }
  return parsed;
}

/** Validates untrusted export input before allocating frame storage or starting FFmpeg. */
export function validateExportSettings(input: unknown): ExportSettings {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const width = positiveInteger(raw.width, DEFAULT_EXPORT_SETTINGS.width, 'width');
  const height = positiveInteger(raw.height, DEFAULT_EXPORT_SETTINGS.height, 'height');
  const fps = positiveInteger(raw.fps, DEFAULT_EXPORT_SETTINGS.fps, 'fps');
  const totalFrames = positiveInteger(raw.totalFrames, DEFAULT_EXPORT_SETTINGS.totalFrames, 'totalFrames');

  if (width < 320 || height < 320 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`Invalid export dimensions: values must be between 320 and ${MAX_DIMENSION} pixels`);
  }
  if (width * height > MAX_PIXEL_AREA) {
    throw new Error('Invalid export resolution: maximum supported pixel area is 3840×2160');
  }
  if (fps < 12 || fps > 60) {
    throw new Error('Invalid export frame rate: must be between 12 and 60 FPS');
  }
  if (totalFrames > MAX_TOTAL_FRAMES) {
    throw new Error(`Invalid export duration: maximum is ${MAX_TOTAL_FRAMES} frames`);
  }

  return { width, height, fps, totalFrames };
}
