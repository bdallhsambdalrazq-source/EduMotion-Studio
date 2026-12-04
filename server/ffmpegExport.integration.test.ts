import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  cleanupExportJob,
  createExportJob,
  resolveFfmpegExecutable,
  runFfmpegEncode,
  writeJobFrame,
} from './ffmpegExport';

function makePcmWav(seconds: number, sampleRate = 22050): Buffer {
  const samples = Math.floor(seconds * sampleRate);
  const dataBytes = samples * 2;
  const out = Buffer.alloc(44 + dataBytes);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8);
  out.write('fmt ', 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples; i += 1) {
    out.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 5000), 44 + i * 2);
  }
  return out;
}

test('FFmpeg integration: encodes H.264 video with AAC audio', { timeout: 60_000 }, async (t) => {
  const ffmpeg = resolveFfmpegExecutable();
  const probe = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) {
    t.skip('FFmpeg executable is not available in this environment');
    return;
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-ffmpeg-integration-'));
  const audioPath = path.join(tempDir, 'tone.wav');
  fs.writeFileSync(audioPath, makePcmWav(2));
  const framePath = path.join(tempDir, 'frame.jpg');
  const frameResult = spawnSync(ffmpeg, [
    '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=320x320:d=0.1', '-frames:v', '1', '-q:v', '2', framePath,
  ], { encoding: 'utf8' });
  assert.equal(frameResult.status, 0, frameResult.stderr);
  const frame = fs.readFileSync(framePath);

  const job = createExportJob({
    width: 320,
    height: 320,
    fps: 12,
    totalFrames: 24,
    audioTracks: [{ filePath: audioPath, startSec: 0, volume: 0.8 }],
  });
  try {
    for (let i = 0; i < 24; i += 1) writeJobFrame(job.jobId, i, frame);
    const completed = await runFfmpegEncode(job.jobId);
    assert.equal(completed.status, 'completed');
    assert.ok(fs.statSync(completed.outputFile).size > 1000);

    const inspected = spawnSync(ffmpeg, ['-hide_banner', '-i', completed.outputFile, '-f', 'null', '-'], { encoding: 'utf8' });
    const metadata = `${inspected.stderr ?? ''}\n${inspected.stdout ?? ''}`;
    assert.match(metadata, /Video:\s*h264/i);
    assert.match(metadata, /Audio:\s*aac/i);
  } finally {
    cleanupExportJob(job.jobId);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
