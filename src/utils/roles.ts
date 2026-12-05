import type { UserRole } from '../types';

/**
 * Strictly designated global administrator email addresses (case-insensitive).
 * Only accounts matching one of these 3 emails can access Owner Center or globally delete users.
 */
export const OWNER_EMAILS = [
  'lotkojan8@gmail.com',
  'ernestnovak254@gmail.com',
  'janryba248@gmail.com',
] as const;

export const GLOBAL_ADMIN_EMAILS = OWNER_EMAILS;

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (OWNER_EMAILS as readonly string[]).includes(normalized);
}

export function resolveEffectiveRole(
  email: string | null | undefined,
  storedRole: UserRole | null | undefined
): UserRole {
  if (isOwnerEmail(email)) return 'owner';
  if (storedRole === 'teacher') return 'teacher';
  return 'student';
}

export function canAccessTeacherStudio(
  email: string | null | undefined,
  role: UserRole | null | undefined
): boolean {
  return isOwnerEmail(email) || role === 'teacher' || role === 'owner';
}

export function canAccessOwnerCenter(email: string | null | undefined): boolean {
  return isOwnerEmail(email);
}

export function canDeleteUsersGlobally(email: string | null | undefined): boolean {
  return isOwnerEmail(email);
}
