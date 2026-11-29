import test from 'node:test';
import assert from 'node:assert/strict';
import { getJobFitScore } from '../src/api/trackerUtils.js';

test('getJobFitScore extracts score from various shapes', () => {
  assert.equal(getJobFitScore({ fit: 100 }), 100);
  assert.equal(getJobFitScore({ fit: '100%' }), 100);
  assert.equal(getJobFitScore({ match: { score: 80 } }), 80);
  assert.equal(getJobFitScore({ score: 95 }), 95);
  assert.equal(getJobFitScore({ fitScore: '90' }), 90);
  assert.equal(getJobFitScore({ id: 'j-1' }, { fit: 100 }), 100);
  assert.equal(getJobFitScore({ id: 'j-1', fit: 80 }, { fit: 100 }), 100);
});

test('sorting puts 100% match before 80% match regardless of initial array order', () => {
  const jobs = [
    { id: 'seon', title: 'Senior Software Engineer (AML Team)', fit: 80 },
    { id: 'instructure', title: 'Principal Software Engineer', fit: 100 },
  ];

  const sorted = [...jobs].sort((a, b) => getJobFitScore(b) - getJobFitScore(a));

  assert.equal(sorted[0].id, 'instructure');
  assert.equal(sorted[0].fit, 100);
  assert.equal(sorted[1].id, 'seon');
  assert.equal(sorted[1].fit, 80);
});

test('top match badge logic awards Top Match only to 100% role and never to 80% role', () => {
  const jobs = [
    { id: 'instructure', title: 'Principal Software Engineer', fit: 100 },
    { id: 'seon', title: 'Senior Software Engineer (AML Team)', fit: 80 },
  ];
  const candidateTopFit = 100;

  const cardBadges = jobs.map((job, idx) => {
    const fitScore = getJobFitScore(job);
    const isTopScore = candidateTopFit > 0 && fitScore >= candidateTopFit;
    const isFirstOfTop = isTopScore && jobs.findIndex((j) => getJobFitScore(j) >= candidateTopFit) === idx;
    return isFirstOfTop ? 'Top match' : 'bookmark';
  });

  assert.equal(cardBadges[0], 'Top match');
  assert.equal(cardBadges[1], 'bookmark');
});

test('single 80% role does not receive Top Match when candidate top match is 100%', () => {
  const jobs = [
    { id: 'seon', title: 'Senior Software Engineer (AML Team)', fit: 80 },
  ];
  const candidateTopFit = 100;

  const cardBadges = jobs.map((job, idx) => {
    const fitScore = getJobFitScore(job);
    const isTopScore = candidateTopFit > 0 && fitScore >= candidateTopFit;
    const isFirstOfTop = isTopScore && jobs.findIndex((j) => getJobFitScore(j) >= candidateTopFit) === idx;
    return isFirstOfTop ? 'Top match' : 'bookmark';
  });

  assert.equal(cardBadges[0], 'bookmark');
});
