import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  LogOut,
  QrCode,
  Send,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  LiveAnswerRecord,
  LivePlayer,
  LiveRoundReveal,
  LiveSession,
  VocabItem,
} from '../types';
import type { Translations } from '../i18n/translations';
import {
  LiveArenaError,
  leaveLiveSession,
  submitLiveAnswer,
  subscribeToLiveSession,
  type StoredPlayerSeat,
} from '../lib/liveArenaService';
import {
  buildWordsToReview,
  LIVE_OPTION_THEMES,
  sortLiveStandings,
} from '../utils/liveArenaEngine';
import { isSafeImageUrl } from '../utils/learningEngine';
import { playTone, speakWord, stopSpeech } from '../utils/sound';
import { LobbyMiniGames } from './LobbyMiniGames';
import { QrCodeSvg } from './QrCodeSvg';

interface LivePlayerViewProps {
  initialSession: LiveSession;
  initialPlayer: LivePlayer;
  seat: StoredPlayerSeat;
  knownVocabItems?: VocabItem[];
  soundEnabled: boolean;
  isSignedIn: boolean;
  t: Translations;
  onSyncMistakeWords?: (missedVocabIds: string[]) => void;
  onExitPlayer: () => void;
}

export const LivePlayerView: React.FC<LivePlayerViewProps> = ({
  initialSession,
  initialPlayer,
  seat,
  knownVocabItems = [],
  soundEnabled,
  isSignedIn,
  t,
  onSyncMistakeWords,
  onExitPlayer,
}) => {
  const prefersReduced = useReducedMotion();
  const [session, setSession] = useState<LiveSession>(initialSession);
  const [players, setPlayers] = useState<LivePlayer[]>([initialPlayer]);
  const [answers, setAnswers] = useState<LiveAnswerRecord[]>([]);
  const [revealsByIdx, setRevealsByIdx] = useState<Record<number, LiveRoundReveal>>({});

  const [submittedQuestionIdx, setSubmittedQuestionIdx] = useState<number | null>(null);
  const [localAnswerResult, setLocalAnswerResult] = useState<LiveAnswerRecord | null>(null);
  const [typedText, setTypedText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [showLobbyQr, setShowLobbyQr] = useState(false);

  const syncedMistakesRef = useRef(false);
  const lastFeedbackQuestionRef = useRef<number>(-1);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToLiveSession(
      seat.sessionId,
      `player-${seat.playerId}`,
      (snap) => {
        if (snap.session) {
          setSession(snap.session);
          if (snap.session.lastReveal) {
            const rev = snap.session.lastReveal;
            setRevealsByIdx((prev) =>
              prev[rev.questionIndex] ? prev : { ...prev, [rev.questionIndex]: rev }
            );
          }
        }
        setPlayers(snap.players);
        setAnswers(snap.answers);
      }
    );
    return () => {
      unsubscribe();
      stopSpeech();
    };
  }, [seat.sessionId, seat.playerId]);

  const me = useMemo(
    () => players.find((p) => p.id === seat.playerId) ?? initialPlayer,
    [players, seat.playerId, initialPlayer]
  );

  const standings = useMemo(() => sortLiveStandings(players), [players]);
  const myRank = useMemo(() => {
    const idx = standings.findIndex((p) => p.id === seat.playerId);
    return idx >= 0 ? idx + 1 : 1;
  }, [standings, seat.playerId]);

  const myCurrentAnswer = useMemo(() => {
    const fromStore = answers.find(
      (a) =>
        a.playerId === seat.playerId &&
        a.questionIndex === session.currentQuestionIndex
    );
    if (fromStore) return fromStore;
    if (
      localAnswerResult &&
      localAnswerResult.questionIndex === session.currentQuestionIndex
    ) {
      return localAnswerResult;
    }
    return null;
  }, [answers, localAnswerResult, seat.playerId, session.currentQuestionIndex]);

  // Reset per-question input when moving into a new question
  useEffect(() => {
    if (session.status === 'QUESTION_INTRO') {
      setSubmittedQuestionIdx(null);
      setLocalAnswerResult(null);
      setTypedText('');
      setSubmitError(null);
    }
    if (
      session.status === 'ANSWERING' &&
      session.currentPrompt?.type === 'quick_type'
    ) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [session.status, session.currentQuestionIndex, session.currentPrompt?.type]);

  // Timer countdown display synced to server deadline
  useEffect(() => {
    if (
      (session.status !== 'QUESTION_INTRO' && session.status !== 'ANSWERING') ||
      !session.phaseDeadlineAt
    ) {
      setRemainingMs(0);
      return;
    }
    const deadlineMs = Date.parse(session.phaseDeadlineAt);
    const tick = () => setRemainingMs(Math.max(0, deadlineMs - Date.now()));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [session.status, session.phaseDeadlineAt]);

  // Audio cue on ROUND_RESULT & PODIUM
  useEffect(() => {
    if (session.status === 'ROUND_RESULT') {
      if (lastFeedbackQuestionRef.current !== session.currentQuestionIndex) {
        lastFeedbackQuestionRef.current = session.currentQuestionIndex;
        playTone(myCurrentAnswer?.isCorrect ? 'correct' : 'wrong', soundEnabled);
      }
    } else if (session.status === 'PODIUM') {
      playTone('complete', soundEnabled);
    }
  }, [
    session.status,
    session.currentQuestionIndex,
    myCurrentAnswer?.isCorrect,
    soundEnabled,
  ]);

  // Build personal missed words metadata from reveals + knownVocabItems
  const personalReviewWords = useMemo(() => {
    const vocabMap = new Map<string, VocabItem>();
    for (const item of knownVocabItems) {
      vocabMap.set(item.id, item);
    }

    const questionMetaList = Object.values(revealsByIdx).map((rev) => {
      const fallback = vocabMap.get(rev.vocabItemId);
      return {
        vocabItemId: rev.vocabItemId,
        term: rev.term,
        translation: rev.translation,
        exampleSentence: rev.exampleSentence || fallback?.exampleSentence || '',
        imageUrl: fallback?.imageUrl ?? null,
      };
    });

    // Also include any knownVocabItems referenced in answers (e.g. if player rejoined at PODIUM)
    for (const ans of answers) {
      if (ans.playerId !== seat.playerId) continue;
      if (questionMetaList.some((m) => m.vocabItemId === ans.vocabItemId)) continue;
      const item = vocabMap.get(ans.vocabItemId);
      if (item) {
        questionMetaList.push({
          vocabItemId: item.id,
          term: item.term,
          translation: item.translation,
          exampleSentence: item.exampleSentence ?? '',
          imageUrl: item.imageUrl ?? null,
        });
      }
    }

    return buildWordsToReview(questionMetaList, answers, seat.playerId);
  }, [revealsByIdx, knownVocabItems, answers, seat.playerId]);

  // Sync missed words to user_mistakes ONCE upon reaching PODIUM when signed in
  useEffect(() => {
    if (
      session.status === 'PODIUM' &&
      isSignedIn &&
      onSyncMistakeWords &&
      !syncedMistakesRef.current
    ) {
      const missedIds = Array.from(
        new Set(
          answers
            .filter((a) => a.playerId === seat.playerId && !a.isCorrect)
            .map((a) => a.vocabItemId)
        )
      );
      syncedMistakesRef.current = true;
      if (missedIds.length > 0) {
        onSyncMistakeWords(missedIds);
      }
    }
  }, [session.status, isSignedIn, onSyncMistakeWords, answers, seat.playerId]);

  const handleSubmitChoice = async (optionIdx: number) => {
    if (
      submitting ||
      submittedQuestionIdx === session.currentQuestionIndex ||
      myCurrentAnswer
    ) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmittedQuestionIdx(session.currentQuestionIndex);
    try {
      const res = await submitLiveAnswer({
        seat,
        questionIndex: session.currentQuestionIndex,
        optionIndex: optionIdx,
        text: null,
      });
      setLocalAnswerResult(res.answer);
    } catch (err) {
      const code = err instanceof LiveArenaError ? err.code : 'unknown';
      setSubmitError(
        code === 'round_closed'
          ? t.liveArena.errors.roundClosed
          : t.liveArena.errors.alreadyKicked
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitQuickType = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const cleaned = typedText.trim();
    if (
      !cleaned ||
      submitting ||
      submittedQuestionIdx === session.currentQuestionIndex ||
      myCurrentAnswer
    ) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmittedQuestionIdx(session.currentQuestionIndex);
    try {
      const res = await submitLiveAnswer({
        seat,
        questionIndex: session.currentQuestionIndex,
        optionIndex: null,
        text: cleaned,
      });
      setLocalAnswerResult(res.answer);
    } catch (err) {
      const code = err instanceof LiveArenaError ? err.code : 'unknown';
      setSubmitError(
        code === 'round_closed'
          ? t.liveArena.errors.roundClosed
          : t.liveArena.errors.alreadyKicked
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts 1-4 during choice ANSWERING
  useEffect(() => {
    if (
      session.status !== 'ANSWERING' ||
      !session.currentPrompt ||
      session.currentPrompt.type === 'quick_type' ||
      myCurrentAnswer ||
      submittedQuestionIdx === session.currentQuestionIndex
    ) {
      return;
    }
    const maxOpt = session.currentPrompt.options.length;
    const onKey = (ev: KeyboardEvent) => {
      const num = Number(ev.key);
      if (num >= 1 && num <= maxOpt) {
        ev.preventDefault();
        void handleSubmitChoice(num - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session.status,
    session.currentQuestionIndex,
    session.currentPrompt,
    myCurrentAnswer,
    submittedQuestionIdx,
  ]);

  const handleLeave = async () => {
    await leaveLiveSession(seat);
    onExitPlayer();
  };

  const headerBar = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#e2e6e3] bg-[#ffffff] px-4 py-2.5 shadow-xs">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="rounded-full bg-[#0e3b2c] px-2.5 py-1 text-xs font-extrabold text-[#bef264] tabular-nums">
          {session.pin}
        </span>
        <span className="truncate text-sm font-bold text-[#111815]">
          {me.nickname}
        </span>
        {me.streak >= 2 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#ede9fe] px-2 py-0.5 text-xs font-bold text-[#4c1d95] tabular-nums">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {me.streak}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span
          data-testid="live-player-score"
          className="rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-extrabold text-[#0e3b2c] tabular-nums"
        >
          {me.score} {t.common.pts}
        </span>
        <button
          type="button"
          onClick={() => void handleLeave()}
          aria-label={t.liveArena.leaveRoomBtn}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-3 py-1 text-xs font-semibold text-[#5f6b65] hover:border-red-300 hover:text-red-700"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{t.liveArena.leaveRoomBtn}</span>
        </button>
      </div>
    </div>
  );

  // Kicked or Closed Guard
  if (me.isKicked || session.status === 'CLOSED') {
    return (
      <section
        data-testid="live-player-ended"
        className="mx-auto max-w-md rounded-3xl border border-[#e2e6e3] bg-[#ffffff] p-8 text-center shadow-sm"
      >
        <XCircle className="mx-auto h-11 w-11 text-red-600" aria-hidden="true" />
        <h3 className="mt-4 text-xl font-bold text-[#111815]">
          {me.isKicked ? t.liveArena.kickedNotice : t.liveArena.roomClosedNotice}
        </h3>
        <button
          type="button"
          onClick={() => void handleLeave()}
          className="btn-pill-forest mt-6 inline-flex min-h-[46px] items-center justify-center px-6 py-2.5 text-sm font-bold"
        >
          {t.liveArena.backToHubBtn}
        </button>
      </section>
    );
  }

  // ---------- Phase: LOBBY ----------
  if (session.status === 'LOBBY') {
    const formattedPin = `${session.pin.slice(0, 3)} ${session.pin.slice(3)}`;
    const playerJoinUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?live=${session.pin}`
        : `/?live=${session.pin}`;

    return (
      <section data-testid="live-player-lobby" className="mx-auto max-w-2xl">
        {headerBar}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="editorial-hero-gradient rounded-[2rem] p-6 text-center text-[#f5f7f5] shadow-sm sm:p-8"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold text-[#b8e946]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{session.title}</span>
          </span>
          <h3 className="mt-4 text-3xl font-extrabold text-white">
            {t.liveArena.playerWaitTitle}
          </h3>
          <p className="mt-2 text-sm text-[#f5f7f5]/80">{t.liveArena.playerWaitHint}</p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold text-white tabular-nums">
              <span className="presence-live-dot h-2 w-2 rounded-full" aria-hidden="true" />
              <span>{t.liveArena.playersConnected(standings.length)}</span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-bold text-[#b8e946] tabular-nums">
              <span>PIN: {formattedPin}</span>
            </div>

            <button
              type="button"
              data-testid="player-lobby-qr-toggle"
              onClick={() => setShowLobbyQr((prev) => !prev)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold text-white transition-colors hover:bg-white/20"
            >
              <QrCode className="h-3.5 w-3.5 text-[#7ce8a8]" aria-hidden="true" />
              <span>{showLobbyQr ? t.liveArena.hideQrBtn : t.liveArena.showQrBtn}</span>
            </button>
          </div>

          {showLobbyQr && (
            <div className="mt-5 flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/10 p-4">
              <QrCodeSvg
                value={playerJoinUrl}
                label={`QR ${session.pin}`}
                sizeClassName="h-36 w-36"
              />
              <p className="text-xs text-[#f5f7f5]/80">{t.liveArena.scanToJoin}</p>
            </div>
          )}
        </motion.div>

        <LobbyMiniGames
          active={session.status === 'LOBBY'}
          vocabItems={knownVocabItems}
          packageId={session.packageId}
          soundEnabled={soundEnabled}
          t={t}
        />
      </section>
    );
  }

  // ---------- Phase: QUESTION_INTRO ----------
  if (session.status === 'QUESTION_INTRO') {
    const secs = Math.ceil(remainingMs / 1000);
    return (
      <section data-testid="live-player-intro" className="mx-auto max-w-lg">
        {headerBar}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="editorial-card p-8 text-center"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#5f6b65] tabular-nums">
            {t.liveArena.questionProgress(
              session.currentQuestionIndex + 1,
              session.totalQuestions
            )}
          </p>
          <h3 className="mt-4 text-3xl font-extrabold text-[#111815]">
            {t.liveArena.getReady}
          </h3>
          <p className="mt-2 text-sm text-[#5f6b65] tabular-nums">
            {t.liveArena.unlockingSoon} ({secs}s)
          </p>
        </motion.div>
      </section>
    );
  }

  // ---------- Phase: ANSWERING ----------
  if (session.status === 'ANSWERING' && session.currentPrompt) {
    const prompt = session.currentPrompt;
    const isLocked =
      Boolean(myCurrentAnswer) ||
      submittedQuestionIdx === session.currentQuestionIndex;
    const safeImg = isSafeImageUrl(prompt.imageUrl) ? prompt.imageUrl! : null;
    const totalMs = Math.max(1000, session.settings.timerSeconds * 1000);
    const ratio = Math.min(1, Math.max(0, remainingMs / totalMs));
    const secs = Math.ceil(remainingMs / 1000);

    return (
      <section data-testid="live-player-answering" className="mx-auto max-w-xl">
        {headerBar}

        {/* Synced Timer + Prompt Card */}
        <div className="editorial-card mb-4 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#5f6b65] tabular-nums">
            <span>
              {t.liveArena.questionProgress(
                session.currentQuestionIndex + 1,
                session.totalQuestions
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#f5f6f4] px-2.5 py-0.5 text-[#111815]">
              <Clock className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
              <span>{secs}s</span>
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
            <motion.div
              className={`h-full origin-left ${secs <= 4 ? 'bg-red-500' : 'bg-[#15803d]'}`}
              animate={{ scaleX: ratio }}
              transition={{ duration: 0.1, ease: 'linear' }}
            />
          </div>

          <div className="mt-4 text-center">
            {safeImg && (
              <img
                src={safeImg}
                alt={t.liveArena.modeImageChoice}
                className="mx-auto mb-3 max-h-40 rounded-xl border border-[#e2e6e3] object-contain"
              />
            )}
            {prompt.type === 'audio_choice' ? (
              <button
                type="button"
                onClick={() => speakWord(prompt.ttsText, prompt.ttsLang)}
                className="btn-pill-violet inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-xs font-bold"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.liveArena.playPronunciation}</span>
              </button>
            ) : prompt.type === 'image_choice' ? (
              <p className="text-base font-bold text-[#111815]">
                {t.practice.whatsInPicture}
              </p>
            ) : (
              <p className="text-xl font-extrabold text-[#111815] sm:text-2xl">
                {prompt.promptText}
              </p>
            )}
          </div>
        </div>

        {submitError && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
            {submitError}
          </div>
        )}

        {isLocked ? (
          <motion.div
            data-testid="live-player-locked"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="editorial-card border-[#bbf7d0] bg-[#f0fdf4] p-7 text-center"
          >
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#15803d]" aria-hidden="true" />
            <h4 className="mt-3 text-lg font-extrabold text-[#0e3b2c]">
              {t.liveArena.answerLockedTitle}
            </h4>
            <p className="mt-1 text-sm text-[#5f6b65]">
              {t.liveArena.answerLockedHint}
            </p>
          </motion.div>
        ) : prompt.type === 'quick_type' ? (
          <form onSubmit={handleSubmitQuickType} className="editorial-card p-5">
            <input
              ref={inputRef}
              type="text"
              data-testid="live-player-quicktype-input"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={t.liveArena.quickTypePlaceholder}
              className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3.5 text-base font-semibold text-[#111815] placeholder:text-[#5f6b65] focus:border-[#0e3b2c] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              data-testid="live-player-quicktype-submit"
              disabled={!typedText.trim() || submitting}
              className="btn-pill-forest mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 py-3 text-sm font-bold disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{t.liveArena.submitAnswerBtn}</span>
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {prompt.options.map((optText, idx) => {
              const theme = LIVE_OPTION_THEMES[idx % LIVE_OPTION_THEMES.length];
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid={`live-player-option-${idx}`}
                  disabled={submitting}
                  onClick={() => void handleSubmitChoice(idx)}
                  className={`flex min-h-[78px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-transform active:translate-y-0.5 sm:min-h-[104px] ${theme.tileClass}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg font-extrabold">
                    {theme.shape}
                  </span>
                  <span className="min-w-0 flex-1 text-base font-bold leading-snug break-words">
                    {optText}
                  </span>
                  <span className="hidden rounded-md bg-black/20 px-1.5 py-0.5 text-[11px] font-bold text-white/80 sm:inline">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  // ---------- Phase: ROUND_RESULT ----------
  if (session.status === 'ROUND_RESULT' && session.lastReveal) {
    const reveal = session.lastReveal;
    const isCorrect = Boolean(myCurrentAnswer?.isCorrect);
    const ptsEarned = myCurrentAnswer?.pointsAwarded ?? 0;

    return (
      <section data-testid="live-player-result" className="mx-auto max-w-lg">
        {headerBar}

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-[2rem] border p-7 text-center shadow-sm ${
            isCorrect
              ? 'border-[#86efac] bg-[#dcfce7] text-[#0e3b2c]'
              : 'border-[#e2e6e3] bg-[#ffffff] text-[#111815]'
          }`}
        >
          {isCorrect ? (
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#15803d]" aria-hidden="true" />
          ) : (
            <XCircle className="mx-auto h-12 w-12 text-[#5f6b65]" aria-hidden="true" />
          )}

          <h3 className="mt-3 text-2xl font-extrabold tabular-nums">
            {isCorrect
              ? t.liveArena.correctFeedback(ptsEarned)
              : myCurrentAnswer
                ? t.liveArena.incorrectFeedback
                : t.liveArena.timeoutFeedback}
          </h3>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold tabular-nums">
            <span className="rounded-full bg-black/5 px-3 py-1">
              {t.liveArena.rankFeedback(myRank, Math.max(1, standings.length))}
            </span>
            <span className="rounded-full bg-black/5 px-3 py-1">
              {t.liveArena.totalPointsLabel(me.score)}
            </span>
            {me.streak >= 1 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ede9fe] px-3 py-1 text-[#4c1d95]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {t.liveArena.streakFeedback(me.streak)}
              </span>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#ffffff] p-4 text-left">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5f6b65]">
                {t.liveArena.correctAnswerLabel}
              </p>
              <p className="mt-0.5 text-base font-extrabold text-[#111815]">
                {reveal.term} — {reveal.translation}
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakWord(reveal.term, session.targetLang)}
              aria-label={t.liveArena.playPronunciation}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5f6f4] text-[#0e3b2c] border border-[#e2e6e3] hover:border-[#0e3b2c]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </section>
    );
  }

  // ---------- Phase: PODIUM ----------
  const myAccuracy =
    session.totalQuestions > 0
      ? Math.round((me.correctCount / session.totalQuestions) * 100)
      : 0;
  const myAvgSpeed =
    me.answeredCount > 0
      ? `${(me.totalResponseMs / me.answeredCount / 1000).toFixed(1)}s`
      : '—';

  return (
    <section data-testid="live-player-podium" className="mx-auto max-w-xl">
      {headerBar}

      <div className="editorial-hero-gradient rounded-[2rem] p-7 text-center text-white shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#bef264]">
          <Trophy className="h-4 w-4" aria-hidden="true" />
          <span>{t.liveArena.personalStatsTitle}</span>
        </div>

        <div className="mt-4 text-5xl font-extrabold text-[#bef264] tabular-nums">
          #{myRank}
        </div>
        <p className="mt-1 text-base font-bold text-white tabular-nums">
          {me.score} {t.common.pts}
        </p>

        <div className="mt-6 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="text-[11px] text-white/75">{t.liveArena.accuracyLabel}</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums">{myAccuracy}%</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="text-[11px] text-white/75">{t.liveArena.bestStreakLabel}</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums">{me.bestStreak}</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="text-[11px] text-white/75">{t.liveArena.avgSpeedLabel}</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums">{myAvgSpeed}</div>
          </div>
        </div>
      </div>

      {/* Personal Words to Review */}
      <div className="editorial-card mt-5 p-6">
        <div className="flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-base font-bold text-[#111815]">
            <Award className="h-4 w-4 text-[#7c3aed]" aria-hidden="true" />
            <span>{t.liveArena.reviewWordsTitle}</span>
          </h4>
        </div>

        {isSignedIn && personalReviewWords.length > 0 && (
          <p className="mt-1.5 text-xs text-[#5f6b65]">
            {t.liveArena.syncMistakesNote}
          </p>
        )}

        {personalReviewWords.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-[#dcfce7] p-4 text-sm font-medium text-[#0e3b2c]">
            {t.liveArena.reviewWordsEmpty}
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {personalReviewWords.map((w) => (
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
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#ffffff] text-[#0e3b2c] hover:border-[#0e3b2c]"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => void handleLeave()}
          className="btn-pill-forest mt-6 inline-flex min-h-[46px] w-full items-center justify-center px-6 py-2.5 text-sm font-bold"
        >
          {t.liveArena.backToHubBtn}
        </button>
      </div>
    </section>
  );
};
