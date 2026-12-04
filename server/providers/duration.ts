import { spawn } from 'node:child_process';

/** مدة ملف WAV (PCM) من ترويسته، أو null إن لم يكن WAV سليمًا. */
export function wavDurationSec(buf: Buffer): number | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let byteRate = 0;
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ' && pos + 20 <= buf.length) byteRate = buf.readUInt32LE(pos + 16);
    if (id === 'data') {
      const dataBytes = Math.min(size, buf.length - pos - 8);
      return byteRate > 0 ? dataBytes / byteRate : null;
    }
    pos += 8 + size + (size % 2);
  }
  return null;
}

/** يقرأ آخر قيمة time=HH:MM:SS.xx من مخرجات FFmpeg. */
export function parseFfmpegTime(stderr: string): number | null {
  const all = [...stderr.matchAll(/time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/g)];
  if (all.length === 0) return null;
  const m = all[all.length - 1];
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function ffmpegDuration(buf: Buffer, ffmpegPath: string): Promise<number | null> {
  return new Promise((resolve) => {
    let err = '';
    let done = false;
    const finish = (v: number | null) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    try {
      const p = spawn(ffmpegPath, ['-hide_banner', '-i', 'pipe:0', '-f', 'null', '-'], { stdio: ['pipe', 'ignore', 'pipe'] });
      const timer = setTimeout(() => {
        p.kill();
        finish(null);
      }, 15_000);
      p.stderr.on('data', (d) => (err += d.toString()));
      p.on('error', () => finish(null));
      p.on('close', () => {
        clearTimeout(timer);
        finish(parseFfmpegTime(err));
      });
      p.stdin.on('error', () => undefined);
      p.stdin.end(buf);
    } catch {
      finish(null);
    }
  });
}

export async function audioDurationSec(buf: Buffer, mimeType: string, ffmpegPath: string): Promise<number> {
  const wav = /wav/i.test(mimeType) ? wavDurationSec(buf) : null;
  if (wav && wav > 0) return Math.round(wav * 10) / 10;
  const probed = await ffmpegDuration(buf, ffmpegPath);
  if (probed && probed > 0) return Math.round(probed * 10) / 10;
  return Math.max(1, Math.round((buf.length / 16000) * 10) / 10); // تقدير تقريبي (128kbps)
}
