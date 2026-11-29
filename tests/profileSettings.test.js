import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileWithCvId, updateProfile } from '../src/api/profile.js';
import { updateAccount } from '../src/api/auth.js';

test('getProfileWithCvId fetches GET /api/profile and returns profile and cvId', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];

  const mockPayload = {
    profile: {
      personal: { name: 'Daniel Kovacs', email: 'daniel@example.com' },
      skills: ['react', 'figma'],
    },
    cvId: 'cv-12345',
  };

  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      status: 200,
      ok: true,
      headers: {
        get(header) {
          if (header.toLowerCase() === 'content-type') return 'application/json';
          return null;
        },
      },
      json: async () => mockPayload,
    };
  };

  try {
    const result = await getProfileWithCvId();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/profile');
    assert.deepEqual(result.profile, mockPayload.profile);
    assert.equal(result.cvId, 'cv-12345');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('updateProfile calls PUT /api/profile with cvId and profile body', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];

  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      status: 200,
      ok: true,
      headers: {
        get(header) {
          if (header.toLowerCase() === 'content-type') return 'application/json';
          return null;
        },
      },
      json: async () => ({ success: true }),
    };
  };

  try {
    const profile = {
      personal: { name: 'Daniel Kovacs', email: 'daniel@example.com' },
      skills: ['react', 'figma'],
    };
    const res = await updateProfile(profile, 'cv-9876');

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/profile');
    assert.equal(requests[0].options.method, 'PUT');
    const body = JSON.parse(requests[0].options.body);
    assert.equal(body.cvId, 'cv-9876');
    assert.deepEqual(body.profile, profile);
    assert.deepEqual(res, { success: true });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('updateAccount calls PATCH /api/account with firstName and lastName', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];

  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      status: 200,
      ok: true,
      headers: {
        get(header) {
          if (header.toLowerCase() === 'content-type') return 'application/json';
          return null;
        },
      },
      json: async () => ({
        account: { firstName: 'Daniel', lastName: 'Kovacs' },
      }),
    };
  };

  try {
    const res = await updateAccount(
      { firstName: 'Daniel', lastName: 'Kovacs' },
      'user-jwt-token'
    );

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/account');
    assert.equal(requests[0].options.method, 'PATCH');
    assert.equal(requests[0].options.headers.Authorization, 'Bearer user-jwt-token');
    const body = JSON.parse(requests[0].options.body);
    assert.deepEqual(body, { firstName: 'Daniel', lastName: 'Kovacs' });
    assert.deepEqual(res.account, { firstName: 'Daniel', lastName: 'Kovacs' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
