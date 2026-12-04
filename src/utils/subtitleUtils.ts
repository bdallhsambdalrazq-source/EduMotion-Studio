import type { SubtitleCue } from '../types/studio';
import { generateId } from './studioLogic';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms === 1000 ? 999 : ms)}`;
}

export function formatVttTimestamp(seconds: number): string {
  return formatSrtTimestamp(seconds).replace(',', '.');
}

export function parseTimestampToSeconds(ts: string): number {
  const cleaned = ts.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (Number.isFinite(hrs) && Number.isFinite(mins) && Number.isFinite(secs)) {
      return hrs * 3600 + mins * 60 + secs;
    }
  } else if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (Number.isFinite(mins) && Number.isFinite(secs)) {
      return mins * 60 + secs;
    }
  }
  return 0;
}

export function parseSubtitlesText(content: string): SubtitleCue[] {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '')
    .trim();

  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingParts = lines[timingLineIdx].split('-->');
    if (timingParts.length !== 2) continue;

    const startSec = parseTimestampToSeconds(timingParts[0]);
    const endRaw = timingParts[1].trim().split(/\s+/)[0];
    const endSec = Math.max(startSec + 0.2, parseTimestampToSeconds(endRaw));
    const text = lines.slice(timingLineIdx + 1).join('\n').trim();

    if (text) {
      cues.push({
        id: generateId('sub'),
        startSec: Math.round(startSec * 100) / 100,
        endSec: Math.round(endSec * 100) / 100,
        text,
      });
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function exportSubtitlesToSrt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startSec - b.startSec);
  return sorted
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(
          cue.endSec
        )}\n${cue.text}`
    )
    .join('\n\n');
}

export function exportSubtitlesToVtt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startSec - b.startSec);
  const body = sorted
    .map(
      (cue) =>
        `${formatVttTimestamp(cue.startSec)} --> ${formatVttTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function getActiveSubtitleAtTime(
  cues: SubtitleCue[] | undefined,
  localTimeSec: number
): SubtitleCue | null {
  if (!cues || cues.length === 0) return null;
  return (
    cues.find(
      (cue) => localTimeSec >= cue.startSec && localTimeSec <= cue.endSec
    ) ?? null
  );
}

export function generateSubtitlesFromNarration(
  narrationText: string,
  sceneDurationSec: number
): SubtitleCue[] {
  const clean = narrationText.trim();
  if (!clean) return [];

  const sentences = clean
    .split(/(?<=[.!؟،\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = sentences.length > 0 ? sentences : [clean];
  const totalWords = chunks.reduce(
    (sum, s) => sum + Math.max(1, s.split(/\s+/).length),
    0
  );

  let cursor = 0.2;
  const usableDuration = Math.max(1, sceneDurationSec - 0.4);

  return chunks.map((text, idx) => {
    const words = Math.max(1, text.split(/\s+/).length);
    const share = (words / totalWords) * usableDuration;
    const startSec = Math.round(cursor * 100) / 100;
    const endSec =
      idx === chunks.length - 1
        ? Math.round((sceneDurationSec - 0.1) * 100) / 100
        : Math.round((cursor + share) * 100) / 100;
    cursor += share;
    return {
      id: generateId('sub'),
      startSec,
      endSec: Math.max(startSec + 0.5, endSec),
      text,
    };
  });
}
