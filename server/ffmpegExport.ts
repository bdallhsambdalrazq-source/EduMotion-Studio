import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export interface ExportAudioTrackInput {
  filePath: string;
  startSec: number;
  volume: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  durationSec?: number;
  loop?: boolean;
  totalDurationSec?: number;
  sourceStartSec?: number;
  playbackRate?: number;
}

export interface ExportJobState {
  jobId: string;
  jobDir: string;
  framesDir: string;
  outputFile: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  receivedFrames: number;
  audioTracks: ExportAudioTrackInput[];
  status: 'uploading' | 'encoding' | 'completed' | 'failed';
  encodeProgressPct: number;
  error?: string;
}

const activeJobs = new Map<string, ExportJobState>();

export function probeAudioStream(filePath: string): Promise<boolean> {
  const ffmpegBin = resolveFfmpegExecutable();
  return new Promise((resolve) => {
    const proc = spawn(ffmpegBin, ['-hide_banner', '-i', filePath, '-map', '0:a:0', '-t', '0.05', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let settled = false;
    let timeout: NodeJS.Timeout | undefined;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      resolve(value);
    };
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-12000);
    });
    proc.on('error', () => finish(false));
    proc.on('close', () => finish(/Audio:\s/.test(stderr)));
    // A corrupt or unusual file must not stall export preparation indefinitely.
    timeout = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* process may already have exited */ }
      finish(/Audio:\s/.test(stderr));
    }, 8000);
  });
}

export function resolveFfmpegExecutable(): string {
  const candidates = [
    process.env.FFMPEG_PATH,
    '/usr/bin/ffmpeg',
    typeof ffmpegStatic === 'string' ? ffmpegStatic : undefined,
    'ffmpeg',
  ].filter((v): v is string => Boolean(v && v.trim().length > 0));

  for (const candidate of candidates) {
    if (candidate === 'ffmpeg' || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'ffmpeg';
}

export function createExportJob(params: {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audioTracks: ExportAudioTrackInput[];
}): ExportJobState {
  const jobId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const jobDir = fs.mkdtempSync(path.join(os.tmpdir(), `edumotion-${jobId}-`));
  const framesDir = path.join(jobDir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });

  const job: ExportJobState = {
    jobId,
    jobDir,
    framesDir,
    outputFile: path.join(jobDir, 'output.mp4'),
    width: params.width,
    height: params.height,
    fps: params.fps,
    totalFrames: Math.max(1, params.totalFrames),
    receivedFrames: 0,
    audioTracks: params.audioTracks.filter((t) => fs.existsSync(t.filePath)),
    status: 'uploading',
    encodeProgressPct: 0,
  };

  activeJobs.set(jobId, job);
  return job;
}

export function getExportJob(jobId: string): ExportJobState | undefined {
  return activeJobs.get(jobId);
}

export function writeJobFrame(
  jobId: string,
  frameIndex: number,
  imageBuffer: Buffer
): ExportJobState {
  const job = activeJobs.get(jobId);
  if (!job) {
    throw new Error('Export job not found');
  }
  if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex > 200000) {
    throw new Error('Invalid frame index');
  }

  const padded = String(frameIndex).padStart(6, '0');
  const framePath = path.join(job.framesDir, `frame_${padded}.jpg`);
  fs.writeFileSync(framePath, imageBuffer);
  job.receivedFrames = Math.max(job.receivedFrames, frameIndex + 1);
  return job;
}

export function runFfmpegEncode(jobId: string): Promise<ExportJobState> {
  const job = activeJobs.get(jobId);
  if (!job) {
    return Promise.reject(new Error('Export job not found'));
  }

  job.status = 'encoding';
  job.encodeProgressPct = 5;

  const ffmpegBin = resolveFfmpegExecutable();
  const inputPattern = path.join(job.framesDir, 'frame_%06d.jpg');
  const videoDurationSec = Math.max(1, job.totalFrames / job.fps);

  const args: string[] = [
    '-y',
    '-framerate',
    String(job.fps),
    '-start_number',
    '0',
    '-i',
    inputPattern,
  ];

  // Add each existing audio track (with optional -stream_loop -1 for background music loops)
  for (const track of job.audioTracks) {
    if (track.loop) {
      args.push('-stream_loop', '-1');
    }
    args.push('-i', track.filePath);
  }

  if (job.audioTracks.length > 0) {
    const filterParts: string[] = [];
    const mixLabels: string[] = [];
    job.audioTracks.forEach((track, idx) => {
      const inputIdx = idx + 1;
      const delayMs = Math.max(0, Math.round(track.startSec * 1000));
      const vol = Math.max(0, Math.min(2, track.volume));
      const label = `a${idx}`;
      const chain: string[] = [];

      if (track.loop) {
        const limitDur = Math.max(0.5, track.totalDurationSec ?? videoDurationSec);
        chain.push(`atrim=0:${limitDur.toFixed(2)}`);
      } else if (track.sourceStartSec || track.durationSec || (track.playbackRate && track.playbackRate !== 1)) {
        const rate = Math.max(0.25, Math.min(3, track.playbackRate ?? 1));
        const sourceStart = Math.max(0, track.sourceStartSec ?? 0);
        const srcDur = track.durationSec && track.durationSec > 0 ? track.durationSec * rate : 0;
        const duration = srcDur > 0 ? `:duration=${srcDur.toFixed(3)}` : '';
        chain.push(`atrim=start=${sourceStart.toFixed(3)}${duration}`, 'asetpts=PTS-STARTPTS');
        if (Math.abs(rate - 1) > 0.01) {
          let r = rate;
          while (r > 2.0) {
            chain.push('atempo=2.0');
            r /= 2.0;
          }
          while (r < 0.5) {
            chain.push('atempo=0.5');
            r /= 0.5;
          }
          if (Math.abs(r - 1) > 0.01) {
            chain.push(`atempo=${r.toFixed(3)}`);
          }
        }
      }
      if (track.fadeInSec && track.fadeInSec > 0.05) {
        chain.push(`afade=t=in:st=0:d=${track.fadeInSec.toFixed(2)}`);
      }
      if (track.fadeOutSec && track.fadeOutSec > 0.05) {
        const refDur = track.loop
          ? track.totalDurationSec ?? videoDurationSec
          : track.durationSec ?? 5;
        const st = Math.max(0, refDur - track.fadeOutSec);
        chain.push(`afade=t=out:st=${st.toFixed(2)}:d=${track.fadeOutSec.toFixed(2)}`);
      }
      chain.push(`adelay=${delayMs}|${delayMs}`, `volume=${vol}`);
      filterParts.push(`[${inputIdx}:a]${chain.join(',')}[${label}]`);
      mixLabels.push(`[${label}]`);
    });

    if (mixLabels.length === 1) {
      filterParts.push(`${mixLabels[0]}apad[aout]`);
    } else {
      filterParts.push(
        `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0,apad[aout]`
      );
    }

    args.push(
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '0:v',
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-t',
      videoDurationSec.toFixed(2)
    );
  } else {
    args.push('-map', '0:v');
  }

  args.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'medium',
    '-crf',
    '20',
    '-movflags',
    '+faststart',
    '-vf',
    `scale=${job.width}:${job.height}:flags=lanczos`,
    '-progress',
    'pipe:1',
    job.outputFile
  );

  const expectedDurationMs = videoDurationSec * 1000;

  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderrTail = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      const match = text.match(/out_time_ms=(\d+)/);
      if (match && expectedDurationMs > 0) {
        const outMs = Number(match[1]) / 1000;
        const pct = Math.min(98, Math.max(8, Math.round((outMs / expectedDurationMs) * 100)));
        job.encodeProgressPct = pct;
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
    });

    proc.on('error', (err) => {
      job.status = 'failed';
      job.error = `فشل تشغيل FFmpeg (${ffmpegBin}): ${err.message}`;
      reject(new Error(job.error));
    });

    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(job.outputFile)) {
        job.status = 'completed';
        job.encodeProgressPct = 100;
        resolve(job);
      } else {
        job.status = 'failed';
        job.error = `فشل ترميز الفيديو عبر FFmpeg (رمز ${code}): ${stderrTail.slice(-400)}`;
        reject(new Error(job.error));
      }
    });
  });
}

export function cleanupExportJob(jobId: string): void {
  const job = activeJobs.get(jobId);
  if (!job) return;
  activeJobs.delete(jobId);
  try {
    fs.rmSync(job.jobDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup failure
  }
}
