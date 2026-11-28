/**
 * Where the Admin lands after signing in (spec AC-01, AC-04): the page they asked for when it is an
 * Admin area address, otherwise the Admin area start page. Never another site, a public page or the
 * sign-in form itself.
 */
export const ADMIN_START_PATH = '/admin';
const SIGN_IN_PATH = '/admin/sign-in';

export function safeReturnTarget(next: string | undefined): string {
  if (!next || !isAdminPath(next)) return ADMIN_START_PATH;
  return next;
}

function isAdminPath(next: string): boolean {
  // Only printable ASCII without a backslash: no control characters, no `\` that browsers read as `/`.
  if (!/^[\x21-\x5b\x5d-\x7e]+$/.test(next)) return false;
  const path = next.split(/[?#]/, 1)[0]!;
  if (path !== ADMIN_START_PATH && !path.startsWith(`${ADMIN_START_PATH}/`)) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (decoded.split('/').some((segment) => segment === '.' || segment === '..')) return false;
  if (decoded.includes('\\') || decoded.includes('//')) return false;
  return decoded !== SIGN_IN_PATH && !decoded.startsWith(`${SIGN_IN_PATH}/`);
}
