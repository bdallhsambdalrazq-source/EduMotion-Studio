import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportSubtitlesToSrt,
  exportSubtitlesToVtt,
  generateSubtitlesFromNarration,
  getActiveSubtitleAtTime,
  parseSubtitlesText,
} from './subtitleUtils';

test('parses and exports SRT and VTT subtitles cleanly with Arabic RTL text', () => {
  const sampleSrt = `1
00:00:00,500 --> 00:00:03,500
مرحبًا بكم في الدرس الأول

2
00:00:04,000 --> 00:00:07,250
سنتعلم اليوم دورة الماء`;

  const parsed = parseSubtitlesText(sampleSrt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].startSec, 0.5);
  assert.equal(parsed[0].endSec, 3.5);
  assert.equal(parsed[0].text, 'مرحبًا بكم في الدرس الأول');

  const activeAt2 = getActiveSubtitleAtTime(parsed, 2.0);
  assert.equal(activeAt2?.text, 'مرحبًا بكم في الدرس الأول');
  assert.equal(getActiveSubtitleAtTime(parsed, 3.8), null);

  const exportedSrt = exportSubtitlesToSrt(parsed);
  assert.ok(exportedSrt.includes('00:00:00,500 --> 00:00:03,500'));
  const exportedVtt = exportSubtitlesToVtt(parsed);
  assert.ok(exportedVtt.startsWith('WEBVTT'));
  assert.ok(exportedVtt.includes('00:00:04.000 --> 00:00:07.250'));
});

test('generates timed subtitle cues from Arabic narration', () => {
  const cues = generateSubtitlesFromNarration(
    'الجملة الأولى تشرح الفكرة. الجملة الثانية توضح المثال.',
    10
  );
  assert.equal(cues.length, 2);
  assert.ok(cues[0].startSec >= 0);
  assert.ok(cues[0].endSec < cues[1].endSec);
  assert.ok(cues[1].endSec <= 10);
});
