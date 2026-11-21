import type { PresenceUserPayload } from '../types';

export interface LocalPresenceTabRecord {
  tabId: string;
  user: PresenceUserPayload;
  updatedAt: number;
}

export function extractPresenceUsers(
  stateMap: Record<string, Array<Partial<PresenceUserPayload>>>
): Map<string, PresenceUserPayload> {
  const result = new Map<string, PresenceUserPayload>();
  for (const [presenceKey, entries] of Object.entries(stateMap)) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    const latest = entries[entries.length - 1];
    const userId = String(latest.userId ?? presenceKey).trim();
    if (!userId) continue;

    result.set(userId, {
      userId,
      displayName: String(latest.displayName ?? '').trim(),
      email: String(latest.email ?? '').trim(),
      lexiPoints: Number(latest.lexiPoints ?? 0),
      onlineAt: String(latest.onlineAt ?? ''),
    });
  }
  return result;
}

export function diffNewlyOnlineUsers(
  previousOnlineIds: Set<string>,
  nextUsers: Map<string, PresenceUserPayload>,
  selfUserId: string
): PresenceUserPayload[] {
  const newlyOnline: PresenceUserPayload[] = [];
  for (const [userId, payload] of nextUsers.entries()) {
    if (userId === selfUserId) continue;
    if (!previousOnlineIds.has(userId)) {
      newlyOnline.push(payload);
    }
  }
  return newlyOnline;
}

export function filterActiveLocalPresenceEntries(
  registry: Record<string, LocalPresenceTabRecord>,
  nowMs: number,
  staleMs: number = 45_000
): {
  activeRegistry: Record<string, LocalPresenceTabRecord>;
  usersById: Map<string, PresenceUserPayload>;
} {
  const activeRegistry: Record<string, LocalPresenceTabRecord> = {};
  const usersById = new Map<string, PresenceUserPayload>();

  for (const [tabId, record] of Object.entries(registry)) {
    if (!record || !record.user || !record.user.userId) continue;
    if (nowMs - record.updatedAt > staleMs) continue;
    activeRegistry[tabId] = record;
    const existing = usersById.get(record.user.userId);
    if (!existing || record.user.onlineAt >= existing.onlineAt) {
      usersById.set(record.user.userId, record.user);
    }
  }

  return { activeRegistry, usersById };
}

export function formatOwnerJoinAlertText(
  user: Pick<PresenceUserPayload, 'displayName' | 'email' | 'lexiPoints'>,
  onlinePhrase: string,
  ptsLabel: string
): string {
  const label = user.displayName.trim() || user.email.trim() || 'User';
  return `${label} ${onlinePhrase} • ${user.lexiPoints.toLocaleString()} ${ptsLabel}`;
}
