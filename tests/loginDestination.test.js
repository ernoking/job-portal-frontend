import test from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination } from '../src/auth/loginDestination.js';

test('returning users skip onboarding, including an old upload redirect', () => {
  for (const path of [undefined, '/upload', '/preferences', '/profile/review', '/onboarding/goals']) {
    assert.equal(loginDestination(true, path), '/matches');
  }
});
test('users without a profile must complete onboarding even after a protected deep link', () => {
  assert.equal(loginDestination(false, { pathname: '/applications' }), '/upload');
});
test('returning users keep meaningful protected destinations', () => {
  for (const path of ['/settings', '/profile', '/applications', '/jobs/123/apply']) {
    assert.equal(loginDestination(true, { pathname: path }), path);
  }
});
test('login destination rejects external or authentication destinations', () => {
  for (const path of ['//example.com', 'https://example.com', '/login', '/register']) {
    assert.equal(loginDestination(true, path), '/matches');
  }
});
