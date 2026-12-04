import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeProceduralActionPose,
  evaluateCharacterAtTime,
  interpolateJointPoses,
  resolveVisemeFromAudioEnvelope,
  resolveVisemeFromText,
} from './characterAnimation';
import {
  BUILT_IN_CHARACTER_TEMPLATES,
  instantiateCharacterFromTemplate,
} from './characterLibrary';

test('computeProceduralActionPose produces articulated joint movement across actions', () => {
  const walk0 = computeProceduralActionPose('walk', 0);
  const walkHalf = computeProceduralActionPose('walk', 0.3);
  assert.notEqual(walk0.leftHipDeg, walkHalf.leftHipDeg);
  assert.notEqual(walk0.rightShoulderDeg, walkHalf.rightShoulderDeg);

  const wave = computeProceduralActionPose('wave', 0.25);
  assert.ok(wave.rightShoulderDeg < -100);

  const jumpPeak = computeProceduralActionPose('jump', Math.PI / 4.4);
  assert.ok(jumpPeak.offsetY < -20);
});

test('interpolateJointPoses blends linearly between two skeletal poses', () => {
  const a = computeProceduralActionPose('idle', 0);
  const b = computeProceduralActionPose('sit', 0);
  const mid = interpolateJointPoses(a, b, 0.5);
  assert.equal(
    Math.round(mid.leftHipDeg),
    Math.round((a.leftHipDeg + b.leftHipDeg) / 2)
  );
});

test('evaluateCharacterAtTime smoothly blends action clips, blinks, and resolves lip-sync', () => {
  const tpl = BUILT_IN_CHARACTER_TEMPLATES[0];
  const char = instantiateCharacterFromTemplate(tpl, { action: 'idle' });
  char.actionClips = [
    { id: 'c1', action: 'wave', startSec: 1.0, endSec: 3.0, expression: 'happy' },
  ];
  char.lipSyncEnabled = true;

  const beforeClip = evaluateCharacterAtTime(char, 0.4, {
    sceneDurationSec: 6,
    narrationText: 'أهلا بكم في الدرس',
  });
  assert.equal(beforeClip.activeAction, 'idle');

  const duringClip = evaluateCharacterAtTime(char, 2.0, {
    sceneDurationSec: 6,
    narrationText: 'أهلا بكم في الدرس',
  });
  assert.equal(duringClip.activeAction, 'wave');
  assert.equal(duringClip.expression, 'happy');

  // Audio-envelope driven viseme takes priority when envelope exists
  char.audioAmplitudeEnvelope = [0.02, 0.15, 0.35, 0.6, 0.9];
  assert.equal(resolveVisemeFromAudioEnvelope(char.audioAmplitudeEnvelope, 0.0, 12), 'closed');
  assert.equal(resolveVisemeFromAudioEnvelope(char.audioAmplitudeEnvelope, 0.34, 12), 'aa');

  // Text fallback viseme returns valid MouthVisemeId
  const v = resolveVisemeFromText('بسم الله نبدأ الشرح', 1.2, 6);
  assert.ok(['closed', 'aa', 'ee', 'oo', 'mbp', 'fv'].includes(v));
});
