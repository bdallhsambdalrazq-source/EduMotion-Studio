import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultQuizItem,
  filterQuestionBank,
  gradeQuizResponses,
  QUIZ_TYPE_LABELS,
} from './quizEngine';
import type { QuizQuestionType } from '../types/studio';

const ALL_TYPES: QuizQuestionType[] = [
  'mcq',
  'multi_select',
  'true_false',
  'short_answer',
  'essay',
  'fill_blank',
  'matching',
  'ordering',
  'drag_words',
  'hotspot',
  'math',
];

test('creates valid default quiz items for all 11 assessment types', () => {
  for (const type of ALL_TYPES) {
    assert.ok(QUIZ_TYPE_LABELS[type].ar);
    const q = createDefaultQuizItem(type, 'ar');
    assert.equal(q.type, type);
    assert.ok(q.question.length > 0);
  }
});

test('grades multi_select, math tolerance, matching, ordering, hotspot, and manual essay properly', () => {
  const multi = createDefaultQuizItem('multi_select', 'en');
  const mathQ = createDefaultQuizItem('math', 'en');
  const matchQ = createDefaultQuizItem('matching', 'en');
  const orderQ = createDefaultQuizItem('ordering', 'en');
  const hotspotQ = createDefaultQuizItem('hotspot', 'en');
  const essayQ = createDefaultQuizItem('essay', 'en');

  const summary = gradeQuizResponses(
    [multi, mathQ, matchQ, orderQ, hotspotQ, essayQ],
    [
      { quizId: multi.id, selectedOptions: ['Correct 1', 'Correct 2'] },
      { quizId: mathQ.id, answerText: '18.005' },
      { quizId: matchQ.id, matchingMap: { Resistance: 'Ohm (Ω)', Current: 'Ampere (A)' } },
      { quizId: orderQ.id, orderedItems: ['Identify Givens', 'Apply Formula', 'Verify Result'] },
      { quizId: hotspotQ.id, hotspotClick: { x: 52, y: 49 } },
      { quizId: essayQ.id, answerText: 'Student essay response' },
    ]
  );

  assert.equal(summary.pendingManualCount, 1);
  assert.equal(summary.totalEarned, 5);
  assert.equal(summary.totalAutoMax, 5);
  assert.equal(summary.percentageAuto, 100);
});

test('filters question bank by search query, difficulty, and type', () => {
  const bank = [
    { ...createDefaultQuizItem('math', 'ar'), difficulty: 'hard' as const, lessonTag: 'جبر' },
    { ...createDefaultQuizItem('mcq', 'ar'), difficulty: 'easy' as const, lessonTag: 'فيزياء' },
  ];
  assert.equal(filterQuestionBank(bank, { difficulty: 'hard' }).length, 1);
  assert.equal(filterQuestionBank(bank, { type: 'mcq' }).length, 1);
  assert.equal(filterQuestionBank(bank, { query: 'فيزياء' }).length, 1);
});
