import type {
  Classroom,
  LiveAnswerRecord,
  LivePlayer,
  LiveQuestionPrivate,
  LiveQuestionPublic,
  LiveRoundReveal,
  LiveSession,
  LiveSessionSettings,
  LiveSessionStatus,
  Profile,
  VocabItem,
  VocabPackage,
} from '../types';
import {
  buildLiveQuestionDeck,
  canHostLivePackage,
  classifyLiveArenaRpcError,
  computeOptionDistribution,
  evaluateLiveAnswer,
  generateLivePin,
  isLiveArenaSchemaOrNetworkError,
  sanitizeLiveSettings,
  sortLiveStandings,
  toPublicLiveQuestion,
  type LiveArenaErrorCode,
  type LiveArenaOperationContext,
} from '../utils/liveArenaEngine';
import { isOwnerEmail } from '../utils/roles';
import { isSupabaseConfigured, supabase } from './supabase';

export type { LiveArenaErrorCode };

export class LiveArenaError extends Error {
  code: LiveArenaErrorCode;
  constructor(code: LiveArenaErrorCode, message?: string) {
    super(message || code);
    this.code = code;
  }
}

export interface LiveSessionSnapshot {
  session: LiveSession | null;
  players: LivePlayer[];
  answers: LiveAnswerRecord[];
}

export interface StoredPlayerSeat {
  sessionId: string;
  pin: string;
  playerId: string;
  playerToken: string;
  nickname: string;
}

export interface StoredHostSeat {
  sessionId: string;
  pin: string;
  hostUserId: string;
}

const LOCAL_STORE_KEY = 'avox_live_arena_store_v1';
const SEAT_STORAGE_KEY = 'avox_live_seat_v1';
const HOST_STORAGE_KEY = 'avox_live_host_v1';
const BC_CHANNEL_NAME = 'avox_live_arena_bc_v1';

interface LocalArenaStore {
  sessions: Record<string, LiveSession>;
  questionsBySession: Record<string, LiveQuestionPrivate[]>;
  playersBySession: Record<string, Array<LivePlayer & { tokenHash: string }>>;
  answersBySession: Record<string, LiveAnswerRecord[]>;
}

type LocalSubscriber = (sessionId: string) => void;
const localSubscribers = new Set<LocalSubscriber>();
let sharedBc: BroadcastChannel | null = null;
let storageListenerAttached = false;

function ensureBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined') return null;
  if (!sharedBc && typeof BroadcastChannel !== 'undefined') {
    sharedBc = new BroadcastChannel(BC_CHANNEL_NAME);
    sharedBc.onmessage = (ev) => {
      const sessionId = typeof ev?.data?.sessionId === 'string' ? ev.data.sessionId : '';
      if (sessionId) {
        notifyLocalSubscribers(sessionId);
      }
    };
  }
  if (!storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener('storage', (ev) => {
      if (ev.key === LOCAL_STORE_KEY) {
        localSubscribers.forEach((cb) => cb('*'));
      }
    });
  }
  return sharedBc;
}

function notifyLocalSubscribers(sessionId: string): void {
  localSubscribers.forEach((cb) => cb(sessionId));
}

function broadcastLocalSessionChange(sessionId: string): void {
  const bc = ensureBroadcastChannel();
  try {
    bc?.postMessage({ sessionId, ts: Date.now() });
  } catch {
    // Ignore channel errors
  }
  notifyLocalSubscribers(sessionId);
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function hashToken(token: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(token)
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback hash below
  }
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

let memoryStore: LocalArenaStore = {
  sessions: {},
  questionsBySession: {},
  playersBySession: {},
  answersBySession: {},
};

function readLocalStore(): LocalArenaStore {
  const empty: LocalArenaStore = {
    sessions: {},
    questionsBySession: {},
    playersBySession: {},
    answersBySession: {},
  };
  if (typeof localStorage === 'undefined') return memoryStore;
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return memoryStore;
    const parsed = JSON.parse(raw) as Partial<LocalArenaStore>;
    const nowMs = Date.now();
    const sessions: Record<string, LiveSession> = {};
    for (const [id, sess] of Object.entries(parsed.sessions ?? {})) {
      if (sess && Date.parse(sess.expiresAt) > nowMs) {
        sessions[id] = sess;
      }
    }
    const nextStore: LocalArenaStore = {
      sessions,
      questionsBySession: parsed.questionsBySession ?? {},
      playersBySession: parsed.playersBySession ?? {},
      answersBySession: parsed.answersBySession ?? {},
    };
    memoryStore = nextStore;
    return nextStore;
  } catch {
    return memoryStore ?? empty;
  }
}

function writeLocalStore(store: LocalArenaStore): void {
  memoryStore = store;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
  } catch {
    // Keep memoryStore active even if localStorage quota is restricted
  }
}

function isLocalSessionId(sessionId: string): boolean {
  if (!sessionId) return false;
  const store = readLocalStore();
  return Boolean(store.sessions[sessionId]);
}

function findLocalSessionByPin(cleanPin: string): LiveSession | null {
  const store = readLocalStore();
  return (
    Object.values(store.sessions).find(
      (s) => s.pin === cleanPin && Date.parse(s.expiresAt) > Date.now()
    ) ?? null
  );
}

function mapRpcError(
  err: unknown,
  context: LiveArenaOperationContext
): LiveArenaError {
  const { code, message } = classifyLiveArenaRpcError(err, context);
  return new LiveArenaError(code, message);
}

// ---------- Per-tab Seat & Host Persistence (sessionStorage) ----------

export function readStoredPlayerSeat(): StoredPlayerSeat | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(SEAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPlayerSeat;
    if (!parsed?.sessionId || !parsed?.playerId || !parsed?.playerToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoredPlayerSeat(seat: StoredPlayerSeat | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (!seat) {
      sessionStorage.removeItem(SEAT_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SEAT_STORAGE_KEY, JSON.stringify(seat));
    }
  } catch {
    // Ignore storage errors
  }
}

export function readStoredHostSeat(): StoredHostSeat | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredHostSeat;
    if (!parsed?.sessionId || !parsed?.hostUserId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoredHostSeat(seat: StoredHostSeat | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (!seat) {
      sessionStorage.removeItem(HOST_STORAGE_KEY);
    } else {
      sessionStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(seat));
    }
  } catch {
    // Ignore storage errors
  }
}

// ---------- Row Mappers (Supabase) ----------

function mapDbSession(row: Record<string, unknown>): LiveSession {
  return {
    id: String(row.id),
    pin: String(row.pin),
    hostUserId: String(row.host_user_id),
    hostName: String(row.host_name ?? 'Host'),
    packageId: String(row.package_id),
    classId: row.class_id ? String(row.class_id) : null,
    title: String(row.title ?? ''),
    targetLang: String(row.target_lang ?? 'en-US'),
    status: String(row.status) as LiveSessionStatus,
    currentQuestionIndex: Number(row.current_question_index ?? 0),
    totalQuestions: Number(row.total_questions ?? 0),
    phaseStartedAt: String(row.phase_started_at),
    phaseDeadlineAt: row.phase_deadline_at ? String(row.phase_deadline_at) : null,
    settings: sanitizeLiveSettings(
      (row.settings as Partial<LiveSessionSettings>) ?? undefined
    ),
    currentPrompt: (row.current_prompt_public as LiveQuestionPublic | null) ?? null,
    lastReveal: (row.last_round_reveal as LiveRoundReveal | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    expiresAt: String(row.expires_at),
  };
}

function mapDbPlayer(row: Record<string, unknown>): LivePlayer {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    userId: row.user_id ? String(row.user_id) : null,
    nickname: String(row.nickname ?? ''),
    score: Number(row.score ?? 0),
    streak: Number(row.streak ?? 0),
    bestStreak: Number(row.best_streak ?? 0),
    correctCount: Number(row.correct_count ?? 0),
    answeredCount: Number(row.answered_count ?? 0),
    totalResponseMs: Number(row.total_response_ms ?? 0),
    isKicked: Boolean(row.is_kicked),
    isConnected: row.is_connected !== false,
    joinedAt: String(row.joined_at),
    lastSeenAt: String(row.last_seen_at),
  };
}

function mapDbAnswer(row: Record<string, unknown>): LiveAnswerRecord {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    playerId: String(row.player_id),
    questionIndex: Number(row.question_index ?? 0),
    vocabItemId: String(row.vocab_item_id ?? ''),
    submittedOptionIndex:
      row.submitted_option_index === null || row.submitted_option_index === undefined
        ? null
        : Number(row.submitted_option_index),
    submittedText: row.submitted_text ? String(row.submitted_text) : null,
    isCorrect: Boolean(row.is_correct),
    pointsAwarded: Number(row.points_awarded ?? 0),
    responseMs: Number(row.response_ms ?? 0),
    createdAt: String(row.created_at),
  };
}

// ---------- Service Operations ----------

export async function createLiveSession(params: {
  hostUser: Profile;
  pkg: VocabPackage;
  cls?: Classroom | null;
  items: VocabItem[];
  settings?: Partial<LiveSessionSettings>;
}): Promise<{ session: LiveSession; questions: LiveQuestionPrivate[] }> {
  const { hostUser, pkg, cls, items, settings } = params;

  if (!canHostLivePackage(hostUser, pkg, cls)) {
    throw new LiveArenaError('unauthorized_host');
  }

  const sanitizedSettings = sanitizeLiveSettings(settings, items.length);
  const deck = buildLiveQuestionDeck(items, pkg.targetLang, sanitizedSettings);
  if (deck.length === 0) {
    throw new LiveArenaError('empty_set');
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('create_live_session', {
        p_package_id: pkg.id,
        p_class_id: cls?.id ?? pkg.classId ?? null,
        p_settings: sanitizedSettings,
        p_questions: deck,
      });
      if (!error && data) {
        const row = Array.isArray(data) ? data[0] : data;
        if (row && typeof row === 'object' && 'id' in row && 'pin' in row) {
          const session = mapDbSession(row as Record<string, unknown>);
          if (session.id && session.pin) {
            writeStoredHostSeat({
              sessionId: session.id,
              pin: session.pin,
              hostUserId: session.hostUserId,
            });
            return { session, questions: deck };
          }
        }
      }
    } catch {
      // Fall through silently to local BroadcastChannel + localStorage room creation
    }
  }

  // Local cross-tab mode
  const store = readLocalStore();
  const activePins = new Set(
    Object.values(store.sessions)
      .filter((s) => s.status !== 'CLOSED' && Date.parse(s.expiresAt) > Date.now())
      .map((s) => s.pin)
  );
  const pin = generateLivePin(activePins);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

  const session: LiveSession = {
    id: createId('live'),
    pin,
    hostUserId: hostUser.id,
    hostName: hostUser.displayName,
    packageId: pkg.id,
    classId: cls?.id ?? pkg.classId ?? null,
    title: pkg.title,
    targetLang: pkg.targetLang,
    status: 'LOBBY',
    currentQuestionIndex: 0,
    totalQuestions: deck.length,
    phaseStartedAt: nowIso,
    phaseDeadlineAt: null,
    settings: sanitizedSettings,
    currentPrompt: null,
    lastReveal: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: expiresIso,
  };

  store.sessions[session.id] = session;
  store.questionsBySession[session.id] = deck;
  store.playersBySession[session.id] = [];
  store.answersBySession[session.id] = [];
  writeLocalStore(store);

  writeStoredHostSeat({
    sessionId: session.id,
    pin: session.pin,
    hostUserId: hostUser.id,
  });

  broadcastLocalSessionChange(session.id);
  return { session, questions: deck };
}

export async function joinLiveSession(params: {
  pin: string;
  nickname: string;
  existingSeat?: StoredPlayerSeat | null;
  authUserId?: string | null;
}): Promise<{
  session: LiveSession;
  player: LivePlayer;
  seat: StoredPlayerSeat;
}> {
  const cleanPin = params.pin.replace(/\D/g, '').slice(0, 6);
  const cleanNick = params.nickname.trim().replace(/\s+/g, ' ').slice(0, 24);

  if (cleanPin.length !== 6) {
    throw new LiveArenaError('pin_invalid');
  }
  if (cleanNick.length < 2) {
    throw new LiveArenaError('nickname_required');
  }

  const localSessionMatch = findLocalSessionByPin(cleanPin);

  if (!localSessionMatch && isSupabaseConfigured && supabase) {
    try {
      const canTryRejoin =
        params.existingSeat && params.existingSeat.pin === cleanPin
          ? params.existingSeat
          : null;
      const { data, error } = await supabase.rpc('join_live_session', {
        p_pin: cleanPin,
        p_nickname: cleanNick,
        p_existing_player_id: canTryRejoin?.playerId ?? null,
        p_player_token: canTryRejoin?.playerToken ?? null,
      });
      if (!error && data) {
        const payload = data as {
          session: Record<string, unknown>;
          player: Record<string, unknown>;
          player_token: string;
        };
        const session = mapDbSession(payload.session);
        const player = mapDbPlayer(payload.player);
        const seat: StoredPlayerSeat = {
          sessionId: session.id,
          pin: session.pin,
          playerId: player.id,
          playerToken: payload.player_token,
          nickname: player.nickname,
        };
        writeStoredPlayerSeat(seat);
        return { session, player, seat };
      }
      if (error && !isLiveArenaSchemaOrNetworkError(error)) {
        throw mapRpcError(error, 'join');
      }
    } catch (err) {
      if (err instanceof LiveArenaError) throw err;
      if (!isLiveArenaSchemaOrNetworkError(err)) {
        throw mapRpcError(err, 'join');
      }
    }
  }

  // Local cross-tab mode
  const store = readLocalStore();
  const session = Object.values(store.sessions).find(
    (s) => s.pin === cleanPin && Date.parse(s.expiresAt) > Date.now()
  );
  if (!session) {
    throw new LiveArenaError('session_not_found');
  }
  if (session.status === 'CLOSED') {
    throw new LiveArenaError('session_closed');
  }

  const players = store.playersBySession[session.id] ?? [];
  const nowIso = new Date().toISOString();

  // Check rejoin by token
  if (params.existingSeat && params.existingSeat.sessionId === session.id) {
    const existingTokenHash = await hashToken(params.existingSeat.playerToken);
    const match = players.find(
      (p) =>
        p.id === params.existingSeat!.playerId &&
        p.tokenHash === existingTokenHash
    );
    if (match) {
      if (match.isKicked) {
        throw new LiveArenaError('already_kicked');
      }
      match.isConnected = true;
      match.lastSeenAt = nowIso;
      store.playersBySession[session.id] = players;
      writeLocalStore(store);
      broadcastLocalSessionChange(session.id);

      const { tokenHash: _ignored, ...publicPlayer } = match;
      return {
        session,
        player: publicPlayer,
        seat: params.existingSeat,
      };
    }
  }

  if (session.status !== 'LOBBY' && !session.settings.allowLateJoin) {
    throw new LiveArenaError('late_join_locked');
  }

  const duplicate = players.find(
    (p) => !p.isKicked && p.nickname.toLowerCase() === cleanNick.toLowerCase()
  );
  if (duplicate) {
    throw new LiveArenaError('duplicate_nickname');
  }

  const rawToken = createId('tok') + createId('sec');
  const tokenHash = await hashToken(rawToken);
  const newPlayer: LivePlayer & { tokenHash: string } = {
    id: createId('lp'),
    sessionId: session.id,
    userId: params.authUserId ?? null,
    nickname: cleanNick,
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    answeredCount: 0,
    totalResponseMs: 0,
    isKicked: false,
    isConnected: true,
    joinedAt: nowIso,
    lastSeenAt: nowIso,
    tokenHash,
  };

  store.playersBySession[session.id] = [...players, newPlayer];
  writeLocalStore(store);
  broadcastLocalSessionChange(session.id);

  const seat: StoredPlayerSeat = {
    sessionId: session.id,
    pin: session.pin,
    playerId: newPlayer.id,
    playerToken: rawToken,
    nickname: cleanNick,
  };
  writeStoredPlayerSeat(seat);

  const { tokenHash: _ignored, ...publicPlayer } = newPlayer;
  return { session, player: publicPlayer, seat };
}

export async function hostAdvanceLiveSession(params: {
  sessionId: string;
  action: 'start' | 'open_answering' | 'reveal_round' | 'next_question' | 'close';
  expectedIndex?: number | null;
  actorUser: Pick<Profile, 'id' | 'email'>;
}): Promise<LiveSession> {
  const { sessionId, action, expectedIndex = null, actorUser } = params;

  if (isSupabaseConfigured && supabase && !isLocalSessionId(sessionId)) {
    const { data, error } = await supabase.rpc('host_advance_live_session', {
      p_session_id: sessionId,
      p_action: action,
      p_expected_index: expectedIndex,
    });
    if (error) throw mapRpcError(error, 'host');
    const updated = mapDbSession(data as Record<string, unknown>);
    if (updated.status === 'CLOSED') {
      writeStoredHostSeat(null);
    }
    return updated;
  }

  // Local cross-tab mode
  const store = readLocalStore();
  const session = store.sessions[sessionId];
  if (!session) throw new LiveArenaError('session_not_found');

  if (session.hostUserId !== actorUser.id && !isOwnerEmail(actorUser.email)) {
    throw new LiveArenaError('unauthorized_host');
  }

  if (
    expectedIndex !== null &&
    session.currentQuestionIndex !== expectedIndex &&
    action !== 'close'
  ) {
    return session;
  }

  const deck = store.questionsBySession[sessionId] ?? [];
  const players = store.playersBySession[sessionId] ?? [];
  const answers = store.answersBySession[sessionId] ?? [];
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let updated = session;

  if (action === 'start' && session.status === 'LOBBY') {
    const firstQ = deck[0];
    if (!firstQ) throw new LiveArenaError('empty_set');
    const deadlineIso = new Date(
      nowMs + session.settings.introSeconds * 1000
    ).toISOString();
    updated = {
      ...session,
      status: 'QUESTION_INTRO',
      currentQuestionIndex: 0,
      phaseStartedAt: nowIso,
      phaseDeadlineAt: deadlineIso,
      currentPrompt: toPublicLiveQuestion(firstQ),
      lastReveal: null,
      updatedAt: nowIso,
    };
  } else if (action === 'open_answering' && session.status === 'QUESTION_INTRO') {
    const deadlineIso = new Date(
      nowMs + session.settings.timerSeconds * 1000
    ).toISOString();
    updated = {
      ...session,
      status: 'ANSWERING',
      phaseStartedAt: nowIso,
      phaseDeadlineAt: deadlineIso,
      updatedAt: nowIso,
    };
  } else if (action === 'reveal_round' && session.status === 'ANSWERING') {
    const q = deck[session.currentQuestionIndex];
    if (!q) throw new LiveArenaError('round_closed');
    const roundAnswers = answers.filter(
      (a) => a.questionIndex === session.currentQuestionIndex
    );
    const answeredIds = new Set(roundAnswers.map((a) => a.playerId));

    // Reset streak for active players who did not submit before timeout/reveal
    for (const p of players) {
      if (!p.isKicked && !answeredIds.has(p.id)) {
        p.streak = 0;
      }
    }

    const activePlayers = players.filter((p) => !p.isKicked);
    const reveal: LiveRoundReveal = {
      questionIndex: session.currentQuestionIndex,
      vocabItemId: q.vocabItemId,
      term: q.term,
      translation: q.translation,
      exampleSentence: q.exampleSentence,
      correctIndex: q.correctIndex,
      correctText: q.correctText,
      optionCounts: computeOptionDistribution(
        q.optionCount,
        answers,
        session.currentQuestionIndex
      ),
      totalAnswers: roundAnswers.length,
      totalPlayers: activePlayers.length,
    };

    updated = {
      ...session,
      status: 'ROUND_RESULT',
      phaseStartedAt: nowIso,
      phaseDeadlineAt: null,
      lastReveal: reveal,
      updatedAt: nowIso,
    };
  } else if (action === 'next_question' && session.status === 'ROUND_RESULT') {
    const nextIdx = session.currentQuestionIndex + 1;
    if (nextIdx >= session.totalQuestions || nextIdx >= deck.length) {
      updated = {
        ...session,
        status: 'PODIUM',
        phaseStartedAt: nowIso,
        phaseDeadlineAt: null,
        updatedAt: nowIso,
      };
    } else {
      const nextQ = deck[nextIdx];
      const deadlineIso = new Date(
        nowMs + session.settings.introSeconds * 1000
      ).toISOString();
      updated = {
        ...session,
        status: 'QUESTION_INTRO',
        currentQuestionIndex: nextIdx,
        phaseStartedAt: nowIso,
        phaseDeadlineAt: deadlineIso,
        currentPrompt: toPublicLiveQuestion(nextQ),
        lastReveal: null,
        updatedAt: nowIso,
      };
    }
  } else if (action === 'close') {
    updated = {
      ...session,
      status: 'CLOSED',
      phaseDeadlineAt: null,
      updatedAt: nowIso,
    };
    writeStoredHostSeat(null);
  }

  store.sessions[sessionId] = updated;
  store.playersBySession[sessionId] = players;
  writeLocalStore(store);
  broadcastLocalSessionChange(sessionId);
  return updated;
}

export async function hostKickLivePlayer(params: {
  sessionId: string;
  playerId: string;
  actorUser: Pick<Profile, 'id' | 'email'>;
}): Promise<void> {
  const { sessionId, playerId, actorUser } = params;

  if (isSupabaseConfigured && supabase && !isLocalSessionId(sessionId)) {
    const { error } = await supabase.rpc('host_kick_live_player', {
      p_session_id: sessionId,
      p_player_id: playerId,
    });
    if (error) throw mapRpcError(error, 'host');
    return;
  }

  const store = readLocalStore();
  const session = store.sessions[sessionId];
  if (!session) throw new LiveArenaError('session_not_found');
  if (session.hostUserId !== actorUser.id && !isOwnerEmail(actorUser.email)) {
    throw new LiveArenaError('unauthorized_host');
  }

  const players = store.playersBySession[sessionId] ?? [];
  const target = players.find((p) => p.id === playerId);
  if (target) {
    target.isKicked = true;
    target.isConnected = false;
    store.playersBySession[sessionId] = players;
    writeLocalStore(store);
    broadcastLocalSessionChange(sessionId);
  }
}

export async function submitLiveAnswer(params: {
  seat: StoredPlayerSeat;
  questionIndex: number;
  optionIndex: number | null;
  text: string | null;
}): Promise<{
  answer: LiveAnswerRecord;
  player: LivePlayer;
}> {
  const { seat, questionIndex, optionIndex, text } = params;

  if (isSupabaseConfigured && supabase && !isLocalSessionId(seat.sessionId)) {
    const { data, error } = await supabase.rpc('submit_live_answer', {
      p_session_id: seat.sessionId,
      p_player_id: seat.playerId,
      p_player_token: seat.playerToken,
      p_question_index: questionIndex,
      p_option_index: optionIndex,
      p_text: text,
    });
    if (error) throw mapRpcError(error, 'answer');
    const payload = data as {
      answer: Record<string, unknown>;
      player: Record<string, unknown>;
    };
    return {
      answer: mapDbAnswer(payload.answer),
      player: mapDbPlayer(payload.player),
    };
  }

  const store = readLocalStore();
  const session = store.sessions[seat.sessionId];
  if (!session) throw new LiveArenaError('session_not_found');

  if (
    session.status !== 'ANSWERING' ||
    session.currentQuestionIndex !== questionIndex
  ) {
    throw new LiveArenaError('round_closed');
  }

  if (
    session.phaseDeadlineAt &&
    Date.now() > Date.parse(session.phaseDeadlineAt) + 1500
  ) {
    throw new LiveArenaError('round_closed');
  }

  const players = store.playersBySession[seat.sessionId] ?? [];
  const tokenHash = await hashToken(seat.playerToken);
  const player = players.find(
    (p) => p.id === seat.playerId && p.tokenHash === tokenHash
  );
  if (!player || player.isKicked) {
    throw new LiveArenaError('already_kicked');
  }

  const answers = store.answersBySession[seat.sessionId] ?? [];
  const existing = answers.find(
    (a) => a.playerId === seat.playerId && a.questionIndex === questionIndex
  );
  if (existing) {
    throw new LiveArenaError('round_closed');
  }

  const deck = store.questionsBySession[seat.sessionId] ?? [];
  const question = deck[questionIndex];
  if (!question) throw new LiveArenaError('round_closed');

  const elapsedMs = Date.now() - Date.parse(session.phaseStartedAt);
  const evaluation = evaluateLiveAnswer({
    question,
    optionIndex,
    text,
    elapsedMs,
    timerSeconds: session.settings.timerSeconds,
    currentStreak: player.streak,
    diacriticsLenient: session.settings.diacriticsLenient,
  });

  const nowIso = new Date().toISOString();
  const newAnswer: LiveAnswerRecord = {
    id: createId('la'),
    sessionId: seat.sessionId,
    playerId: seat.playerId,
    questionIndex,
    vocabItemId: question.vocabItemId,
    submittedOptionIndex: optionIndex,
    submittedText: text ? text.slice(0, 160) : null,
    isCorrect: evaluation.isCorrect,
    pointsAwarded: evaluation.pointsAwarded,
    responseMs: evaluation.clampedElapsedMs,
    createdAt: nowIso,
  };

  player.score += evaluation.pointsAwarded;
  player.streak = evaluation.nextStreak;
  player.bestStreak = Math.max(player.bestStreak, evaluation.nextStreak);
  if (evaluation.isCorrect) player.correctCount += 1;
  player.answeredCount += 1;
  player.totalResponseMs += evaluation.clampedElapsedMs;
  player.lastSeenAt = nowIso;

  store.answersBySession[seat.sessionId] = [...answers, newAnswer];
  store.playersBySession[seat.sessionId] = players;
  writeLocalStore(store);
  broadcastLocalSessionChange(seat.sessionId);

  const { tokenHash: _ignored, ...publicPlayer } = player;
  return { answer: newAnswer, player: publicPlayer };
}

export async function leaveLiveSession(seat: StoredPlayerSeat | null): Promise<void> {
  writeStoredPlayerSeat(null);
  if (!seat) return;

  if (isSupabaseConfigured && supabase && !isLocalSessionId(seat.sessionId)) {
    try {
      await supabase.rpc('leave_live_session', {
        p_session_id: seat.sessionId,
        p_player_id: seat.playerId,
        p_player_token: seat.playerToken,
      });
    } catch {
      // Best-effort presence update
    }
    return;
  }

  const store = readLocalStore();
  const players = store.playersBySession[seat.sessionId] ?? [];
  const tokenHash = await hashToken(seat.playerToken);
  const match = players.find(
    (p) => p.id === seat.playerId && p.tokenHash === tokenHash
  );
  if (match) {
    match.isConnected = false;
    match.lastSeenAt = new Date().toISOString();
    store.playersBySession[seat.sessionId] = players;
    writeLocalStore(store);
    broadcastLocalSessionChange(seat.sessionId);
  }
}

export async function fetchLiveSessionSnapshot(
  sessionId: string
): Promise<LiveSessionSnapshot> {
  if (isSupabaseConfigured && supabase && !isLocalSessionId(sessionId)) {
    try {
      const [
        { data: sessRow, error: sessError },
        { data: playerRows, error: playerError },
        { data: answerRows, error: answerError },
      ] = await Promise.all([
        supabase.from('live_sessions').select('*').eq('id', sessionId).maybeSingle(),
        supabase.from('live_players').select('*').eq('session_id', sessionId),
        supabase.from('live_answers').select('*').eq('session_id', sessionId),
      ]);

      if (!sessError) {
        const session = sessRow
          ? mapDbSession(sessRow as Record<string, unknown>)
          : null;
        const players = sortLiveStandings(
          ((playerError ? [] : playerRows ?? []) as Record<string, unknown>[]).map(mapDbPlayer),
          { includeKicked: true }
        );
        const answers = ((answerError ? [] : answerRows ?? []) as Record<string, unknown>[]).map(
          mapDbAnswer
        );
        return { session, players, answers };
      }
    } catch {
      // Fall through cleanly if Supabase tables are not provisioned
    }
  }

  const store = readLocalStore();
  const session = store.sessions[sessionId] ?? null;
  const rawPlayers = store.playersBySession[sessionId] ?? [];
  const players = sortLiveStandings(
    rawPlayers.map(({ tokenHash: _t, ...rest }) => rest),
    { includeKicked: true }
  );
  const answers = store.answersBySession[sessionId] ?? [];
  return { session, players, answers };
}

export async function fetchHostQuestionsForSession(
  sessionId: string
): Promise<LiveQuestionPrivate[]> {
  if (isSupabaseConfigured && supabase && !isLocalSessionId(sessionId)) {
    try {
      const { data, error } = await supabase
        .from('live_session_questions')
        .select('questions_json')
        .eq('session_id', sessionId)
        .maybeSingle();
      if (!error) {
        const raw = (data as { questions_json?: LiveQuestionPrivate[] } | null)
          ?.questions_json;
        return Array.isArray(raw) ? raw : [];
      }
    } catch {
      // Fall through cleanly if Supabase tables are not provisioned
    }
  }

  const store = readLocalStore();
  return store.questionsBySession[sessionId] ?? [];
}

export function subscribeToLiveSession(
  sessionId: string,
  participantKey: string,
  onSnapshot: (snapshot: LiveSessionSnapshot) => void
): () => void {
  let disposed = false;

  const pushLatest = async () => {
    const snap = await fetchLiveSessionSnapshot(sessionId);
    if (!disposed) {
      onSnapshot(snap);
    }
  };

  void pushLatest();

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      void pushLatest();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  if (isSupabaseConfigured && supabase && !isLocalSessionId(sessionId)) {
    const sb = supabase;
    const channel = sb
      .channel(`live-arena:${sessionId}`, {
        config: { presence: { key: participantKey } },
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_sessions',
          filter: `id=eq.${sessionId}`,
        },
        () => {
          void pushLatest();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_players',
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          void pushLatest();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_answers',
          filter: `session_id=eq.${sessionId}`,
        },
        () => {
          void pushLatest();
        }
      )
      .on('presence', { event: 'sync' }, () => {
        // Resync snapshot on presence topology updates
        void pushLatest();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({ participantKey, joinedAt: Date.now() });
          void pushLatest();
        }
      });

    return () => {
      disposed = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      void sb.removeChannel(channel);
    };
  }

  // Local multi-tab realtime listener
  ensureBroadcastChannel();
  const listener: LocalSubscriber = (changedId) => {
    if (changedId === '*' || changedId === sessionId) {
      void pushLatest();
    }
  };
  localSubscribers.add(listener);

  return () => {
    disposed = true;
    localSubscribers.delete(listener);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}
