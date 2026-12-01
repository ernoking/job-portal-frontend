import test from 'node:test';
import assert from 'node:assert/strict';
import { previewReplacement, saveReplacement } from '../src/api/profile.js';
import { getDraft, setDraft } from '../src/onboarding/draftStore.js';

test('replacement previews do not overwrite onboarding or the saved profile; only confirmation writes', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  setDraft({ cvId: 'original', previewId: 'onboarding-preview', profile: { skills: ['existing'] } });
  const before = structuredClone(getDraft());
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { status: 200, ok: true, headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => ({ previewId: 'replacement-preview', baseProfile: { skills: ['existing'] }, generatedProfile: { skills: ['new'] } }) };
  };
  try {
    const controller = new AbortController();
    await previewReplacement('saved-cv', { signal: controller.signal });
    assert.equal(calls[0].url, '/api/cv/saved-cv/profile/preview');
    assert.equal(calls[0].options.method, 'POST');
    assert.deepEqual(getDraft(), before);
    assert.equal(calls.filter(call => call.options.method === 'PUT').length, 0);
    await saveReplacement('replacement-preview', ['skills']);
    assert.equal(calls[1].url, '/api/profile');
    assert.equal(calls[1].options.method, 'PUT');
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      previewId: 'replacement-preview', refreshFields: ['skills'], edits: {},
    });
    assert.deepEqual(getDraft(), before);
  } finally { globalThis.fetch = originalFetch; }
});

test('replacement confirmation exposes stale reviews instead of silently resubmitting', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 409, ok: false,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: async () => ({ error: { code: 'PROFILE_REVIEW_STALE', message: 'Analyse again.' } }),
  });
  try { await assert.rejects(saveReplacement('preview', []), error => error.status === 409); }
  finally { globalThis.fetch = originalFetch; }
});
