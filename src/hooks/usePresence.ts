import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { PresenceUserPayload, Profile } from '../types';
import {
  diffNewlyOnlineUsers,
  extractPresenceUsers,
  filterActiveLocalPresenceEntries,
  type LocalPresenceTabRecord,
} from '../utils/presence';

const LOCAL_PRESENCE_CHANNEL = 'lexiflow_presence_channel_v1';
const LOCAL_PRESENCE_REGISTRY_KEY = 'lexiflow_presence_tabs_v1';

interface UsePresenceOptions {
  currentUser: Profile | null;
  onRemoteUserOnline?: (user: PresenceUserPayload) => void;
}

function readLocalRegistry(): Record<string, LocalPresenceTabRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_PRESENCE_REGISTRY_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalPresenceTabRecord>;
  } catch {
    return {};
  }
}

function writeLocalRegistry(registry: Record<string, LocalPresenceTabRecord>): void {
  try {
    localStorage.setItem(LOCAL_PRESENCE_REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // Ignore storage quota errors
  }
}

export function usePresence({
  currentUser,
  onRemoteUserOnline,
}: UsePresenceOptions): Set<string> {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const onRemoteUserOnlineRef = useRef(onRemoteUserOnline);
  const knownOnlineIdsRef = useRef<Set<string>>(new Set());
  const initialSyncDoneRef = useRef(false);

  useEffect(() => {
    onRemoteUserOnlineRef.current = onRemoteUserOnline;
  }, [onRemoteUserOnline]);

  // Reset tracking when signed-in user changes
  useEffect(() => {
    knownOnlineIdsRef.current = new Set();
    initialSyncDoneRef.current = false;
    if (!currentUser) {
      setOnlineUserIds(new Set());
    }
  }, [currentUser?.id]);

  const userId = currentUser?.id ?? null;
  const displayName = currentUser?.displayName ?? '';
  const email = currentUser?.email ?? '';
  const lexiPoints = currentUser?.lexiPoints ?? 0;

  // Mode 1: Real Supabase Realtime Presence
  useEffect(() => {
    const sb = supabase;
    if (!sb || !userId) return;

    const channel = sb.channel('lexiflow-online-presence', {
      config: {
        presence: {
          key: userId,
        },
      },
    });

    const applyRemoteUsers = (usersMap: Map<string, PresenceUserPayload>) => {
      const nextIds = new Set(usersMap.keys());
      nextIds.add(userId);

      if (!initialSyncDoneRef.current) {
        knownOnlineIdsRef.current = nextIds;
        initialSyncDoneRef.current = true;
      } else {
        const newlyArrived = diffNewlyOnlineUsers(
          knownOnlineIdsRef.current,
          usersMap,
          userId
        );
        knownOnlineIdsRef.current = nextIds;
        if (onRemoteUserOnlineRef.current) {
          for (const arrived of newlyArrived) {
            onRemoteUserOnlineRef.current(arrived);
          }
        }
      }

      setOnlineUserIds(nextIds);
    };

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<Partial<PresenceUserPayload>>();
        applyRemoteUsers(extractPresenceUsers(state));
      })
      .on('presence', { event: 'join' }, ({ key, newPresences }) => {
        const state = channel.presenceState<Partial<PresenceUserPayload>>();
        const usersMap = extractPresenceUsers(state);
        if (Array.isArray(newPresences) && newPresences.length > 0) {
          const latest = newPresences[newPresences.length - 1] as Partial<PresenceUserPayload>;
          const joinedId = String(latest.userId ?? key).trim();
          if (joinedId && !usersMap.has(joinedId)) {
            usersMap.set(joinedId, {
              userId: joinedId,
              displayName: String(latest.displayName ?? ''),
              email: String(latest.email ?? ''),
              lexiPoints: Number(latest.lexiPoints ?? 0),
              onlineAt: String(latest.onlineAt ?? new Date().toISOString()),
            });
          }
        }
        applyRemoteUsers(usersMap);
      })
      .on('presence', { event: 'leave' }, () => {
        const state = channel.presenceState<Partial<PresenceUserPayload>>();
        applyRemoteUsers(extractPresenceUsers(state));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            userId,
            displayName,
            email,
            lexiPoints,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      channel.untrack().catch(() => {});
      sb.removeChannel(channel);
    };
  }, [userId, displayName, email, lexiPoints]);

  // Mode 2: Local Cross-Tab BroadcastChannel + Storage Sync (when Supabase is not configured)
  useEffect(() => {
    if (supabase || !userId) return;

    const tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const bc =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(LOCAL_PRESENCE_CHANNEL)
        : null;

    const buildPayload = (): PresenceUserPayload => ({
      userId,
      displayName,
      email,
      lexiPoints,
      onlineAt: new Date().toISOString(),
    });

    const syncFromLocalRegistry = (emitJoinAlerts: boolean) => {
      const now = Date.now();
      const raw = readLocalRegistry();
      const { activeRegistry, usersById } = filterActiveLocalPresenceEntries(raw, now);

      if (Object.keys(activeRegistry).length !== Object.keys(raw).length) {
        writeLocalRegistry(activeRegistry);
      }

      const nextIds = new Set(usersById.keys());
      nextIds.add(userId);

      if (!initialSyncDoneRef.current) {
        knownOnlineIdsRef.current = nextIds;
        initialSyncDoneRef.current = true;
      } else {
        if (emitJoinAlerts && onRemoteUserOnlineRef.current) {
          const newlyArrived = diffNewlyOnlineUsers(
            knownOnlineIdsRef.current,
            usersById,
            userId
          );
          for (const arrived of newlyArrived) {
            onRemoteUserOnlineRef.current(arrived);
          }
        }
        knownOnlineIdsRef.current = nextIds;
      }

      setOnlineUserIds(nextIds);
    };

    const safePostSync = () => {
      try {
        bc?.postMessage({ type: 'presence:sync', tabId });
      } catch {
        // Ignore if channel already closed
      }
    };

    const publishOwnPresence = () => {
      const now = Date.now();
      const { activeRegistry } = filterActiveLocalPresenceEntries(readLocalRegistry(), now);
      activeRegistry[tabId] = {
        tabId,
        user: buildPayload(),
        updatedAt: now,
      };
      writeLocalRegistry(activeRegistry);
      safePostSync();
      syncFromLocalRegistry(false);
    };

    const removeOwnPresence = () => {
      const current = readLocalRegistry();
      if (current[tabId]) {
        delete current[tabId];
        writeLocalRegistry(current);
      }
      safePostSync();
    };

    // Establish baseline before registering self, then announce presence
    syncFromLocalRegistry(false);
    publishOwnPresence();

    const handleMessage = () => {
      syncFromLocalRegistry(true);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_PRESENCE_REGISTRY_KEY) {
        syncFromLocalRegistry(true);
      }
    };

    bc?.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('pagehide', removeOwnPresence);
    window.addEventListener('beforeunload', removeOwnPresence);

    const heartbeatTimer = window.setInterval(publishOwnPresence, 15_000);

    return () => {
      window.clearInterval(heartbeatTimer);
      removeOwnPresence();
      bc?.removeEventListener('message', handleMessage);
      bc?.close();
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('pagehide', removeOwnPresence);
      window.removeEventListener('beforeunload', removeOwnPresence);
    };
  }, [userId, displayName, email, lexiPoints]);

  return onlineUserIds;
}
