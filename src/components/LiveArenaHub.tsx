import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Gamepad2,
  Hash,
  Image as ImageIcon,
  Keyboard,
  Play,
  Radio,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  Classroom,
  LivePlayer,
  LiveQuestionPrivate,
  LiveQuestionType,
  LiveSession,
  Profile,
  VocabItem,
  VocabPackage,
} from '../types';
import type { Translations } from '../i18n/translations';
import {
  createLiveSession,
  fetchHostQuestionsForSession,
  fetchLiveSessionSnapshot,
  joinLiveSession,
  LiveArenaError,
  readStoredHostSeat,
  readStoredPlayerSeat,
  writeStoredHostSeat,
  writeStoredPlayerSeat,
  type StoredPlayerSeat,
} from '../lib/liveArenaService';
import {
  canHostLivePackage,
  DEFAULT_LIVE_SETTINGS,
  LIVE_QUESTION_COUNT_PRESETS,
  resolveEffectiveLiveQuestionCount,
  resolveLiveArenaCreateErrorMessage,
  resolveLiveArenaJoinErrorMessage,
  sanitizeLiveSettings,
} from '../utils/liveArenaEngine';
import { deduplicateVocabItems, isSafeImageUrl } from '../utils/learningEngine';
import { LiveHostView } from './LiveHostView';
import { LivePlayerView } from './LivePlayerView';
import { SlidingSwitchTrack } from './SlidingControls';

interface LiveArenaHubProps {
  currentUser?: Profile | null;
  classes?: Classroom[];
  packages?: VocabPackage[];
  vocabItems?: VocabItem[];
  initialPin?: string;
  initialPackageId?: string | null;
  soundEnabled?: boolean;
  t: Translations;
  onSyncMistakeWords?: (missedVocabIds: string[]) => void;
  onExitGuest?: () => void;
}

export const LiveArenaHub: React.FC<LiveArenaHubProps> = ({
  currentUser = null,
  classes = [],
  packages = [],
  vocabItems = [],
  initialPin = '',
  initialPackageId = null,
  soundEnabled = true,
  t,
  onSyncMistakeWords,
  onExitGuest,
}) => {
  // Active room modes
  const [activeHost, setActiveHost] = useState<{
    session: LiveSession;
    questions: LiveQuestionPrivate[];
  } | null>(null);
  const [activePlayer, setActivePlayer] = useState<{
    session: LiveSession;
    player: LivePlayer;
    seat: StoredPlayerSeat;
  } | null>(null);

  // Rejoin banner state if a seat was stored in sessionStorage
  const [rejoinCandidate, setRejoinCandidate] = useState<{
    kind: 'host' | 'player';
    pin: string;
    session: LiveSession;
    seat?: StoredPlayerSeat;
  } | null>(null);

  // Join form state
  const [pinInput, setPinInput] = useState(initialPin.replace(/\D/g, '').slice(0, 6));
  const [nicknameInput, setNicknameInput] = useState(
    currentUser?.displayName?.trim() || ''
  );
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Host launcher configuration state
  const hostablePackages = useMemo(() => {
    if (!currentUser) return [];
    const clsById = new Map(classes.map((c) => [c.id, c]));
    return packages.filter((pkg) => {
      const cls = pkg.classId ? clsById.get(pkg.classId) : undefined;
      return canHostLivePackage(currentUser, pkg, cls);
    });
  }, [currentUser, packages, classes]);

  const [selectedPackageId, setSelectedPackageId] = useState<string>(
    initialPackageId || hostablePackages[0]?.id || ''
  );
  const [timerSeconds, setTimerSeconds] = useState<number>(
    DEFAULT_LIVE_SETTINGS.timerSeconds
  );
  const [questionLimit, setQuestionLimit] = useState<number>(10);
  const [enabledTypes, setEnabledTypes] = useState<LiveQuestionType[]>(
    DEFAULT_LIVE_SETTINGS.enabledTypes
  );
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [autoPlayAudio, setAutoPlayAudio] = useState(true);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const creatingRoomRef = useRef(false);
  const activeHostRef = useRef(false);
  const activePlayerRef = useRef(false);
  activeHostRef.current = Boolean(activeHost);
  activePlayerRef.current = Boolean(activePlayer);

  // Sync external initialPackageId / initialPin changes
  useEffect(() => {
    if (initialPin) {
      setPinInput(initialPin.replace(/\D/g, '').slice(0, 6));
      setJoinError(null);
    }
  }, [initialPin]);

  useEffect(() => {
    if (initialPackageId && hostablePackages.some((p) => p.id === initialPackageId)) {
      setSelectedPackageId(initialPackageId);
      setCreateError(null);
    } else if (!selectedPackageId && hostablePackages[0]?.id) {
      setSelectedPackageId(hostablePackages[0].id);
    }
  }, [initialPackageId, hostablePackages, selectedPackageId]);

  useEffect(() => {
    if (currentUser?.displayName && !nicknameInput) {
      setNicknameInput(currentUser.displayName);
    }
  }, [currentUser?.displayName, nicknameInput]);

  // Restore stored host/player seat from sessionStorage on mount (never interrupting active/creating rooms)
  useEffect(() => {
    if (creatingRoomRef.current || activeHostRef.current || activePlayerRef.current) {
      return;
    }

    let cancelled = false;
    const checkStored = async () => {
      const hostSeat = readStoredHostSeat();
      if (hostSeat && currentUser && hostSeat.hostUserId === currentUser.id) {
        const snap = await fetchLiveSessionSnapshot(hostSeat.sessionId);
        if (
          !cancelled &&
          !creatingRoomRef.current &&
          !activeHostRef.current &&
          snap.session &&
          snap.session.status !== 'CLOSED'
        ) {
          const qs = await fetchHostQuestionsForSession(hostSeat.sessionId);
          if (!cancelled && !creatingRoomRef.current && !activeHostRef.current) {
            setJoinError(null);
            setCreateError(null);
            setActiveHost({ session: snap.session, questions: qs });
            return;
          }
        } else if (!cancelled && snap.session?.status === 'CLOSED') {
          writeStoredHostSeat(null);
        }
      }

      const playerSeat = readStoredPlayerSeat();
      if (playerSeat) {
        const snap = await fetchLiveSessionSnapshot(playerSeat.sessionId);
        if (
          !cancelled &&
          !creatingRoomRef.current &&
          !activeHostRef.current &&
          !activePlayerRef.current &&
          snap.session &&
          snap.session.status !== 'CLOSED'
        ) {
          const me = snap.players.find((p) => p.id === playerSeat.playerId);
          if (me && !me.isKicked) {
            // Auto-restore if URL PIN matches active seat or no explicit new PIN provided
            if (!initialPin || initialPin === snap.session.pin) {
              setJoinError(null);
              setActivePlayer({
                session: snap.session,
                player: me,
                seat: playerSeat,
              });
            } else {
              setRejoinCandidate({
                kind: 'player',
                pin: snap.session.pin,
                session: snap.session,
                seat: playerSeat,
              });
            }
            return;
          }
        }
        if (!cancelled && (!snap.session || snap.session.status === 'CLOSED')) {
          writeStoredPlayerSeat(null);
        }
      }
    };
    void checkStored();
    return () => {
      cancelled = true;
    };
  }, [currentUser, initialPin]);

  const selectedPkg = useMemo(
    () => hostablePackages.find((p) => p.id === selectedPackageId) ?? null,
    [hostablePackages, selectedPackageId]
  );

  const selectedItems = useMemo(() => {
    if (!selectedPkg) return [];
    return deduplicateVocabItems(
      vocabItems
        .filter((i) => i.packageId === selectedPkg.id)
        .sort((a, b) => a.position - b.position)
    );
  }, [selectedPkg, vocabItems]);

  const customImageCount = useMemo(
    () => selectedItems.filter((i) => isSafeImageUrl(i.imageUrl)).length,
    [selectedItems]
  );

  const handleJoinSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (joining) return;
    setJoinError(null);
    setJoining(true);
    try {
      const existingSeat = readStoredPlayerSeat();
      const result = await joinLiveSession({
        pin: pinInput,
        nickname: nicknameInput,
        existingSeat,
        authUserId: currentUser?.id ?? null,
      });
      setJoinError(null);
      setActivePlayer(result);
      setRejoinCandidate(null);
    } catch (err) {
      const code = err instanceof LiveArenaError ? err.code : 'unknown';
      setJoinError(
        resolveLiveArenaJoinErrorMessage(
          code,
          t.liveArena.errors,
          t.liveArena.emptySetError
        )
      );
    } finally {
      setJoining(false);
    }
  };

  const handleCreateRoom = async (pkgOverride?: VocabPackage) => {
    if (!currentUser || creatingRoomRef.current) return;
    const pkg = pkgOverride ?? selectedPkg;
    if (!pkg) {
      setCreateError(t.liveArena.errors.packageNotFound);
      return;
    }

    const cls = pkg.classId
      ? classes.find((c) => c.id === pkg.classId) ?? null
      : null;
    const pkgItems = deduplicateVocabItems(
      vocabItems
        .filter((i) => i.packageId === pkg.id)
        .sort((a, b) => a.position - b.position)
    );
    if (pkgItems.length === 0) {
      setCreateError(t.liveArena.emptySetError);
      return;
    }

    creatingRoomRef.current = true;
    setCreateError(null);
    setCreatingRoom(true);
    try {
      const effectiveCount = resolveEffectiveLiveQuestionCount(
        questionLimit,
        pkgItems.length
      );
      const settings = sanitizeLiveSettings(
        {
          timerSeconds,
          questionCount: effectiveCount,
          enabledTypes,
          allowLateJoin,
          autoPlayAudio,
          diacriticsLenient: true,
        },
        pkgItems.length
      );
      const created = await createLiveSession({
        hostUser: currentUser,
        pkg,
        cls,
        items: pkgItems,
        settings,
      });
      if (!created?.session?.id || !created?.session?.pin) {
        throw new LiveArenaError('create_failed');
      }
      setCreateError(null);
      setJoinError(null);
      setRejoinCandidate(null);
      setActiveHost(created);
    } catch (err) {
      const code = err instanceof LiveArenaError ? err.code : 'create_failed';
      setCreateError(
        resolveLiveArenaCreateErrorMessage(
          code,
          t.liveArena.errors,
          t.liveArena.emptySetError
        )
      );
    } finally {
      creatingRoomRef.current = false;
      setCreatingRoom(false);
    }
  };

  const toggleType = (qType: LiveQuestionType) => {
    setCreateError(null);
    setEnabledTypes((prev) => {
      if (prev.includes(qType)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== qType);
      }
      return [...prev, qType];
    });
  };

  // Active Host View
  if (activeHost && currentUser) {
    return (
      <LiveHostView
        initialSession={activeHost.session}
        initialQuestions={activeHost.questions}
        currentUser={currentUser}
        soundEnabled={soundEnabled}
        t={t}
        onExitHost={() => {
          writeStoredHostSeat(null);
          setCreateError(null);
          setActiveHost(null);
        }}
        onPlayAgain={(prevSession) => {
          const pkg = packages.find((p) => p.id === prevSession.packageId);
          writeStoredHostSeat(null);
          setCreateError(null);
          setJoinError(null);
          setActiveHost(null);
          if (pkg) {
            void handleCreateRoom(pkg);
          }
        }}
      />
    );
  }

  // Active Player View
  if (activePlayer) {
    return (
      <LivePlayerView
        initialSession={activePlayer.session}
        initialPlayer={activePlayer.player}
        seat={activePlayer.seat}
        knownVocabItems={vocabItems}
        soundEnabled={soundEnabled}
        isSignedIn={Boolean(currentUser)}
        t={t}
        onSyncMistakeWords={onSyncMistakeWords}
        onExitPlayer={() => {
          writeStoredPlayerSeat(null);
          setActivePlayer(null);
        }}
      />
    );
  }

  const questionPresets = [
    ...LIVE_QUESTION_COUNT_PRESETS.map((count) => ({
      label: String(count),
      value: count,
    })),
    {
      label: t.liveArena.allWordsCount(selectedItems.length),
      value: 0,
    },
  ];

  const typeOptions: Array<{
    id: LiveQuestionType;
    label: string;
    icon: React.ReactNode;
    disabled?: boolean;
  }> = [
    {
      id: 'choice_translation',
      label: t.liveArena.modeChoiceTranslation,
      icon: <Check className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'choice_reverse',
      label: t.liveArena.modeChoiceReverse,
      icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'audio_choice',
      label: t.liveArena.modeAudioChoice,
      icon: <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'image_choice',
      label: t.liveArena.modeImageChoice,
      icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />,
      disabled: customImageCount === 0,
    },
    {
      id: 'quick_type',
      label: t.liveArena.modeQuickType,
      icon: <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <div data-testid="live-arena-hub" className="mx-auto max-w-6xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#0e3b2c]">
            <Radio className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
            <span>{t.liveArena.title}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#111815] sm:text-3xl">
            {t.liveArena.title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#5f6b65]">
            {t.liveArena.subtitle}
          </p>
        </div>

        {onExitGuest && (
          <button
            type="button"
            onClick={onExitGuest}
            className="btn-pill-outline min-h-[42px] px-4 py-2 text-xs font-bold"
          >
            {t.common.close}
          </button>
        )}
      </div>

      {/* Rejoin banner if a stored seat exists */}
      {rejoinCandidate?.seat && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c4b5fd] bg-[#ede9fe] px-4 py-3">
          <p className="text-sm font-bold text-[#4c1d95]">
            {t.liveArena.rejoinBanner(rejoinCandidate.pin)}
          </p>
          <button
            type="button"
            onClick={() => {
              const cand = rejoinCandidate;
              if (!cand?.seat) return;
              void fetchLiveSessionSnapshot(cand.session.id).then((snap) => {
                const me = snap.players.find((p) => p.id === cand.seat!.playerId);
                if (snap.session && me && !me.isKicked) {
                  setActivePlayer({
                    session: snap.session,
                    player: me,
                    seat: cand.seat!,
                  });
                }
              });
            }}
            className="btn-pill-forest min-h-[40px] px-4 py-1.5 text-xs font-bold"
          >
            {t.liveArena.rejoinBtn}
          </button>
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-6 ${
          hostablePackages.length > 0 || currentUser?.role === 'teacher' || currentUser?.role === 'owner'
            ? 'lg:grid-cols-12'
            : 'mx-auto max-w-xl'
        }`}
      >
        {/* Join via PIN Card */}
        <form
          onSubmit={handleJoinSubmit}
          data-testid="live-join-form"
          className={`editorial-card p-6 sm:p-8 ${
            hostablePackages.length > 0 || currentUser?.role === 'teacher' || currentUser?.role === 'owner'
              ? 'lg:col-span-5'
              : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#dcfce7] text-[#0e3b2c]">
              <Gamepad2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#111815]">
                {t.liveArena.joinModeTitle}
              </h2>
              <p className="text-xs text-[#5f6b65]">{t.liveArena.joinModeDesc}</p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="live-pin-input"
                className="block text-xs font-bold uppercase tracking-wider text-[#5f6b65]"
              >
                {t.liveArena.pinLabel}
              </label>
              <div className="relative mt-1.5">
                <Hash
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f6b65]"
                  aria-hidden="true"
                />
                <input
                  id="live-pin-input"
                  data-testid="live-join-pin-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (joinError) setJoinError(null);
                  }}
                  placeholder={t.liveArena.pinPlaceholder}
                  className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] py-3.5 pl-10 pr-4 text-xl font-extrabold tracking-[0.2em] text-[#111815] tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:text-[#5f6b65] focus:border-[#0e3b2c] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="live-nickname-input"
                className="block text-xs font-bold uppercase tracking-wider text-[#5f6b65]"
              >
                {t.liveArena.nicknameLabel}
              </label>
              <input
                id="live-nickname-input"
                data-testid="live-join-nickname-input"
                type="text"
                maxLength={24}
                value={nicknameInput}
                onChange={(e) => {
                  setNicknameInput(e.target.value);
                  if (joinError) setJoinError(null);
                }}
                placeholder={t.liveArena.nicknamePlaceholder}
                className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3 text-base font-semibold text-[#111815] placeholder:text-[#5f6b65] focus:border-[#0e3b2c] focus:bg-white focus:outline-none"
              />
            </div>

            {joinError && (
              <div
                data-testid="live-join-error"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
              >
                {joinError}
              </div>
            )}

            <button
              type="submit"
              data-testid="live-join-submit-btn"
              disabled={joining}
              className="btn-pill-forest inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3 text-sm font-bold disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{joining ? t.liveArena.joiningBtn : t.liveArena.joinBtn}</span>
            </button>
          </div>
        </form>

        {/* Host Live Session Configurator (Teachers / Owners / Package Creators) */}
        {(hostablePackages.length > 0 ||
          currentUser?.role === 'teacher' ||
          currentUser?.role === 'owner') && (
          <div
            data-testid="live-host-launcher"
            className="editorial-card p-6 sm:p-8 lg:col-span-7"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ede9fe] text-[#4c1d95]">
                <Radio className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#111815]">
                  {t.liveArena.hostModeTitle}
                </h2>
                <p className="text-xs text-[#5f6b65]">{t.liveArena.hostModeDesc}</p>
              </div>
            </div>

            {hostablePackages.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-[#e2e6e3] bg-[#f5f6f4] p-6 text-center text-sm text-[#5f6b65]">
                {t.liveArena.noEligibleSets}
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {/* Vocabulary Set Selector */}
                <div>
                  <label
                    htmlFor="live-package-select"
                    className="block text-xs font-bold uppercase tracking-wider text-[#5f6b65]"
                  >
                    {t.liveArena.selectSetLabel}
                  </label>
                  <select
                    id="live-package-select"
                    data-testid="live-host-package-select"
                    value={selectedPackageId}
                    onChange={(e) => {
                      setSelectedPackageId(e.target.value);
                      if (createError) setCreateError(null);
                    }}
                    className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3 text-sm font-bold text-[#111815] focus:border-[#0e3b2c] focus:bg-white focus:outline-none"
                  >
                    {hostablePackages.map((pkg) => {
                      const count = deduplicateVocabItems(
                        vocabItems.filter((i) => i.packageId === pkg.id)
                      ).length;
                      return (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.title} ({t.dashboard.cardsCount(count)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Timer & Question Count Row */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5f6b65]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.liveArena.timerLabel}</span>
                    </span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[10, 15, 20, 30].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setTimerSeconds(sec)}
                          className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                            timerSeconds === sec
                              ? 'border-[#0e3b2c] bg-[#0e3b2c] text-[#bef264]'
                              : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#111815] hover:border-[#0e3b2c]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-[#5f6b65]">
                      {t.liveArena.questionCountLabel}
                    </span>
                    <div
                      data-testid="live-question-count-pills"
                      className="mt-2 flex flex-wrap gap-2"
                    >
                      {questionPresets.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => setQuestionLimit(preset.value)}
                          className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                            questionLimit === preset.value
                              ? 'border-[#0e3b2c] bg-[#0e3b2c] text-[#bef264]'
                              : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#111815] hover:border-[#0e3b2c]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Question Types Toggle Chips */}
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-[#5f6b65]">
                    {t.liveArena.modesLabel}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {typeOptions.map((opt) => {
                      const active = enabledTypes.includes(opt.id) && !opt.disabled;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={opt.disabled}
                          onClick={() => toggleType(opt.id)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            active
                              ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
                              : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] hover:border-[#0e3b2c]'
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Session Switches */}
                <div className="flex flex-wrap gap-4 border-t border-[#e2e6e3] pt-4">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowLateJoin}
                    onClick={() => setAllowLateJoin((v) => !v)}
                    className="inline-flex min-h-[40px] items-center gap-2.5 text-xs font-semibold text-[#111815]"
                  >
                    <SlidingSwitchTrack checked={allowLateJoin} />
                    <span>{t.liveArena.lateJoinLabel}</span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoPlayAudio}
                    onClick={() => setAutoPlayAudio((v) => !v)}
                    className="inline-flex min-h-[40px] items-center gap-2.5 text-xs font-semibold text-[#111815]"
                  >
                    <SlidingSwitchTrack checked={autoPlayAudio} />
                    <span>{t.liveArena.autoAudioLabel}</span>
                  </button>
                </div>

                {createError && (
                  <div
                    data-testid="live-host-create-error"
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                  >
                    {createError}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="live-host-create-btn"
                  disabled={creatingRoom || selectedItems.length === 0}
                  onClick={() => void handleCreateRoom()}
                  className="btn-pill-lime inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold disabled:opacity-50"
                >
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {creatingRoom
                      ? t.liveArena.launchingRoomBtn
                      : t.liveArena.launchRoomBtn}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
