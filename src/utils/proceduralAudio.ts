import type { BuiltInAudioId } from '../types/studio';

function encodeWavPcm16(samples: Float32Array, sampleRate: number = 22050): Uint8Array {
  const numSamples = samples.length;
  const byteLength = 44 + numSamples * 2;
  const buf = new ArrayBuffer(byteLength);
  const view = new DataView(buf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let pos = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }

  return new Uint8Array(buf);
}

export function synthesizeBuiltInWav(id: BuiltInAudioId): {
  wavBytes: Uint8Array;
  durationSec: number;
} {
  const sampleRate = 22050;
  let durationSec = 1.4;
  if (id === 'pad_calm' || id === 'pad_science') durationSec = 10;
  else if (id === 'upbeat_kids') durationSec = 8;
  else if (id === 'sfx_success') durationSec = 1.6;
  else if (id === 'sfx_pop') durationSec = 0.45;
  else if (id === 'sfx_chalk') durationSec = 0.85;
  else if (id === 'sfx_whoosh') durationSec = 0.75;

  const total = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    let v = 0;

    if (id === 'pad_calm') {
      // Soft C major9 educational ambient chord pad with smooth loop fade
      const env = Math.min(1, t * 1.8) * Math.min(1, (durationSec - t) * 1.8);
      const freqs = [261.63, 329.63, 392.0, 493.88];
      v =
        freqs.reduce((acc, f, idx) => acc + Math.sin(2 * Math.PI * f * t + idx) * 0.14, 0) *
        (0.85 + 0.15 * Math.sin(t * 1.2)) *
        env;
    } else if (id === 'pad_science') {
      const env = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
      const pulse = 0.55 + 0.45 * Math.sin(2 * Math.PI * 2 * t);
      v =
        (Math.sin(2 * Math.PI * 220 * t) * 0.22 +
          Math.sin(2 * Math.PI * 330 * t) * 0.15 +
          Math.sin(2 * Math.PI * 523.25 * t) * 0.08 * pulse) *
        env;
    } else if (id === 'upbeat_kids') {
      const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 783.99];
      const stepDur = 0.25;
      const stepIdx = Math.floor(t / stepDur) % notes.length;
      const localStepT = t % stepDur;
      const noteEnv = Math.exp(-localStepT * 10);
      const loopFade = Math.min(1, t * 4) * Math.min(1, (durationSec - t) * 4);
      v = Math.sin(2 * Math.PI * notes[stepIdx] * t) * 0.32 * noteEnv * loopFade;
    } else if (id === 'sfx_chime') {
      const env = Math.exp(-t * 3.5);
      v =
        (Math.sin(2 * Math.PI * 880 * t) * 0.35 +
          Math.sin(2 * Math.PI * 1318.5 * t) * 0.22) *
        env;
    } else if (id === 'sfx_success') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const idx = Math.min(3, Math.floor(t / 0.14));
      const localT = t - idx * 0.14;
      const env = Math.exp(-localT * 4.5) * Math.min(1, (durationSec - t) * 5);
      v = Math.sin(2 * Math.PI * notes[idx] * t) * 0.36 * env;
    } else if (id === 'sfx_pop') {
      const freq = 320 + progress * 480;
      const env = Math.exp(-t * 14);
      v = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
    } else if (id === 'sfx_chalk') {
      // Soft high-passed chalk scratch grain
      const grain = Math.sin(i * 1.7) * Math.cos(i * 0.31);
      const env = Math.sin(progress * Math.PI) * (0.6 + 0.4 * Math.sin(t * 28));
      v = grain * 0.18 * env;
    } else if (id === 'sfx_whoosh') {
      const noise = Math.sin(i * 2.13) * Math.cos(i * 0.77);
      const sweep = Math.sin(2 * Math.PI * (140 + progress * 240) * t);
      const env = Math.sin(progress * Math.PI);
      v = (noise * 0.22 + sweep * 0.14) * env;
    }

    samples[i] = Math.max(-0.95, Math.min(0.95, v));
  }

  return { wavBytes: encodeWavPcm16(samples, sampleRate), durationSec };
}

/**
 * Computes normalized 0..1 amplitude peaks at 12Hz from an audio URL in the browser
 * so 2D/3D character mouths move in genuine sync with recorded/TTS voiceovers.
 */
export async function extractAudioEnvelopeFromUrl(
  url: string,
  sampleRateHz: number = 12
): Promise<number[]> {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') {
    return [];
  }
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const buf = await res.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(buf);
      const data = decoded.getChannelData(0);
      const step = Math.max(1, Math.floor(decoded.sampleRate / sampleRateHz));
      const envelope: number[] = [];
      let maxPeak = 0.001;
      for (let i = 0; i < data.length; i += step) {
        let sum = 0;
        const end = Math.min(data.length, i + step);
        for (let j = i; j < end; j += 1) {
          sum += Math.abs(data[j]);
        }
        const avg = sum / Math.max(1, end - i);
        if (avg > maxPeak) maxPeak = avg;
        envelope.push(avg);
      }
      return envelope.map((v) => Math.min(1, Math.round((v / maxPeak) * 100) / 100));
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return [];
  }
}
