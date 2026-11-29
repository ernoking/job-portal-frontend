import { request } from './http.js';

/**
 * Authenticates an existing user against the backend.
 *
 * @param {{ email: string, password: string }} credentials
 * @returns {Promise<{ token: string, expiresAt: number, user: object, success: boolean }>}
 */
export async function loginUser(credentials) {
  const data = await request('/api/auth/login', {
    method: 'POST',
    body: {
      email: credentials.email,
      password: credentials.password,
    },
  });
  return { ...data, success: true };
}

/**
 * Registers a new user account with the backend.
 *
 * @param {{ firstName: string, lastName: string, middleName?: string, email: string, password: string, agreeTerms: boolean }} userData
 * @returns {Promise<{ token: string, expiresAt: number, user: object, success: boolean }>}
 */
export async function registerUser(userData) {
  const data = await request('/api/auth/register', {
    method: 'POST',
    body: userData,
  });
  return { ...data, success: true };
}

/**
 * Revokes the current session on the backend.
 *
 * @param {string} [token]
 * @returns {Promise<null>}
 */
export async function logoutUser(token) {
  return await request('/api/auth/logout', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

/**
 * Fetches the currently authenticated user from /api/me.
 *
 * @param {string} [token]
 * @returns {Promise<object>} The public user object
 */
export async function getCurrentUser(token) {
  const data = await request('/api/me', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  return data?.user ?? data;
}

/**
 * Updates the current user's profile names (firstName, lastName, middleName) in public.users.
 * Backend contract (US1/AJSP-2): PATCH /api/account
 *
 * @param {{ firstName?: string, lastName?: string, middleName?: string }} data
 * @param {string} [token]
 * @returns {Promise<{ account: object }>}
 */
export async function updateAccount(data, token) {
  return await request('/api/account', {
    method: 'PATCH',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: data,
  });
}

/**
 * Permanently deletes the current user's account and data.
 * Backend contract (AJSP-63): DELETE /api/account with JSON body { password }
 *
 * @param {string} password The user's current password
 * @param {string} [token]
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteAccount(password, token) {
  return await request('/api/account', {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: { password },
  });
}

// Recovery never creates a normal application session in browser storage.
export function requestPasswordReset(email) {
  return request('/api/auth/forgot-password', { method: 'POST', body: { email } });
}

export function resetPassword({ accessToken, refreshToken, password }) {
  return request('/api/auth/reset-password', {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}` },
    body: { refreshToken, password },
  });
}
