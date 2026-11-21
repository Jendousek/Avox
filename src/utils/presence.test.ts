import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diffNewlyOnlineUsers,
  extractPresenceUsers,
  filterActiveLocalPresenceEntries,
  formatOwnerJoinAlertText,
} from './presence.ts';

test('extractPresenceUsers normalizes Supabase presence state map', () => {
  const users = extractPresenceUsers({
    'usr-1': [
      {
        userId: 'usr-1',
        displayName: 'Alex Chen',
        email: 'alex.chen@student.edu',
        lexiPoints: 960,
        onlineAt: '2026-11-21T10:00:00.000Z',
      },
    ],
    'usr-2': [
      {
        displayName: 'Maja Lindqvist',
        email: 'maja@student.edu',
        lexiPoints: 1560,
      },
    ],
  });

  assert.equal(users.size, 2);
  assert.equal(users.get('usr-1')?.lexiPoints, 960);
  assert.equal(users.get('usr-2')?.userId, 'usr-2');
});

test('diffNewlyOnlineUsers ignores self and already-online users', () => {
  const prev = new Set(['usr-owner', 'usr-already']);
  const next = new Map([
    [
      'usr-owner',
      {
        userId: 'usr-owner',
        displayName: 'Jan Lotko',
        email: 'lotkojan8@gmail.com',
        lexiPoints: 1420,
        onlineAt: '2026-11-21T10:00:00.000Z',
      },
    ],
    [
      'usr-already',
      {
        userId: 'usr-already',
        displayName: 'Clara Morales',
        email: 'clara@lexiflow.edu',
        lexiPoints: 1890,
        onlineAt: '2026-11-21T09:59:00.000Z',
      },
    ],
    [
      'usr-new',
      {
        userId: 'usr-new',
        displayName: 'Alex Chen',
        email: 'alex.chen@student.edu',
        lexiPoints: 960,
        onlineAt: '2026-11-21T10:01:00.000Z',
      },
    ],
  ]);

  const arrived = diffNewlyOnlineUsers(prev, next, 'usr-owner');
  assert.equal(arrived.length, 1);
  assert.equal(arrived[0].userId, 'usr-new');
});

test('filterActiveLocalPresenceEntries prunes stale tabs and keeps active users', () => {
  const now = 1_700_000_000_000;
  const { activeRegistry, usersById } = filterActiveLocalPresenceEntries(
    {
      'tab-fresh': {
        tabId: 'tab-fresh',
        updatedAt: now - 5_000,
        user: {
          userId: 'usr-1',
          displayName: 'Alex Chen',
          email: 'alex@student.edu',
          lexiPoints: 960,
          onlineAt: '2026-11-21T10:00:00.000Z',
        },
      },
      'tab-stale': {
        tabId: 'tab-stale',
        updatedAt: now - 60_000,
        user: {
          userId: 'usr-2',
          displayName: 'Old Tab',
          email: 'old@student.edu',
          lexiPoints: 100,
          onlineAt: '2026-11-21T09:50:00.000Z',
        },
      },
    },
    now,
    45_000
  );

  assert.equal(Object.keys(activeRegistry).length, 1);
  assert.equal(usersById.has('usr-1'), true);
  assert.equal(usersById.has('usr-2'), false);
});

test('formatOwnerJoinAlertText formats name/email and points cleanly', () => {
  const text = formatOwnerJoinAlertText(
    { displayName: 'Alex Chen', email: 'alex@student.edu', lexiPoints: 960 },
    'is now online',
    'pts'
  );
  assert.equal(text, 'Alex Chen is now online • 960 pts');

  const emailFallback = formatOwnerJoinAlertText(
    { displayName: '', email: 'alex@student.edu', lexiPoints: 42 },
    'is now online',
    'pts'
  );
  assert.equal(emailFallback, 'alex@student.edu is now online • 42 pts');
});
