import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Copy,
  Check,
  Flame,
  LogOut,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  LiveAnswerRecord,
  LivePlayer,
  LiveQuestionPrivate,
  LiveSession,
  Profile,
} from '../types';
import type { Translations } from '../i18n/translations';
import {
  fetchHostQuestionsForSession,
  hostAdvanceLiveSession,
  hostKickLivePlayer,
  subscribeToLiveSession,
} from '../lib/liveArenaService';
import {
  buildWordsToReview,
  LIVE_OPTION_THEMES,
  shouldAutoPlayPromptAudio,
  sortLiveStandings,
} from '../utils/liveArenaEngine';
import { isSafeImageUrl } from '../utils/learningEngine';
import { playTone, speakWord, stopSpeech } from '../utils/sound';
import { QrCodeSvg } from './QrCodeSvg';

interface LiveHostViewProps {
  initialSession: LiveSession;
  initialQuestions?: LiveQuestionPrivate[];
  currentUser: Profile;
  soundEnabled: boolean;
  t: Translations;
  onExitHost: () => void;
  onPlayAgain: (session: LiveSession) => void;
}

export const LiveHostView: React.FC<LiveHostViewProps> = ({
  initialSession,
  initialQuestions = [],
  currentUser,
  soundEnabled,
  t,
  onExitHost,
  onPlayAgain,
}) => {
  const prefersReduced = useReducedMotion();
  const [session, setSession] = useState<LiveSession>(initialSession);
  const [players, setPlayers] = useState<LivePlayer[]>([]);
  const [answers, setAnswers] = useState<LiveAnswerRecord[]>([]);
  const [hostQuestions, setHostQuestions] = useState<LiveQuestionPrivate[]>(initialQuestions);
  const [muted, setMuted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const lastAudioKeyRef = useRef<string>('');
  const autoAdvanceLockRef = useRef<string>('');
  const earlyRevealTimerRef = useRef<{ key: string; id: number } | null>(null);
  const busyActionRef = useRef<boolean>(false);
  const prevStatusRef = useRef<string>(initialSession.status);

  // Subscribe to realtime session updates
  useEffect(() => {
    const unsubscribe = subscribeToLiveSession(
      initialSession.id,
      `host-${currentUser.id}`,
      (snap) => {
        if (snap.session) {
          setSession(snap.session);
        }
        setPlayers(snap.players);
        setAnswers(snap.answers);
      }
    );
    return () => {
      unsubscribe();
      stopSpeech();
    };
  }, [initialSession.id, currentUser.id]);

  // Fetch host private questions deck if rejoining
  useEffect(() => {
    if (hostQuestions.length > 0) return;
    let cancelled = false;
    void fetchHostQuestionsForSession(initialSession.id).then((qs) => {
      if (!cancelled && qs.length > 0) {
        setHostQuestions(qs);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialSession.id, hostQuestions.length]);

  const activePlayers = useMemo(
    () => sortLiveStandings(players),
    [players]
  );

  const currentAnswers = useMemo(
    () => answers.filter((a) => a.questionIndex === session.currentQuestionIndex),
    [answers, session.currentQuestionIndex]
  );

  // Sound cues on phase change
  useEffect(() => {
    if (prevStatusRef.current !== session.status) {
      if (session.status === 'PODIUM') {
        playTone('complete', soundEnabled && !muted);
      } else if (session.status === 'ROUND_RESULT') {
        playTone('correct', soundEnabled && !muted);
      }
      prevStatusRef.current = session.status;
    }
  }, [session.status, soundEnabled, muted]);

  // Auto-play foreign-word pronunciation at start of QUESTION_INTRO (or audio_choice) & on ROUND_RESULT
  useEffect(() => {
    if (muted) return;
    const prompt = session.currentPrompt;
    if (!prompt) return;

    if (
      session.status === 'QUESTION_INTRO' &&
      shouldAutoPlayPromptAudio(prompt, session.settings.autoPlayAudio)
    ) {
      const key = `intro-${session.id}-${session.currentQuestionIndex}`;
      if (lastAudioKeyRef.current !== key) {
        lastAudioKeyRef.current = key;
        speakWord(prompt.ttsText, prompt.ttsLang, { isAutoPlay: true });
      }
    } else if (session.status === 'ROUND_RESULT' && session.settings.autoPlayAudio) {
      const reveal = session.lastReveal;
      if (reveal && prompt.type !== 'choice_translation') {
        const key = `reveal-${session.id}-${session.currentQuestionIndex}`;
        if (lastAudioKeyRef.current !== key) {
          lastAudioKeyRef.current = key;
          speakWord(reveal.term, prompt.ttsLang, { isAutoPlay: true });
        }
      }
    }
  }, [
    session.id,
    session.status,
    session.currentQuestionIndex,
    session.currentPrompt,
    session.lastReveal,
    session.settings.autoPlayAudio,
    muted,
  ]);

  const runHostAction = async (
    action: 'start' | 'open_answering' | 'reveal_round' | 'next_question' | 'close',
    expectedIndex?: number | null
  ): Promise<boolean> => {
    if (busyActionRef.current) return false;
    busyActionRef.current = true;
    setBusyAction(true);
    setActionError(null);
    try {
      const updated = await hostAdvanceLiveSession({
        sessionId: session.id,
        action,
        expectedIndex: expectedIndex ?? session.currentQuestionIndex,
        actorUser: currentUser,
      });
      setSession(updated);
      if (updated.status === 'CLOSED') {
        onExitHost();
      }
      return true;
    } catch (err) {
      const code = err instanceof Error && 'code' in err ? (err as { code: string }).code : 'unknown';
      setActionError(
        code === 'session_not_found'
          ? t.liveArena.errors.sessionNotFound
          : code === 'round_closed'
          ? t.liveArena.errors.roundClosed
          : t.liveArena.errors.unauthorizedHost
      );
      return false;
    } finally {
      busyActionRef.current = false;
      setBusyAction(false);
    }
  };

  const runHostActionRef = useRef(runHostAction);
  runHostActionRef.current = runHostAction;

  // Phase countdown tick + automatic deterministic phase progression
  useEffect(() => {
    if (
      (session.status !== 'QUESTION_INTRO' && session.status !== 'ANSWERING') ||
      !session.phaseDeadlineAt
    ) {
      setRemainingMs(0);
      return;
    }

    const deadlineMs = Date.parse(session.phaseDeadlineAt);
    const updateTick = () => {
      const diff = Math.max(0, deadlineMs - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && !busyActionRef.current) {
        const lockKey = `${session.id}:${session.status}:${session.currentQuestionIndex}`;
        if (autoAdvanceLockRef.current !== lockKey) {
          autoAdvanceLockRef.current = lockKey;
          if (session.status === 'QUESTION_INTRO') {
            void runHostActionRef.current('open_answering', session.currentQuestionIndex);
          } else if (session.status === 'ANSWERING') {
            void runHostActionRef.current('reveal_round', session.currentQuestionIndex);
          }
        }
      }
    };

    updateTick();
    const id = window.setInterval(updateTick, 100);
    return () => window.clearInterval(id);
  }, [session.id, session.status, session.currentQuestionIndex, session.phaseDeadlineAt]);

  // Clear pending early-reveal timer only when leaving the active question/phase or unmounting
  useEffect(() => {
    return () => {
      if (earlyRevealTimerRef.current) {
        window.clearTimeout(earlyRevealTimerRef.current.id);
        earlyRevealTimerRef.current = null;
      }
    };
  }, [session.id, session.status, session.currentQuestionIndex]);

  // Early auto-reveal once all active players have submitted answers
  useEffect(() => {
    if (session.status !== 'ANSWERING') return;
    if (activePlayers.length === 0) return;
    const activeIds = new Set(activePlayers.map((p) => p.id));
    const submittedActiveCount = currentAnswers.filter((a) =>
      activeIds.has(a.playerId)
    ).length;

    if (submittedActiveCount >= activePlayers.length) {
      const lockKey = `${session.id}:early-reveal:${session.currentQuestionIndex}`;
      if (
        autoAdvanceLockRef.current !== lockKey &&
        earlyRevealTimerRef.current?.key !== lockKey
      ) {
        const targetIndex = session.currentQuestionIndex;
        const timerId = window.setTimeout(() => {
          earlyRevealTimerRef.current = null;
          if (autoAdvanceLockRef.current === lockKey) return;
          autoAdvanceLockRef.current = lockKey;
          void runHostActionRef.current('reveal_round', targetIndex).then((didRun) => {
            if (!didRun) {
              // Allow deadline/next tick to retry if host was mid-action
              autoAdvanceLockRef.current = '';
            }
          });
        }, 380);
        earlyRevealTimerRef.current = { key: lockKey, id: timerId };
      }
    }
  }, [session.id, session.status, session.currentQuestionIndex, activePlayers, currentAnswers]);

  // Host keyboard controls: Space / ArrowRight / Enter to advance, M to mute
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (ev.key === 'm' || ev.key === 'M') {
        ev.preventDefault();
        setMuted((prev) => {
          if (!prev) stopSpeech();
          return !prev;
        });
        return;
      }

      if (ev.key === ' ' || ev.key === 'ArrowRight') {
        if (tag === 'button') return;
        ev.preventDefault();
        if (session.status === 'LOBBY') {
          void runHostAction('start');
        } else if (session.status === 'QUESTION_INTRO') {
          void runHostAction('open_answering');
        } else if (session.status === 'ANSWERING') {
          void runHostAction('reveal_round');
        } else if (session.status === 'ROUND_RESULT') {
          void runHostAction('next_question');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status, session.currentQuestionIndex, busyAction]);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') return `?live=${session.pin}`;
    return `${window.location.origin}/?live=${session.pin}`;
  }, [session.pin]);

  const handleCopyJoinLink = async () => {
    try {
      await navigator.clipboard?.writeText(joinUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const handleKick = async (playerId: string) => {
    try {
      await hostKickLivePlayer({
        sessionId: session.id,
        playerId,
        actorUser: currentUser,
      });
    } catch {
      // Ignore error
    }
  };

  const totalDurationMs =
    session.status === 'QUESTION_INTRO'
      ? Math.max(1000, session.settings.introSeconds * 1000)
      : Math.max(1000, session.settings.timerSeconds * 1000);
  const timerRatio = Math.min(1, Math.max(0, remainingMs / totalDurationMs));
  const timerSecondsDisplay = Math.ceil(remainingMs / 1000);

  const formattedPin = `${session.pin.slice(0, 3)} ${session.pin.slice(3)}`;

  const classReviewWords = useMemo(
    () => buildWordsToReview(hostQuestions, answers),
    [hostQuestions, answers]
  );

  // Top Header shared across all host phases
  const hostTopBar = (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#ffffff] px-4 py-3 shadow-xs">
      <div className="flex min-w-0 items-center gap-3">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#0e3b2c]">
          <span className="presence-live-dot h-2 w-2 rounded-full" aria-hidden="true" />
          <span className="tabular-nums tracking-wider">{formattedPin}</span>
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-[#111815] sm:text-base">
            {session.title}
          </h2>
          <p className="text-xs text-[#5f6b65] tabular-nums">
            {session.status === 'LOBBY'
              ? t.liveArena.playersConnected(activePlayers.length)
              : t.liveArena.questionProgress(
                  Math.min(session.currentQuestionIndex + 1, session.totalQuestions),
                  session.totalQuestions
                )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setMuted((prev) => {
              if (!prev) stopSpeech();
              return !prev;
            });
          }}
          aria-label={muted ? t.liveArena.unmuteAudio : t.liveArena.muteAudio}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-3 py-1.5 text-xs font-semibold text-[#111815] transition-colors hover:border-[#0e3b2c]"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-[#5f6b65]" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#15803d]" aria-hidden="true" />
          )}
          <span className="hidden sm:inline whitespace-nowrap">
            {muted ? t.liveArena.muteAudio : t.liveArena.unmuteAudio}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void runHostAction('close')}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e2e6e3] bg-[#ffffff] px-3.5 py-1.5 text-xs font-semibold text-[#5f6b65] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.liveArena.closeRoomBtn}</span>
        </button>
      </div>
    </div>
  );

  // ---------- Phase: LOBBY ----------
  if (session.status === 'LOBBY') {
    return (
      <section data-testid="live-host-lobby" className="mx-auto max-w-6xl">
        {hostTopBar}
        {actionError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">
            {actionError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* PIN + QR Projector Hero Card */}
          <div className="editorial-hero-gradient rounded-[2rem] p-6 text-[#f5f7f5] shadow-sm sm:p-8 lg:col-span-5">
            <p className="font-mono-meta text-xs font-bold uppercase tracking-[0.16em] text-[#b8e946]">
              {t.liveArena.roomPinHeading}
            </p>
            <div
              data-testid="live-host-pin"
              className="mt-2 font-sans text-5xl font-extrabold tracking-tight text-white tabular-nums sm:text-6xl"
            >
              {formattedPin}
            </div>
            <p className="mt-2 text-sm text-[#f5f7f5]/80">{t.liveArena.scanToJoin}</p>

            <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <QrCodeSvg
                value={joinUrl}
                label={`QR ${session.pin}`}
                sizeClassName="h-44 w-44 sm:h-48 sm:w-48"
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-[#f5f7f5]/90 break-all">
                  {joinUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopyJoinLink}
                  className="btn-pill-lime inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-bold"
                >
                  {copiedLink ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? t.liveArena.linkCopied : t.liveArena.copyLinkBtn}</span>
                </button>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-white/15 pt-4 text-xs text-[#f5f7f5]/85">
              <span className="rounded-full bg-white/10 px-3 py-1 tabular-nums">
                {session.totalQuestions} {t.liveArena.questionCountLabel}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 tabular-nums">
                {session.settings.timerSeconds}s
              </span>
              {session.settings.allowLateJoin && (
                <span className="rounded-full bg-white/10 px-3 py-1">
                  {t.liveArena.lateJoinLabel}
                </span>
              )}
            </div>
          </div>

          {/* Connected Players Roster & Start CTA */}
          <div className="editorial-card flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ede9fe] text-[#4c1d95]">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3
                      data-testid="live-host-player-count"
                      className="text-lg font-bold text-[#111815] tabular-nums"
                    >
                      {t.liveArena.playersConnected(activePlayers.length)}
                    </h3>
                    <p className="text-xs text-[#5f6b65]">{t.liveArena.shortcutsHint}</p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="live-host-start-btn"
                  disabled={busyAction}
                  onClick={() => void runHostAction('start')}
                  className="btn-pill-forest inline-flex min-h-[46px] items-center gap-2 px-6 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{t.liveArena.startGameBtn}</span>
                </button>
              </div>

              {activePlayers.length === 0 ? (
                <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2e6e3] bg-[#f5f6f4] px-6 py-12 text-center">
                  <Users className="h-8 w-8 text-[#7c3aed]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-[#5f6b65]">
                    {t.liveArena.waitingForPlayers}
                  </p>
                </div>
              ) : (
                <ul
                  data-testid="live-host-roster"
                  className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {activePlayers.map((player) => (
                    <li
                      key={player.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            player.isConnected ? 'bg-[#15803d]' : 'bg-[#9ca3af]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-[#111815]">
                          {player.nickname}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleKick(player.id)}
                        aria-label={`${t.liveArena.kickPlayer} ${player.nickname}`}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#5f6b65] transition-colors hover:bg-red-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.liveArena.kickPlayer}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // ---------- Phase: QUESTION_INTRO ----------
  if (session.status === 'QUESTION_INTRO' && session.currentPrompt) {
    const prompt = session.currentPrompt;
    return (
      <section data-testid="live-host-intro" className="mx-auto max-w-4xl">
        {hostTopBar}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="editorial-card-lg border border-[#e2e6e3] p-8 text-center shadow-sm sm:p-12"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ede9fe] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#4c1d95]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.liveArena.getReady}</span>
          </span>

          <h3 className="mt-6 text-3xl font-extrabold tracking-tight text-[#111815] sm:text-5xl">
            {prompt.type === 'audio_choice'
              ? t.liveArena.modeAudioChoice
              : prompt.type === 'image_choice'
                ? t.liveArena.modeImageChoice
                : prompt.promptText}
          </h3>

          <div className="mx-auto mt-8 max-w-md">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
              <motion.div
                className="h-full origin-left bg-[#7c3aed]"
                animate={{ scaleX: timerRatio }}
                transition={{ duration: 0.1, ease: 'linear' }}
              />
            </div>
            <p className="mt-3 text-sm font-medium text-[#5f6b65] tabular-nums">
              {t.liveArena.unlockingSoon} ({timerSecondsDisplay}s)
            </p>
          </div>
        </motion.div>
      </section>
    );
  }

  // ---------- Phase: ANSWERING ----------
  if (session.status === 'ANSWERING' && session.currentPrompt) {
    const prompt = session.currentPrompt;
    const safeImg = isSafeImageUrl(prompt.imageUrl) ? prompt.imageUrl! : null;
    const activeIds = new Set(activePlayers.map((p) => p.id));
    const answeredActiveCount = currentAnswers.filter((a) =>
      activeIds.has(a.playerId)
    ).length;

    return (
      <section data-testid="live-host-answering" className="mx-auto max-w-5xl">
        {hostTopBar}

        <div className="editorial-card p-6 sm:p-8">
          {/* Timer + Live Response Counter Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0e3b2c] text-xl font-extrabold text-[#bef264] tabular-nums shadow-xs">
                {timerSecondsDisplay}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5f6b65]">
                  {t.liveArena.questionProgress(
                    session.currentQuestionIndex + 1,
                    session.totalQuestions
                  )}
                </p>
                <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#111815] tabular-nums">
                  <Timer className="h-4 w-4 text-[#15803d]" aria-hidden="true" />
                  <span>
                    {t.liveArena.answersSubmitted(
                      answeredActiveCount,
                      activePlayers.length
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {prompt.type !== 'choice_reverse' && prompt.type !== 'image_choice' && (
                <button
                  type="button"
                  onClick={() => speakWord(prompt.ttsText, prompt.ttsLang)}
                  className="btn-pill-violet inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-bold"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.liveArena.playPronunciation}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="live-host-end-round-btn"
                onClick={() => void runHostAction('reveal_round')}
                className="btn-pill-outline inline-flex min-h-[42px] items-center gap-1.5 px-4 py-2 text-xs font-bold"
              >
                <span>{t.liveArena.endRoundEarly}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
            <motion.div
              className={`h-full origin-left ${
                timerSecondsDisplay <= 4 ? 'bg-red-500' : 'bg-[#15803d]'
              }`}
              animate={{ scaleX: timerRatio }}
              transition={{ duration: 0.1, ease: 'linear' }}
            />
          </div>

          {/* Prompt Stage */}
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl bg-[#f5f6f4] px-6 py-8 text-center">
            {safeImg && (
              <img
                src={safeImg}
                alt={t.liveArena.modeImageChoice}
                className="mb-4 max-h-56 w-auto rounded-2xl border border-[#e2e6e3] bg-white object-contain shadow-xs"
              />
            )}

            {prompt.type === 'audio_choice' ? (
              <button
                type="button"
                onClick={() => speakWord(prompt.ttsText, prompt.ttsLang)}
                className="btn-pill-forest inline-flex min-h-[60px] items-center gap-3 px-7 py-3 text-base font-bold"
              >
                <Volume2 className="h-6 w-6 text-[#bef264]" aria-hidden="true" />
                <span>{t.liveArena.playPronunciation}</span>
              </button>
            ) : prompt.type === 'image_choice' ? (
              <p className="text-lg font-bold text-[#111815] sm:text-xl">
                {t.practice.whatsInPicture}
              </p>
            ) : (
              <h3 className="text-3xl font-extrabold tracking-tight text-[#111815] sm:text-5xl">
                {prompt.promptText}
              </h3>
            )}

            {prompt.type === 'quick_type' && (
              <p className="mt-3 rounded-full bg-[#ede9fe] px-4 py-1 text-xs font-bold text-[#4c1d95]">
                {t.liveArena.modeQuickType}
              </p>
            )}
          </div>

          {/* 4-Tile Option Display (for Choice Modes) */}
          {prompt.options.length > 0 && (
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {prompt.options.map((optText, idx) => {
                const theme = LIVE_OPTION_THEMES[idx % LIVE_OPTION_THEMES.length];
                return (
                  <div
                    key={idx}
                    className={`flex min-h-[76px] items-center gap-4 rounded-2xl border px-5 py-4 ${theme.chipClass}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg font-bold">
                      {theme.shape}
                    </span>
                    <span className="text-lg font-bold leading-snug break-words">
                      {optText}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ---------- Phase: ROUND_RESULT ----------
  if (session.status === 'ROUND_RESULT' && session.lastReveal) {
    const reveal = session.lastReveal;
    const prompt = session.currentPrompt;
    const topFive = activePlayers.slice(0, 5);
    const roundPointsByPlayer = new Map<string, number>();
    for (const ans of currentAnswers) {
      roundPointsByPlayer.set(ans.playerId, ans.pointsAwarded);
    }
    const maxCount = Math.max(1, ...reveal.optionCounts);
    const isLastQuestion =
      session.currentQuestionIndex + 1 >= session.totalQuestions;

    return (
      <section data-testid="live-host-round-result" className="mx-auto max-w-5xl">
        {hostTopBar}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Answer Reveal + Option Distribution Bars */}
          <div className="editorial-card p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#bbf7d0] bg-[#dcfce7] p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#15803d]">
                  {t.liveArena.correctAnswerLabel}
                </p>
                <h3 className="mt-1 text-2xl font-extrabold text-[#0e3b2c] sm:text-3xl">
                  {reveal.term} <span className="font-normal text-[#15803d]">—</span>{' '}
                  {reveal.translation}
                </h3>
                {reveal.exampleSentence && (
                  <p className="mt-2 text-sm italic text-[#0e3b2c]/85">
                    {reveal.exampleSentence}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  speakWord(reveal.term, prompt?.ttsLang ?? session.targetLang)
                }
                aria-label={t.liveArena.playPronunciation}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0e3b2c] text-[#bef264] transition-transform hover:scale-105"
              >
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {prompt && prompt.options.length > 0 && (
              <div className="mt-6 space-y-3">
                {prompt.options.map((optText, idx) => {
                  const theme = LIVE_OPTION_THEMES[idx % LIVE_OPTION_THEMES.length];
                  const isCorrect = idx === reveal.correctIndex;
                  const count = reveal.optionCounts[idx] ?? 0;
                  const barScale = count / maxCount;

                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3.5 transition-opacity ${
                        isCorrect
                          ? 'border-[#15803d] bg-[#f0fdf4]'
                          : 'border-[#e2e6e3] bg-[#f5f6f4] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${theme.chipClass}`}
                          >
                            {theme.shape}
                          </span>
                          <span className="truncate text-sm font-bold text-[#111815]">
                            {optText}
                          </span>
                          {isCorrect && (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-[#15803d]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="text-sm font-extrabold text-[#111815] tabular-nums">
                          {count}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
                        <motion.div
                          initial={prefersReduced ? false : { scaleX: 0 }}
                          animate={{ scaleX: barScale }}
                          transition={{ duration: 0.35 }}
                          className={`h-full origin-left ${theme.barClass}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top 5 Standings + Advance CTA */}
          <div className="editorial-card flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 text-[#7c3aed]" aria-hidden="true" />
                <h3 className="text-lg font-bold text-[#111815]">
                  {t.liveArena.topStandingsTitle}
                </h3>
              </div>

              <ol className="mt-4 space-y-2.5">
                {topFive.map((p, idx) => {
                  const delta = roundPointsByPlayer.get(p.id) ?? 0;
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0e3b2c] text-xs font-extrabold text-[#bef264] tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="truncate text-sm font-bold text-[#111815]">
                          {p.nickname}
                        </span>
                        {p.streak >= 2 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#ede9fe] px-2 py-0.5 text-[11px] font-bold text-[#4c1d95] tabular-nums">
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            {p.streak}
                          </span>
                        )}
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-extrabold text-[#111815]">
                          {p.score} {t.common.pts}
                        </div>
                        {delta > 0 && (
                          <div className="text-[11px] font-bold text-[#15803d]">
                            +{delta}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <button
              type="button"
              data-testid="live-host-next-btn"
              disabled={busyAction}
              onClick={() => void runHostAction('next_question')}
              className="btn-pill-forest mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3 text-sm font-bold disabled:opacity-60"
            >
              <span>
                {isLastQuestion
                  ? t.liveArena.showPodiumBtn
                  : t.liveArena.nextQuestionBtn}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  // ---------- Phase: PODIUM ----------
  const first = activePlayers[0];
  const second = activePlayers[1];
  const third = activePlayers[2];
  const podiumOrder = [
    second ? { player: second, place: 2, heightClass: 'h-28', bgClass: 'bg-[#ede9fe] text-[#4c1d95] border-[#c4b5fd]' } : null,
    first ? { player: first, place: 1, heightClass: 'h-36', bgClass: 'bg-[#0e3b2c] text-[#bef264] border-[#15803d]' } : null,
    third ? { player: third, place: 3, heightClass: 'h-24', bgClass: 'bg-[#dcfce7] text-[#0e3b2c] border-[#86efac]' } : null,
  ].filter(Boolean) as Array<{
    player: LivePlayer;
    place: number;
    heightClass: string;
    bgClass: string;
  }>;

  return (
    <section data-testid="live-host-podium" className="mx-auto max-w-5xl">
      {hostTopBar}

      {/* 3D Animated Podium Stage */}
      <div className="editorial-hero-gradient rounded-[2rem] p-6 text-center text-white shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#bef264]">
          <Award className="h-4 w-4" aria-hidden="true" />
          <span>{t.liveArena.podiumTitle}</span>
        </div>
        <h3 className="mt-3 text-2xl font-extrabold sm:text-3xl">{session.title}</h3>
        <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">
          {t.liveArena.podiumSubtitle}
        </p>

        {podiumOrder.length > 0 && (
          <div className="mx-auto mt-8 flex max-w-2xl items-end justify-center gap-3 sm:gap-5">
            {podiumOrder.map((slot, idx) => (
              <motion.div
                key={slot.player.id}
                initial={prefersReduced ? false : { opacity: 0, y: 24, rotateX: 12 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ delay: prefersReduced ? 0 : idx * 0.12, duration: 0.35 }}
                className="flex flex-1 flex-col items-center"
              >
                <div className="mb-2 max-w-full truncate px-1 text-sm font-extrabold text-white sm:text-base">
                  {slot.player.nickname}
                </div>
                <div className="mb-3 rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold text-[#bef264] tabular-nums">
                  {slot.player.score} {t.common.pts}
                </div>
                <div
                  className={`flex w-full items-center justify-center rounded-t-2xl border-t-4 text-3xl font-extrabold tabular-nums shadow-md ${slot.heightClass} ${slot.bgClass}`}
                >
                  #{slot.place}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onPlayAgain(session)}
            className="btn-pill-lime inline-flex min-h-[46px] items-center gap-2 px-6 py-2.5 text-sm font-bold"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{t.liveArena.playAgainBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => void runHostAction('close')}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/20"
          >
            <span>{t.liveArena.backToHubBtn}</span>
          </button>
        </div>
      </div>

      {/* Full Standings & Class Words to Review */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="editorial-card p-6 lg:col-span-7">
          <h4 className="text-base font-bold text-[#111815]">
            {t.liveArena.fullStandingsTitle}
          </h4>
          <ol className="mt-4 space-y-2">
            {activePlayers.map((p, idx) => {
              const acc =
                session.totalQuestions > 0
                  ? Math.round((p.correctCount / session.totalQuestions) * 100)
                  : 0;
              const avgSec =
                p.answeredCount > 0
                  ? (p.totalResponseMs / p.answeredCount / 1000).toFixed(1)
                  : '—';
              return (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0e3b2c] text-xs font-extrabold text-white tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#111815]">
                        {p.nickname}
                      </div>
                      <div className="text-xs text-[#5f6b65] tabular-nums">
                        {acc}% • {avgSec}s • {t.liveArena.streakFeedback(p.bestStreak)}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-[#0e3b2c] tabular-nums">
                    {p.score} {t.common.pts}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="editorial-card p-6 lg:col-span-5">
          <h4 className="text-base font-bold text-[#111815]">
            {t.liveArena.reviewWordsTitle}
          </h4>
          {classReviewWords.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-[#dcfce7] p-4 text-sm font-medium text-[#0e3b2c]">
              {t.liveArena.reviewWordsEmpty}
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {classReviewWords.map((w) => (
                <li
                  key={w.vocabItemId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#111815]">
                      {w.term}
                    </div>
                    <div className="truncate text-xs text-[#5f6b65]">
                      {w.translation}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakWord(w.term, session.targetLang)}
                    aria-label={t.liveArena.playPronunciation}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffffff] text-[#0e3b2c] border border-[#e2e6e3] hover:border-[#0e3b2c]"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
