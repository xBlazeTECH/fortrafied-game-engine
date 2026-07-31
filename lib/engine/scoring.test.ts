import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  classificationCredit,
  computeSpeedBonus,
  gradeBonusSelection,
  isOverClassified,
  nextStreak,
  scoreBonus,
  scoreRound,
  streakMultiplierFor,
} from './scoring';
import type { BonusConfig, ClassificationLevel, ScoringConfig } from './types';

const scoring: ScoringConfig = {
  basePoints: 100,
  difficultyMultiplier: { easy: 1, medium: 1.25, hard: 1.5 },
  speedBonus: { maxBonus: 50 },
  streak: { enabled: true, bonusPerStep: 0.1, maxMultiplier: 2 },
  penalty: { wrong: 0, timeout: 0, hint: 25 },
  overCreditFactor: 0.4,
  floorAtZero: true,
};

const base = {
  scoring,
  difficulty: 'easy' as const,
  partial: 1,
  answered: true,
  msRemaining: 0,
  msLimit: 15000,
  streak: 0,
  hintUsed: false,
};

describe('speed bonus', () => {
  test('is zero with no clock left', () => {
    assert.equal(computeSpeedBonus(scoring, 0, 15000), 0);
  });

  test('is half at the halfway point', () => {
    assert.equal(computeSpeedBonus(scoring, 7500, 15000), 25);
  });

  test('is full with the whole clock left', () => {
    assert.equal(computeSpeedBonus(scoring, 15000, 15000), 50);
  });

  test('is zero for an untimed round rather than dividing by zero', () => {
    assert.equal(computeSpeedBonus(scoring, 0, 0), 0);
  });

  test('clamps when remaining exceeds the limit', () => {
    assert.equal(computeSpeedBonus(scoring, 99000, 15000), 50);
  });
});

describe('streak multiplier', () => {
  test('is 1 at streak zero', () => {
    assert.equal(streakMultiplierFor(scoring, 0), 1);
  });

  test('grows by bonusPerStep', () => {
    assert.equal(streakMultiplierFor(scoring, 3), 1.3);
  });

  test('caps at maxMultiplier', () => {
    assert.equal(streakMultiplierFor(scoring, 50), 2);
  });

  test('is 1 when streaks are disabled', () => {
    const off = { ...scoring, streak: { ...scoring.streak, enabled: false } };
    assert.equal(streakMultiplierFor(off, 5), 1);
  });

  test('only an exact answer continues a streak', () => {
    assert.equal(nextStreak(3, 1), 4);
    assert.equal(nextStreak(3, 0.4), 0, 'partial credit must break the streak');
    assert.equal(nextStreak(3, 0), 0);
  });
});

describe('scoreRound', () => {
  test('awards base points for a correct, slow, unstreaked answer', () => {
    assert.equal(scoreRound(base).points, 100);
  });

  test('applies the difficulty multiplier', () => {
    assert.equal(scoreRound({ ...base, difficulty: 'hard' }).points, 150);
  });

  test('adds the speed bonus', () => {
    assert.equal(scoreRound({ ...base, msRemaining: 15000 }).points, 150);
  });

  test('multiplies base and speed together by the streak', () => {
    // (100 + 50) * 1.2 = 180
    assert.equal(scoreRound({ ...base, msRemaining: 15000, streak: 2 }).points, 180);
  });

  test('awards nothing for a wrong answer', () => {
    assert.equal(scoreRound({ ...base, partial: 0 }).points, 0);
  });

  test('gives partial credit without a speed bonus', () => {
    const r = scoreRound({ ...base, partial: 0.4, msRemaining: 15000 });
    assert.equal(r.speedBonus, 0, 'partial answers must not earn speed');
    assert.equal(r.points, 40);
  });

  test('gives partial credit without a streak multiplier', () => {
    const r = scoreRound({ ...base, partial: 0.4, streak: 5 });
    assert.equal(r.streakMultiplier, 1);
    assert.equal(r.points, 40);
  });

  test('subtracts the hint penalty', () => {
    assert.equal(scoreRound({ ...base, hintUsed: true }).points, 75);
  });

  test('applies the timeout penalty when configured', () => {
    const punitive = { ...scoring, penalty: { wrong: 0, timeout: 30, hint: 25 } };
    const r = scoreRound({ ...base, scoring: punitive, answered: false, partial: 0 });
    assert.equal(r.points, 0, 'floorAtZero keeps the round from going negative');
  });

  test('floors at zero when configured', () => {
    const punitive = { ...scoring, penalty: { wrong: 500, timeout: 0, hint: 0 } };
    assert.equal(scoreRound({ ...base, scoring: punitive, partial: 0 }).points, 0);
  });

  test('goes negative when floorAtZero is off', () => {
    const punitive = {
      ...scoring,
      floorAtZero: false,
      penalty: { wrong: 40, timeout: 0, hint: 0 },
    };
    assert.equal(scoreRound({ ...base, scoring: punitive, partial: 0 }).points, -40);
  });

  test('honours a per-round points override', () => {
    assert.equal(scoreRound({ ...base, pointsOverride: 250 }).points, 250);
  });

  test('applies the expert multiplier', () => {
    assert.equal(scoreRound({ ...base, expert: true }).points, 150);
  });

  test('defaults the expert multiplier to 1.5 when unset', () => {
    const noMult = { ...scoring, expertMultiplier: undefined };
    assert.equal(scoreRound({ ...base, scoring: noMult, expert: true }).points, 150);
  });
});

describe('bonus grading', () => {
  test('splits selections into hits, misses, and false positives', () => {
    const g = gradeBonusSelection(['a', 'c'], ['a', 'b']);
    assert.deepEqual(g.hits, ['a']);
    assert.deepEqual(g.misses, ['b']);
    assert.deepEqual(g.falsePositives, ['c']);
  });

  test('an empty correct set makes every selection a false positive', () => {
    const g = gradeBonusSelection(['a'], []);
    assert.deepEqual(g.hits, []);
    assert.deepEqual(g.falsePositives, ['a']);
  });

  test('selecting nothing when nothing applies is clean', () => {
    const g = gradeBonusSelection([], []);
    assert.deepEqual(g, { hits: [], misses: [], falsePositives: [] });
  });
});

describe('bonus scoring', () => {
  const bonus: BonusConfig = {
    enabled: true,
    kind: 'indicators',
    windowSeconds: 6,
    pointsPerCorrect: 15,
    penaltyPerFalsePositive: 10,
    requireAll: false,
    skippable: true,
    floorAtZero: true,
  };

  test('awards points per hit', () => {
    assert.equal(scoreBonus(bonus, gradeBonusSelection(['a', 'b'], ['a', 'b'])), 30);
  });

  test('penalises false positives', () => {
    // 2 hits (30) - 1 false positive (10) = 20
    assert.equal(scoreBonus(bonus, gradeBonusSelection(['a', 'b', 'x'], ['a', 'b'])), 20);
  });

  test('selecting everything is not a winning strategy', () => {
    const grade = gradeBonusSelection(['a', 'b', 'x', 'y', 'z'], ['a', 'b']);
    assert.equal(scoreBonus(bonus, grade), 0, '30 - 30 = 0');
  });

  test('floors at zero when configured', () => {
    const grade = gradeBonusSelection(['x', 'y', 'z'], ['a']);
    assert.equal(scoreBonus(bonus, grade), 0);
  });

  test('goes negative when floorAtZero is off', () => {
    const noFloor = { ...bonus, floorAtZero: false };
    assert.equal(scoreBonus(noFloor, gradeBonusSelection(['x'], ['a'])), -10);
  });

  test('requireAll pays only on a perfect selection', () => {
    const strict = { ...bonus, requireAll: true, pointsPerCorrect: 25 };
    assert.equal(scoreBonus(strict, gradeBonusSelection(['a'], ['a'])), 25);
    assert.equal(scoreBonus(strict, gradeBonusSelection(['a'], ['a', 'b'])), 0, 'a miss zeroes it');
    assert.equal(scoreBonus(strict, gradeBonusSelection(['a', 'x'], ['a'])), 0, 'an FP zeroes it');
  });

  test('a disabled bonus contributes exactly zero', () => {
    const off = { ...bonus, enabled: false };
    assert.equal(scoreBonus(off, gradeBonusSelection(['a', 'b'], ['a', 'b'])), 0);
  });
});

describe('classification credit — upward only', () => {
  const levels: ClassificationLevel[] = [
    { id: 'public', label: 'Public', rank: 0 },
    { id: 'internal', label: 'Internal', rank: 1 },
    { id: 'confidential', label: 'Confidential', rank: 2 },
    { id: 'restricted', label: 'Restricted', rank: 3 },
  ];

  test('exact match earns full credit', () => {
    assert.equal(classificationCredit('confidential', 'confidential', levels), 1);
  });

  test('over-classifying by one earns the factor', () => {
    assert.equal(classificationCredit('restricted', 'confidential', levels), 0.4);
  });

  test('over-classifying by two decays further', () => {
    assert.equal(classificationCredit('restricted', 'internal', levels), 0.16);
  });

  test('over-classifying by three decays further still', () => {
    assert.equal(classificationCredit('restricted', 'public', levels), 0.064);
  });

  test('under-classifying by one earns nothing', () => {
    assert.equal(classificationCredit('confidential', 'restricted', levels), 0);
  });

  test('under-classifying badly earns nothing', () => {
    assert.equal(classificationCredit('public', 'restricted', levels), 0);
  });

  test('a custom factor is honoured', () => {
    assert.equal(classificationCredit('restricted', 'confidential', levels, 0.5), 0.5);
  });

  test('an unknown level earns nothing rather than throwing', () => {
    assert.equal(classificationCredit('cosmic', 'public', levels), 0);
  });

  test('isOverClassified reports the direction for the feedback screen', () => {
    assert.equal(isOverClassified('restricted', 'internal', levels), true);
    assert.equal(isOverClassified('public', 'internal', levels), false);
    assert.equal(isOverClassified('internal', 'internal', levels), false);
  });

  test('the full credit matrix', () => {
    const ids = levels.map((l) => l.id);
    const matrix = ids.map((guess) =>
      ids.map((answer) => classificationCredit(guess, answer, levels)),
    );
    assert.deepEqual(matrix, [
      //         public internal confidential restricted   <- actual answer
      /* public       */ [1, 0, 0, 0],
      /* internal     */ [0.4, 1, 0, 0],
      /* confidential */ [0.16, 0.4, 1, 0],
      /* restricted   */ [0.064, 0.16, 0.4, 1],
    ]);
  });
});
