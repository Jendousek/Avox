import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { Header } from './components/Header';
import { HomeDashboard } from './components/HomeDashboard';
import { LandingPage } from './components/LandingPage';
import { LeaderboardView } from './components/LeaderboardView';
import { LiveArenaHub } from './components/LiveArenaHub';
import { LuxuryBackdrop } from './components/LuxuryBackdrop';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PasswordRecoveryModal } from './components/PasswordRecoveryModal';
import { PracticeArena } from './components/PracticeArena';
import { SettingsView } from './components/SettingsView';
import { ViewTransitionFrame } from './components/SlidingControls';
import { StealthPointsModal } from './components/StealthPointsModal';
import { TeacherStudio } from './components/TeacherStudio';
import { usePresence } from './hooks/usePresence';
import { getTranslations } from './i18n/translations';
import { dataService, type WorkspaceSnapshot } from './lib/store';
import { supabase } from './lib/supabase';
import type {
  AppLanguage,
  AppView,
  EightModeType,
  ExerciseMode,
  OwnerOnlineAlert,
  OwnerStealthBoosts,
  PresenceUserPayload,
  UserPreferences,
  VocabItem,
  VocabPackage,
} from './types';
import { formatOwnerJoinAlertText } from './utils/presence';
import { canAccessTeacherStudio, isOwnerEmail } from './utils/roles';
import {
  cancelSmoothScroll,
  getActiveSmoothScrollTarget,
  measureStickyHeaderOffset,
  smoothScrollToId,
  smoothScrollToTop,
} from './utils/smoothScroll';

const OwnerJoinAlertsToast = lazy(() =>
  import('./components/OwnerJoinAlertsToast').then((m) => ({
    default: m.OwnerJoinAlertsToast,
  }))
);

const PREFS_KEY = 'lexiflow_prefs_v1';
const OWNER_BOOSTS_KEY = 'lexiflow_owner_boosts_v1';
const MISTAKES_PKG_ID = '__mistakes__';
const MULTI_PKG_ID = '__multi__';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'light',
  soundEnabled: true,
  autoPlayAudio: true,
  diacriticsLenient: true,
  language: 'cs',
};

const DEFAULT_BOOSTS: OwnerStealthBoosts = {
  autoHint: false,
  pointMultiplier: 1,
  streakShield: false,
  liveOnlineAlerts: true,
};

function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadOwnerBoosts(): OwnerStealthBoosts {
  try {
    const raw = localStorage.getItem(OWNER_BOOSTS_KEY);
    if (!raw) return DEFAULT_BOOSTS;
    return { ...DEFAULT_BOOSTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BOOSTS;
  }
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('join')?.trim().toUpperCase() || null;
  });
  const [pendingLivePin] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('live') ?? '').replace(/\D/g, '').slice(0, 6);
  });
  const [livePreselectPackageId, setLivePreselectPackageId] = useState<string | null>(null);

  const [recoveryOpen, setRecoveryOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);
    return hash.includes('type=recovery') || params.get('recovery') === '1';
  });

  const [activePracticePkg, setActivePracticePkg] = useState<VocabPackage | null>(null);
  const [activePracticeMode, setActivePracticeMode] = useState<ExerciseMode>('multiple_choice');
  const [activeEightType, setActiveEightType] = useState<EightModeType | undefined>(undefined);
  const [virtualDrillItems, setVirtualDrillItems] = useState<VocabItem[] | null>(null);
  const [answerStreak, setAnswerStreak] = useState<number>(0);

  const [stealthModalOpen, setStealthModalOpen] = useState(false);
  const [stealthBoosts, setStealthBoosts] = useState<OwnerStealthBoosts>(loadOwnerBoosts);
  const [ownerAlerts, setOwnerAlerts] = useState<OwnerOnlineAlert[]>([]);
  const [headerClassName, setHeaderClassName] = useState<string | undefined>(undefined);
  const [dashboardSection, setDashboardSection] = useState<'overview' | 'packages'>('overview');
  const [scrollCommandNonce, setScrollCommandNonce] = useState(0);

  const t = useMemo(() => getTranslations(preferences.language), [preferences.language]);
  const stealthBoostsRef = useRef(stealthBoosts);
  const tRef = useRef(t);
  const snapshotRef = useRef(snapshot);
  const pendingScrollTargetRef = useRef<'top' | 'package-list-section' | null>(null);

  useEffect(() => {
    stealthBoostsRef.current = stealthBoosts;
  }, [stealthBoosts]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    root.lang = preferences.language;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage errors
    }
  }, [preferences]);

  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true);
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleUpdateStealthBoosts = useCallback((next: OwnerStealthBoosts) => {
    setStealthBoosts(next);
    try {
      localStorage.setItem(OWNER_BOOSTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChangeLanguage = useCallback((language: AppLanguage) => {
    setPreferences((p) => ({ ...p, language }));
  }, []);

  const applyPendingJoinIfNeeded = useCallback(
    async (snap: WorkspaceSnapshot, joinCode: string | null) => {
      if (!snap.currentUser || !joinCode) return snap;
      try {
        const updated = await dataService.joinClassByCode(snap.currentUser.id, joinCode);
        setPendingJoinCode(null);
        const url = new URL(window.location.href);
        url.searchParams.delete('join');
        window.history.replaceState({}, '', url.toString());
        return updated;
      } catch {
        setPendingJoinCode(null);
        return snap;
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        let snap = await dataService.restoreSession();
        const params = new URLSearchParams(window.location.search);
        if (
          !snap.currentUser &&
          params.get('autostart') === '1' &&
          !dataService.isRemoteSupabase()
        ) {
          snap = await dataService.signIn('alex.chen@student.edu', 'student2026');
        }
        if (snap.currentUser && pendingJoinCode) {
          snap = await applyPendingJoinIfNeeded(snap, pendingJoinCode);
        }
        if (active) {
          setSnapshot(snap);
          if (snap.currentUser && pendingLivePin) {
            setActiveView('live');
          }
        }
      } finally {
        if (active) setLoadingSession(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [applyPendingJoinIfNeeded, pendingJoinCode, pendingLivePin]);

  useEffect(() => {
    const userId = snapshot?.currentUser?.id;
    const sb = supabase;
    if (!sb || !userId) return;

    const channel = sb
      .channel('lexiflow-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'class_members' },
        () => {
          dataService.fetchRemoteSnapshot(userId).then(setSnapshot).catch(() => {});
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => {
          dataService.fetchRemoteSnapshot(userId).then(setSnapshot).catch(() => {});
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [snapshot?.currentUser?.id]);

  const currentUser = snapshot?.currentUser ?? null;
  const ownerEligible = isOwnerEmail(currentUser?.email);

  useEffect(() => {
    if (!currentUser?.id) {
      setAnswerStreak(0);
      return;
    }
    try {
      const saved = localStorage.getItem(`lexiflow_answer_streak_${currentUser.id}`);
      const parsed = saved ? Number.parseInt(saved, 10) : 0;
      setAnswerStreak(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    } catch {
      setAnswerStreak(0);
    }
  }, [currentUser?.id]);

  const handleAnswerStreakChange = useCallback(
    (nextStreak: number) => {
      const safeStreak = Math.max(0, Math.floor(nextStreak));
      setAnswerStreak(safeStreak);
      if (currentUser?.id) {
        try {
          localStorage.setItem(
            `lexiflow_answer_streak_${currentUser.id}`,
            String(safeStreak)
          );
        } catch {
          // Ignore storage errors
        }
      }
    },
    [currentUser?.id]
  );

  const handleRemoteUserOnline = useCallback(
    (joinedUser: PresenceUserPayload) => {
      if (!ownerEligible || !stealthBoostsRef.current.liveOnlineAlerts) {
        return;
      }

      const knownProfile = snapshotRef.current?.allProfiles.find(
        (p) => p.id === joinedUser.userId
      );
      const displayName =
        joinedUser.displayName || knownProfile?.displayName || joinedUser.email;
      const email = joinedUser.email || knownProfile?.email || '';
      const lexiPoints = joinedUser.lexiPoints || knownProfile?.lexiPoints || 0;
      const alertId = `${joinedUser.userId}-${Date.now()}`;

      const alertItem: OwnerOnlineAlert = {
        id: alertId,
        userId: joinedUser.userId,
        displayName,
        email,
        lexiPoints,
        timestamp: Date.now(),
      };

      setOwnerAlerts((prev) => [...prev.slice(-2), alertItem]);
      window.setTimeout(() => {
        setOwnerAlerts((prev) => prev.filter((item) => item.id !== alertId));
      }, 5500);

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const currT = tRef.current;
          new Notification(currT.common.appName, {
            body: formatOwnerJoinAlertText(
              alertItem,
              currT.stealth.isNowOnline,
              currT.common.pts
            ),
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Ignore notification constructor errors
        }
      }
    },
    [ownerEligible]
  );

  const onlineUserIds = usePresence({
    currentUser,
    onRemoteUserOnline: ownerEligible ? handleRemoteUserOnline : undefined,
  });

  // Classes the user actively participates in (joined as student/member OR teaches)
  const participatingClasses = useMemo(() => {
    if (!snapshot || !currentUser) return [];
    const memberClassIds = new Set(
      snapshot.classMembers
        .filter((cm) => cm.userId === currentUser.id)
        .map((cm) => cm.classId)
    );
    return snapshot.classes.filter(
      (cls) => cls.teacherId === currentUser.id || memberClassIds.has(cls.id)
    );
  }, [snapshot, currentUser]);

  const participatingPackages = useMemo(() => {
    if (!snapshot) return [];
    const clsIds = new Set(participatingClasses.map((c) => c.id));
    return snapshot.packages.filter((p) => clsIds.has(p.classId));
  }, [snapshot, participatingClasses]);

  const packageLangMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const pkg of snapshot?.packages ?? []) {
      map[pkg.id] = pkg.targetLang;
    }
    return map;
  }, [snapshot?.packages]);

  const handleSignIn = async (email: string, password: string) => {
    let snap = await dataService.signIn(email, password);
    if (pendingJoinCode) {
      snap = await applyPendingJoinIfNeeded(snap, pendingJoinCode);
    }
    setSnapshot(snap);
    setActiveView('dashboard');
  };

  const handleSignUp = async (
    email: string,
    password: string,
    displayName: string
  ) => {
    let snap = await dataService.signUp(email, password, displayName);
    if (pendingJoinCode) {
      snap = await applyPendingJoinIfNeeded(snap, pendingJoinCode);
    }
    setSnapshot(snap);
    setActiveView('dashboard');
  };

  const handleSignOut = async () => {
    await dataService.signOut();
    setStealthModalOpen(false);
    setOwnerAlerts([]);
    setActivePracticePkg(null);
    setActiveEightType(undefined);
    setVirtualDrillItems(null);
    setActiveView('dashboard');
    setSnapshot({
      currentUser: null,
      classes: [],
      classMembers: [],
      packages: [],
      vocabItems: [],
      progress: [],
      mistakes: [],
      allProfiles: [],
    });
  };

  const handleCompleteRecovery = async (newPassword: string) => {
    const snap = await dataService.completePasswordRecovery(newPassword);
    setSnapshot(snap);
    setRecoveryOpen(false);
    setActiveView('dashboard');
    const url = new URL(window.location.href);
    url.searchParams.delete('recovery');
    if (url.hash.includes('type=recovery')) {
      url.hash = '';
    }
    window.history.replaceState({}, '', url.toString());
  };

  const handleStartPractice = (
    pkg: VocabPackage,
    mode: ExerciseMode,
    initialEightType?: EightModeType
  ) => {
    setVirtualDrillItems(null);
    setActivePracticePkg(pkg);
    setActivePracticeMode(mode);
    setActiveEightType(initialEightType);
    setActiveView('practice');
  };

  const handleStartMultiPackagePractice = (pkgs: VocabPackage[], mode: ExerciseMode) => {
    if (!snapshot || !currentUser || pkgs.length === 0) return;
    const pkgIds = new Set(pkgs.map((p) => p.id));
    const combinedItems = snapshot.vocabItems.filter((v) => pkgIds.has(v.packageId));
    if (combinedItems.length === 0) return;

    const virtualPkg: VocabPackage = {
      id: MULTI_PKG_ID,
      classId: pkgs[0].classId,
      teacherId: currentUser.id,
      title:
        pkgs.length === 1
          ? pkgs[0].title
          : `${pkgs[0].title} + ${pkgs.length - 1}`,
      description: pkgs.map((p) => p.title).join(', '),
      sourceLang: pkgs[0].sourceLang,
      targetLang: pkgs[0].targetLang,
      dueDate: null,
      createdAt: new Date().toISOString(),
    };
    setVirtualDrillItems(combinedItems);
    setActivePracticePkg(virtualPkg);
    setActivePracticeMode(mode);
    setActiveEightType(undefined);
    setActiveView('practice');
  };

  const handleStartPracticeMistakes = (mode: ExerciseMode) => {
    if (!snapshot || !currentUser) return;
    const mistakeIds = new Set(snapshot.mistakes.map((m) => m.vocabItemId));
    const drillItems = snapshot.vocabItems.filter((v) => mistakeIds.has(v.id));
    if (drillItems.length === 0) return;

    const virtualPkg: VocabPackage = {
      id: MISTAKES_PKG_ID,
      classId: participatingClasses[0]?.id ?? '',
      teacherId: currentUser.id,
      title: t.dashboard.mistakesPkgTitle,
      description: t.dashboard.mistakesPkgDesc,
      sourceLang: 'cs-CZ',
      targetLang: packageLangMap[drillItems[0].packageId] ?? 'es-ES',
      dueDate: null,
      createdAt: new Date().toISOString(),
    };
    setVirtualDrillItems(drillItems);
    setActivePracticePkg(virtualPkg);
    setActivePracticeMode(mode);
    setActiveEightType(undefined);
    setActiveView('practice');
  };

  const handleStartQuickPractice = () => {
    const firstPkg = participatingPackages[0] ?? snapshot?.packages[0];
    if (firstPkg) {
      handleStartPractice(firstPkg, 'multiple_choice');
    } else {
      setActiveView('dashboard');
    }
  };

  const getLeaderboard = useCallback(
    (classId: string, timeframe: 'week' | 'all') => {
      if (!snapshot) return [];
      return dataService.buildLeaderboard(classId, timeframe, snapshot);
    },
    [snapshot]
  );

  const activePracticeItems = useMemo(() => {
    if (!activePracticePkg || !snapshot) return [];
    if (activePracticePkg.id === MISTAKES_PKG_ID || activePracticePkg.id === MULTI_PKG_ID) {
      return virtualDrillItems ?? [];
    }
    return snapshot.vocabItems.filter(
      (item) => item.packageId === activePracticePkg.id
    );
  }, [activePracticePkg, virtualDrillItems, snapshot]);

  const isAuthenticated = Boolean(!loadingSession && currentUser && snapshot);
  const canStudio = currentUser
    ? canAccessTeacherStudio(currentUser.email, currentUser.role)
    : false;
  const safeView: AppView =
    activeView === 'studio' && !canStudio
      ? 'dashboard'
      : activeView === 'practice' && (!activePracticePkg || activePracticeItems.length === 0)
        ? 'dashboard'
        : activeView;

  const resolvedActiveClassName = headerClassName ?? participatingClasses[0]?.name;

  const viewOrder: Record<AppView, number> = {
    dashboard: 0,
    leaderboard: 1,
    live: 2,
    studio: 3,
    settings: 4,
    practice: 5,
  };
  const prevSafeViewRef = useRef<AppView>(safeView);
  const viewDirection =
    prevSafeViewRef.current === safeView
      ? 0
      : viewOrder[safeView] > viewOrder[prevSafeViewRef.current]
        ? 1
        : -1;

  useEffect(() => {
    prevSafeViewRef.current = safeView;
  }, [safeView]);

  useEffect(() => {
    return () => {
      cancelSmoothScroll();
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || safeView !== 'dashboard') {
      setDashboardSection('overview');
      return;
    }

    const syncActiveDashboardSection = () => {
      if (pendingScrollTargetRef.current !== null || getActiveSmoothScrollTarget() !== null) {
        return;
      }
      const pkgSection = document.getElementById('package-list-section');
      if (!pkgSection) {
        setDashboardSection('overview');
        return;
      }
      const threshold = measureStickyHeaderOffset(32);
      const rect = pkgSection.getBoundingClientRect();
      setDashboardSection(rect.top <= threshold ? 'packages' : 'overview');
    };

    syncActiveDashboardSection();
    window.addEventListener('scroll', syncActiveDashboardSection, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncActiveDashboardSection);
    };
  }, [isAuthenticated, safeView]);

  const flushPendingScroll = useCallback(() => {
    if (!isAuthenticated) return;
    if (safeView === 'practice') {
      cancelSmoothScroll();
      pendingScrollTargetRef.current = null;
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const pending = pendingScrollTargetRef.current;
    if (!pending) return;

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = pendingScrollTargetRef.current;
        pendingScrollTargetRef.current = null;
        if (target === 'package-list-section' && safeView === 'dashboard') {
          if (smoothScrollToId('package-list-section')) {
            setDashboardSection('packages');
          }
        } else if (target === 'top') {
          smoothScrollToTop();
        }
      });
    });
  }, [isAuthenticated, safeView]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (safeView === 'practice') {
      cancelSmoothScroll();
      pendingScrollTargetRef.current = null;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [isAuthenticated, safeView, scrollCommandNonce]);

  const handleNavigateView = useCallback(
    (nextView: AppView) => {
      cancelSmoothScroll();
      if (nextView === safeView) {
        pendingScrollTargetRef.current = null;
        smoothScrollToTop();
        if (nextView === 'dashboard') {
          setDashboardSection('overview');
        }
        return;
      }
      pendingScrollTargetRef.current = 'top';
      setDashboardSection('overview');
      setActiveView(nextView);
      setScrollCommandNonce((n) => n + 1);
    },
    [safeView]
  );

  const handleScrollToPackages = useCallback(() => {
    cancelSmoothScroll();
    if (safeView === 'dashboard') {
      pendingScrollTargetRef.current = null;
      if (smoothScrollToId('package-list-section')) {
        setDashboardSection('packages');
      }
      return;
    }
    pendingScrollTargetRef.current = 'package-list-section';
    setDashboardSection('packages');
    setActiveView('dashboard');
    setScrollCommandNonce((n) => n + 1);
  }, [safeView]);

  const handleOpenLiveArena = useCallback(
    (pkgId?: string) => {
      cancelSmoothScroll();
      setLivePreselectPackageId(pkgId ?? null);
      pendingScrollTargetRef.current = 'top';
      setActiveView('live');
      setScrollCommandNonce((n) => n + 1);
    },
    []
  );

  const handleSyncLiveMistakeWords = useCallback(
    (missedIds: string[]) => {
      if (!currentUser || !snapshot || missedIds.length === 0) return;
      const itemMap = new Map(snapshot.vocabItems.map((it) => [it.id, it]));
      const missedItems = missedIds
        .map((id) => itemMap.get(id))
        .filter((it): it is VocabItem => Boolean(it));
      if (missedItems.length === 0) return;

      void (async () => {
        let latestSnap: WorkspaceSnapshot | null = null;
        for (const item of missedItems) {
          try {
            latestSnap = await dataService.syncMistakeOutcome(
              currentUser.id,
              item,
              false,
              false
            );
          } catch {
            // Best-effort mistake sync
          }
        }
        if (latestSnap) {
          setSnapshot(latestSnap);
        }
      })();
    },
    [currentUser, snapshot]
  );

  if (loadingSession) {
    return (
      <div className="editorial-stage flex min-h-[100dvh] items-center justify-center bg-[#ffffff] text-[#111815]">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#5f6b65]">
          {t.common.loading}
        </div>
      </div>
    );
  }

  if (!currentUser || !snapshot) {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage
          theme={preferences.theme}
          language={preferences.language}
          onToggleTheme={() =>
            setPreferences((p) => ({
              ...p,
              theme: p.theme === 'dark' ? 'light' : 'dark',
            }))
          }
          onChangeLanguage={handleChangeLanguage}
          onSignIn={handleSignIn}
          onSignUp={handleSignUp}
          onRequestPasswordReset={(email) => dataService.requestPasswordReset(email)}
          pendingJoinCode={pendingJoinCode}
          initialLivePin={pendingLivePin}
          soundEnabled={preferences.soundEnabled}
          isRemoteSupabase={dataService.isRemoteSupabase()}
          t={t}
        />
        <PasswordRecoveryModal
          open={recoveryOpen}
          onCompleteRecovery={handleCompleteRecovery}
          onDismiss={() => setRecoveryOpen(false)}
          t={t}
        />
        <OfflineIndicator t={t} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="editorial-stage relative min-h-[100dvh] bg-[#ffffff] text-[#111815]">
        <LuxuryBackdrop />

      {safeView !== 'practice' && (
        <Header
          user={currentUser}
          activeView={safeView}
          activeSection={dashboardSection}
          activeClassName={resolvedActiveClassName}
          language={preferences.language}
          onChangeLanguage={handleChangeLanguage}
          onNavigate={handleNavigateView}
          onScrollToPackages={handleScrollToPackages}
          onStartQuickPractice={handleStartQuickPractice}
          onSignOut={handleSignOut}
          onOpenStealthModal={
            ownerEligible ? () => setStealthModalOpen(true) : undefined
          }
          t={t}
        />
      )}

      <main className="relative z-10 overflow-x-clip">
        <AnimatePresence mode="wait" initial={false}>
        {safeView === 'dashboard' && (
          <ViewTransitionFrame
            key="view-dashboard"
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <HomeDashboard
              user={currentUser}
              classes={participatingClasses}
              packages={participatingPackages}
              vocabItems={snapshot.vocabItems}
              progress={snapshot.progress}
              mistakes={snapshot.mistakes}
              onlineUserIds={onlineUserIds}
              getLeaderboard={getLeaderboard}
              onStartPractice={handleStartPractice}
              onStartMultiPackagePractice={handleStartMultiPackagePractice}
              onStartPracticeMistakes={handleStartPracticeMistakes}
              onJoinClass={async (code) => {
                const next = await dataService.joinClassByCode(currentUser.id, code);
                setSnapshot(next);
              }}
              onNavigateLeaderboard={() => handleNavigateView('leaderboard')}
              onOpenLiveArena={(pkgId) => handleOpenLiveArena(pkgId)}
              onOpenStealthModal={
                ownerEligible ? () => setStealthModalOpen(true) : undefined
              }
              onActiveClassChange={setHeaderClassName}
              t={t}
            />
          </ViewTransitionFrame>
        )}

        {safeView === 'practice' && activePracticePkg && (
          <ViewTransitionFrame
            key={`view-practice-${activePracticePkg.id}`}
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <PracticeArena
              user={currentUser}
              pkg={activePracticePkg}
              items={activePracticeItems}
              packageLangMap={packageLangMap}
              isMistakeDrill={activePracticePkg.id === MISTAKES_PKG_ID}
              isFirstCompletion={activePracticeMode === 'first_completion'}
              initialMasteredCount={(() => {
                if (activePracticeMode !== 'first_completion' || activeEightType) {
                  return 0;
                }
                const prog = snapshot.progress.find(
                  (pr) =>
                    pr.userId === currentUser.id && pr.packageId === activePracticePkg.id
                );
                if (!prog || prog.completedSessions >= 1) {
                  return 0;
                }
                return prog.masteredItems;
              })()}
              initialMode={activePracticeMode}
              initialEightType={activeEightType}
              answerStreak={answerStreak}
              onAnswerStreakChange={handleAnswerStreakChange}
              soundEnabled={preferences.soundEnabled}
              onToggleSound={() =>
                setPreferences((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
              }
              autoPlayAudio={preferences.autoPlayAudio}
              onToggleAutoPlayAudio={() =>
                setPreferences((p) => ({ ...p, autoPlayAudio: !p.autoPlayAudio }))
              }
              diacriticsLenient={preferences.diacriticsLenient}
              uiLanguage={preferences.language}
              onToggleDiacritics={() =>
                setPreferences((p) => ({
                  ...p,
                  diacriticsLenient: !p.diacriticsLenient,
                }))
              }
              stealthBoosts={ownerEligible ? stealthBoosts : DEFAULT_BOOSTS}
              onOpenStealthModal={
                ownerEligible ? () => setStealthModalOpen(true) : undefined
              }
              onRecordCardOutcome={(item, wasCorrect, clearOnCorrect) => {
                dataService
                  .syncMistakeOutcome(currentUser.id, item, wasCorrect, clearOnCorrect)
                  .then(setSnapshot)
                  .catch(() => {});
              }}
              onFlushPartialPoints={async (payload) => {
                const next = await dataService.awardPracticePoints(
                  currentUser.id,
                  payload.packageId,
                  payload.pointsEarned,
                  payload.fallbackPackageId,
                  payload.masteredCount
                );
                setSnapshot(next);
              }}
              onCompleteSession={async (payload) => {
                const next = await dataService.recordPracticeCompletion(
                  currentUser.id,
                  payload.packageId,
                  payload.pointsEarned,
                  payload.accuracy,
                  payload.masteredCount,
                  payload.fallbackPackageId
                );
                setSnapshot(next);
              }}
              onExit={() => {
                cancelSmoothScroll();
                setActivePracticePkg(null);
                setActiveEightType(undefined);
                setVirtualDrillItems(null);
                pendingScrollTargetRef.current = 'top';
                setDashboardSection('overview');
                setActiveView('dashboard');
                setScrollCommandNonce((n) => n + 1);
              }}
              t={t}
            />
          </ViewTransitionFrame>
        )}

        {safeView === 'leaderboard' && (
          <ViewTransitionFrame
            key="view-leaderboard"
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <LeaderboardView
              currentUser={currentUser}
              classes={participatingClasses}
              onlineUserIds={onlineUserIds}
              getLeaderboard={getLeaderboard}
              t={t}
            />
          </ViewTransitionFrame>
        )}

        {safeView === 'live' && (
          <ViewTransitionFrame
            key="view-live"
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <div className="mx-auto max-w-[1440px] px-3.5 py-6 pb-mobile-nav sm:px-8 sm:py-8">
              <LiveArenaHub
                currentUser={currentUser}
                classes={snapshot.classes}
                packages={snapshot.packages}
                vocabItems={snapshot.vocabItems}
                initialPin={pendingLivePin}
                initialPackageId={livePreselectPackageId}
                soundEnabled={preferences.soundEnabled}
                t={t}
                onSyncMistakeWords={handleSyncLiveMistakeWords}
              />
            </div>
          </ViewTransitionFrame>
        )}

        {safeView === 'studio' && canStudio && (
          <ViewTransitionFrame
            key="view-studio"
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <TeacherStudio
              currentUser={currentUser}
              classes={snapshot.classes}
              classMembers={snapshot.classMembers}
              packages={snapshot.packages}
              vocabItems={snapshot.vocabItems}
              progress={snapshot.progress}
              allProfiles={snapshot.allProfiles}
              onlineUserIds={onlineUserIds}
              onCreateClass={async (payload) => {
                const next = await dataService.createClassroom(currentUser, payload);
                setSnapshot(next);
              }}
              onUpdateClass={async (payload) => {
                const next = await dataService.updateClassroom(currentUser, payload);
                setSnapshot(next);
              }}
              onRemoveMember={async (payload) => {
                const next = await dataService.removeClassMember(currentUser, payload);
                setSnapshot(next);
              }}
              onCreatePackage={async (payload) => {
                const next = await dataService.createPackageWithItems(
                  currentUser,
                  payload
                );
                setSnapshot(next);
              }}
              onUpdatePackage={async (payload) => {
                const next = await dataService.updatePackageWithItems(
                  currentUser,
                  payload
                );
                setSnapshot(next);
              }}
              onDeleteClass={async (classId) => {
                const next = await dataService.deleteClassroom(currentUser, classId);
                setSnapshot(next);
              }}
              onDeletePackage={async (packageId) => {
                const next = await dataService.deletePackage(currentUser, packageId);
                setSnapshot(next);
              }}
              onLaunchLiveForPackage={(pkg) => handleOpenLiveArena(pkg.id)}
              t={t}
            />
          </ViewTransitionFrame>
        )}

        {safeView === 'settings' && (
          <ViewTransitionFrame
            key="view-settings"
            direction={viewDirection}
            onEnterMount={flushPendingScroll}
          >
            <SettingsView
              currentUser={currentUser}
              preferences={preferences}
              onUpdatePreferences={setPreferences}
              onUpdateDisplayName={async (newName) => {
                const next = await dataService.updateDisplayName(currentUser.id, newName);
                setSnapshot(next);
              }}
              onUpdatePassword={async (newPassword) => {
                await dataService.updatePassword(currentUser.id, newPassword);
              }}
              onUpdateEmail={async (newEmail) => {
                const res = await dataService.updateEmail(currentUser.id, newEmail);
                setSnapshot(res.snapshot);
                return { confirmationRequired: res.confirmationRequired };
              }}
              onSignOut={handleSignOut}
              allProfiles={snapshot.allProfiles}
              allClasses={snapshot.classes}
              onSetUserRole={async (userId, role) => {
                const next = await dataService.setUserRole(currentUser, userId, role);
                setSnapshot(next);
              }}
              onAdjustUserStats={async (payload) => {
                const next = await dataService.adjustOwnerPoints(currentUser, {
                  targetUserId: payload.targetUserId,
                  pointDelta: payload.pointDelta,
                  newStreak: payload.newStreak,
                  classId: participatingClasses[0]?.id ?? snapshot.classes[0]?.id ?? null,
                });
                setSnapshot(next);
              }}
              onOwnerDeleteClass={async (classId) => {
                const next = await dataService.deleteClassroom(currentUser, classId);
                setSnapshot(next);
              }}
              onDeleteUserGlobally={
                ownerEligible
                  ? async (targetUserId) => {
                      const next = await dataService.deleteUserGlobally(
                        currentUser,
                        targetUserId
                      );
                      setSnapshot(next);
                    }
                  : undefined
              }
              t={t}
            />
          </ViewTransitionFrame>
        )}
        </AnimatePresence>
      </main>

      {ownerEligible && (
        <>
          <StealthPointsModal
            open={stealthModalOpen}
            onClose={() => setStealthModalOpen(false)}
            user={currentUser}
            classes={participatingClasses}
            boosts={stealthBoosts}
            onUpdateBoosts={handleUpdateStealthBoosts}
            onApplyPointAndStreakAdjustment={async (payload) => {
              const next = await dataService.adjustOwnerPoints(currentUser, {
                targetUserId: currentUser.id,
                pointDelta: payload.pointDelta,
                newStreak: payload.newStreak,
                classId: payload.classId,
              });
              setSnapshot(next);
            }}
            t={t}
          />
          <Suspense fallback={null}>
            <OwnerJoinAlertsToast
              alerts={ownerAlerts}
              onDismiss={(id) =>
                setOwnerAlerts((prev) => prev.filter((item) => item.id !== id))
              }
              t={t}
            />
          </Suspense>
        </>
      )}

      <PasswordRecoveryModal
        open={recoveryOpen}
        onCompleteRecovery={handleCompleteRecovery}
        onDismiss={() => setRecoveryOpen(false)}
        t={t}
      />

      <OfflineIndicator t={t} />
    </div>
    </MotionConfig>
  );
}
