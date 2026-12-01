const ONBOARDING = new Set(['/upload', '/preferences', '/profile/review', '/onboarding/goals']);

export function loginDestination(hasProfile, from) {
  if (!hasProfile) return '/upload';
  const path = typeof from === 'string' ? from : from?.pathname;
  if (!path || !path.startsWith('/') || path.startsWith('//') ||
      path === '/login' || path === '/register' || ONBOARDING.has(path)) return '/matches';
  return path;
}
