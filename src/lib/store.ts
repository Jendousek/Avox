import type {
  ClassMember,
  Classroom,
  LeaderboardEntry,
  Profile,
  UserMistake,
  UserProgress,
  UserRole,
  VocabItem,
  VocabPackage,
} from '../types';
import { computeStreakUpdate, generateClassCode, isSafeImageUrl } from '../utils/learningEngine';
import { canDeleteUsersGlobally, isOwnerEmail, resolveEffectiveRole } from '../utils/roles';
import { isSupabaseConfigured, supabase } from './supabase';

export interface WorkspaceSnapshot {
  currentUser: Profile | null;
  classes: Classroom[];
  classMembers: ClassMember[];
  packages: VocabPackage[];
  vocabItems: VocabItem[];
  progress: UserProgress[];
  mistakes: UserMistake[];
  allProfiles: Profile[];
}

interface LocalAuthRecord {
  userId: string;
  email: string;
  passwordHash: string;
}

interface LocalStoreState {
  currentUserId: string | null;
  authAccounts: LocalAuthRecord[];
  profiles: Profile[];
  classes: Classroom[];
  classMembers: ClassMember[];
  packages: VocabPackage[];
  vocabItems: VocabItem[];
  progress: UserProgress[];
  mistakes?: UserMistake[];
}

const STORAGE_KEY = 'lexiflow_workspace_v2';

function simpleHash(input: string): string {
  // Deterministic non-empty local demo credential digest
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function buildSeedState(): LocalStoreState {
  const ownerId = 'usr-owner-1';
  const teacherId = 'usr-teacher-1';
  const studentId = 'usr-student-1';
  const student2Id = 'usr-student-2';
  const student3Id = 'usr-student-3';

  const yesterday = yesterdayIso();

  const profiles: Profile[] = [
    {
      id: ownerId,
      email: 'lotkojan8@gmail.com',
      displayName: 'Jan Lotko',
      role: 'owner',
      lexiPoints: 1420,
      weeklyPoints: 340,
      dailyStreak: 6,
      streakFreezes: 1,
      lastPracticeDate: yesterday,
      createdAt: '2026-10-01T09:00:00.000Z',
    },
    {
      id: teacherId,
      email: 'clara.morales@lexiflow.edu',
      displayName: 'Clara Morales',
      role: 'teacher',
      lexiPoints: 1890,
      weeklyPoints: 280,
      dailyStreak: 12,
      streakFreezes: 2,
      lastPracticeDate: yesterday,
      createdAt: '2026-09-15T09:00:00.000Z',
    },
    {
      id: studentId,
      email: 'alex.chen@student.edu',
      displayName: 'Alex Chen',
      role: 'student',
      lexiPoints: 960,
      weeklyPoints: 240,
      dailyStreak: 4,
      streakFreezes: 0,
      lastPracticeDate: yesterday,
      createdAt: '2026-10-10T09:00:00.000Z',
    },
    {
      id: student2Id,
      email: 'maja.lindqvist@student.edu',
      displayName: 'Maja Lindqvist',
      role: 'student',
      lexiPoints: 1560,
      weeklyPoints: 410,
      dailyStreak: 9,
      streakFreezes: 1,
      lastPracticeDate: yesterday,
      createdAt: '2026-10-03T09:00:00.000Z',
    },
    {
      id: student3Id,
      email: 'lucas.weber@student.edu',
      displayName: 'Lucas Weber',
      role: 'student',
      lexiPoints: 740,
      weeklyPoints: 195,
      dailyStreak: 3,
      streakFreezes: 0,
      lastPracticeDate: yesterday,
      createdAt: '2026-10-14T09:00:00.000Z',
    },
  ];

  const authAccounts: LocalAuthRecord[] = [
    { userId: ownerId, email: 'lotkojan8@gmail.com', passwordHash: simpleHash('lexiflow2026') },
    { userId: teacherId, email: 'clara.morales@lexiflow.edu', passwordHash: simpleHash('teacher2026') },
    { userId: studentId, email: 'alex.chen@student.edu', passwordHash: simpleHash('student2026') },
  ];

  const class1Id = 'cls-spanish-b1';
  const class2Id = 'cls-french-a2';

  const classes: Classroom[] = [
    {
      id: class1Id,
      name: 'Trupky',
      languagePair: 'Čeština → Španělština',
      description: 'Konverzační fráze, každodenní slovesa a slovíčka do třídy.',
      joinCode: 'ESP402',
      teacherId: teacherId,
      teacherName: 'Clara Morales',
      visibility: 'private',
      createdAt: '2026-10-01T10:00:00.000Z',
    },
    {
      id: class2Id,
      name: 'Francouzština A2',
      languagePair: 'Čeština → Francouzština',
      description: 'Kavárna, cestování po městě a základní komunikace.',
      joinCode: 'FRA219',
      teacherId: teacherId,
      teacherName: 'Clara Morales',
      visibility: 'private',
      createdAt: '2026-10-05T10:00:00.000Z',
    },
  ];

  const classMembers: ClassMember[] = [
    { id: 'cm-1', classId: class1Id, userId: ownerId, classPoints: 1120, weeklyClassPoints: 340, joinedAt: '2026-10-02T00:00:00.000Z' },
    { id: 'cm-2', classId: class1Id, userId: teacherId, classPoints: 1340, weeklyClassPoints: 280, joinedAt: '2026-10-01T00:00:00.000Z' },
    { id: 'cm-3', classId: class1Id, userId: studentId, classPoints: 960, weeklyClassPoints: 240, joinedAt: '2026-10-10T00:00:00.000Z' },
    { id: 'cm-4', classId: class1Id, userId: student2Id, classPoints: 1560, weeklyClassPoints: 410, joinedAt: '2026-10-03T00:00:00.000Z' },
    { id: 'cm-5', classId: class1Id, userId: student3Id, classPoints: 740, weeklyClassPoints: 195, joinedAt: '2026-10-14T00:00:00.000Z' },
    { id: 'cm-6', classId: class2Id, userId: ownerId, classPoints: 300, weeklyClassPoints: 110, joinedAt: '2026-10-06T00:00:00.000Z' },
    { id: 'cm-7', classId: class2Id, userId: studentId, classPoints: 210, weeklyClassPoints: 90, joinedAt: '2026-10-11T00:00:00.000Z' },
    { id: 'cm-8', classId: class2Id, userId: student2Id, classPoints: 490, weeklyClassPoints: 180, joinedAt: '2026-10-06T00:00:00.000Z' },
  ];

  const pkg1Id = 'pkg-es-cafe';
  const pkg2Id = 'pkg-es-work';
  const pkg3Id = 'pkg-fr-city';
  const pkg4Id = 'pkg-es-basics';

  const packages: VocabPackage[] = [
    {
      id: pkg1Id,
      classId: class1Id,
      teacherId,
      title: 'Kavárna a restaurace',
      description: 'Objednávání, zdvořilé fráze a slovíčka u stolu.',
      sourceLang: 'cs-CZ',
      targetLang: 'es-ES',
      dueDate: '2026-11-28',
      createdAt: '2026-10-12T08:00:00.000Z',
    },
    {
      id: pkg2Id,
      classId: class1Id,
      teacherId,
      title: 'Každodenní slovesa',
      description: 'Nejčastější slovesa pro popis dne a práce.',
      sourceLang: 'cs-CZ',
      targetLang: 'es-ES',
      dueDate: '2026-12-03',
      createdAt: '2026-10-18T08:00:00.000Z',
    },
    {
      id: pkg4Id,
      classId: class1Id,
      teacherId,
      title: 'Základy: Dům a město',
      description: 'Podstatná jména pro každodenní orientaci.',
      sourceLang: 'cs-CZ',
      targetLang: 'es-ES',
      dueDate: null,
      createdAt: '2026-10-19T08:00:00.000Z',
    },
    {
      id: pkg3Id,
      classId: class2Id,
      teacherId,
      title: 'Cestování po Paříži',
      description: 'Orientace na nádraží, jízdenky a směry.',
      sourceLang: 'cs-CZ',
      targetLang: 'fr-FR',
      dueDate: '2026-11-30',
      createdAt: '2026-10-20T08:00:00.000Z',
    },
  ];

  const vocabItems: VocabItem[] = [
    { id: 'v-1', packageId: pkg1Id, term: 'el café', translation: 'káva', exampleSentence: 'Siempre tomo el café por la mañana.', position: 0 },
    { id: 'v-2', packageId: pkg1Id, term: 'la cuenta', translation: 'účet', exampleSentence: 'Disculpe, ¿nos trae la cuenta, por favor?', position: 1 },
    { id: 'v-3', packageId: pkg1Id, term: 'agua con gas', translation: 'perlivá voda', exampleSentence: 'Prefiero agua con gas y limón.', position: 2 },
    { id: 'v-4', packageId: pkg1Id, term: 'el pan fresco', translation: 'čerstvý chléb', exampleSentence: 'La panadería tiene el pan fresco cada hora.', position: 3 },
    { id: 'v-5', packageId: pkg1Id, term: 'la mesa', translation: 'stůl', exampleSentence: 'Reservamos la mesa junto a la ventana.', position: 4 },
    { id: 'v-6', packageId: pkg1Id, term: 'el menú', translation: 'jídelní lístek', exampleSentence: 'El menú del día incluye postre y bebida.', position: 5 },

    { id: 'v-7', packageId: pkg2Id, term: 'llegar temprano', translation: 'přijít brzy', exampleSentence: 'Intento llegar temprano a la oficina.', position: 0 },
    { id: 'v-8', packageId: pkg2Id, term: 'recordar', translation: 'pamatovat si', exampleSentence: 'Es difícil recordar todas las fechas.', position: 1 },
    { id: 'v-9', packageId: pkg2Id, term: 'compartir notas', translation: 'sdílet poznámky', exampleSentence: 'Vamos a compartir notas después de clase.', position: 2 },
    { id: 'v-10', packageId: pkg2Id, term: 'tomar un descanso', translation: 'udělat si přestávku', exampleSentence: 'Necesitamos tomar un descanso de diez minutos.', position: 3 },
    { id: 'v-11', packageId: pkg2Id, term: 'explicar', translation: 'vysvětlit', exampleSentence: 'El profesor suele explicar claramente.', position: 4 },
    { id: 'v-12', packageId: pkg2Id, term: 'preparar', translation: 'připravit', exampleSentence: 'Voy a preparar la presentación hoy.', position: 5 },

    { id: 'v-17', packageId: pkg4Id, term: 'la moneda', translation: 'mince', exampleSentence: 'Tengo una moneda antigua en el bolsillo.', position: 0 },
    { id: 'v-18', packageId: pkg4Id, term: 'la casa', translation: 'dům', exampleSentence: 'La casa tiene un jardín grande.', position: 1 },
    { id: 'v-19', packageId: pkg4Id, term: 'el libro', translation: 'kniha', exampleSentence: 'Leo el libro cada noche.', position: 2 },
    { id: 'v-20', packageId: pkg4Id, term: 'el país', translation: 'země, stát', exampleSentence: 'España es un país muy bonito.', position: 3 },
    { id: 'v-21', packageId: pkg4Id, term: 'el sol', translation: 'slunce', exampleSentence: 'Hoy brilla el sol.', position: 4 },
    { id: 'v-22', packageId: pkg4Id, term: 'la luna', translation: 'měsíc', exampleSentence: 'La luna se ve clara esta noche.', position: 5 },

    { id: 'v-13', packageId: pkg3Id, term: 'le billet de train', translation: 'jízdenka na vlak', exampleSentence: 'J’ai acheté le billet de train en ligne.', position: 0 },
    { id: 'v-14', packageId: pkg3Id, term: 'tourner à gauche', translation: 'zahnout doleva', exampleSentence: 'Il faut tourner à gauche après le pont.', position: 1 },
    { id: 'v-15', packageId: pkg3Id, term: 'le prochain arrêt', translation: 'příští zastávka', exampleSentence: 'Nous descendons au prochain arrêt.', position: 2 },
    { id: 'v-16', packageId: pkg3Id, term: 'le plan de la ville', translation: 'mapa města', exampleSentence: 'Regardons le plan de la ville.', position: 3 },
  ];

  const progress: UserProgress[] = [
    { id: 'pr-1', userId: studentId, packageId: pkg1Id, completedSessions: 2, masteredItems: 50, bestAccuracy: 92, lastPracticedAt: yesterday + 'T14:00:00.000Z' },
    { id: 'pr-3', userId: studentId, packageId: pkg2Id, completedSessions: 0, masteredItems: 12, bestAccuracy: 68, lastPracticedAt: yesterday + 'T15:00:00.000Z' },
    { id: 'pr-2', userId: ownerId, packageId: pkg1Id, completedSessions: 4, masteredItems: 50, bestAccuracy: 96, lastPracticedAt: yesterday + 'T16:30:00.000Z' },
  ];

  return {
    currentUserId: null,
    authAccounts,
    profiles,
    classes,
    classMembers,
    packages,
    vocabItems,
    progress,
    mistakes: [],
  };
}

function readLocalState(): LocalStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as LocalStoreState;
  } catch {
    return buildSeedState();
  }
}

function writeLocalState(state: LocalStoreState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function mapSupabaseProfile(row: Record<string, unknown>): Profile {
  const email = String(row.email ?? '');
  return {
    id: String(row.id),
    email,
    displayName: String(row.display_name ?? email.split('@')[0]),
    role: resolveEffectiveRole(email, (row.role as UserRole) ?? 'student'),
    lexiPoints: Number(row.lexi_points ?? 0),
    weeklyPoints: Number(row.weekly_points ?? 0),
    dailyStreak: Number(row.daily_streak ?? 0),
    streakFreezes: Number(row.streak_freezes ?? 0),
    lastPracticeDate: row.last_practice_date ? String(row.last_practice_date) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export const dataService = {
  isRemoteSupabase(): boolean {
    return isSupabaseConfigured && supabase !== null;
  },

  async restoreSession(): Promise<WorkspaceSnapshot> {
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session?.user) {
        return {
          currentUser: null,
          classes: [],
          classMembers: [],
          packages: [],
          vocabItems: [],
          progress: [],
          mistakes: [],
          allProfiles: [],
        };
      }
      return this.fetchRemoteSnapshot(sessionData.session.user.id);
    }

    const state = readLocalState();
    const currentUser = state.profiles.find((p) => p.id === state.currentUserId) ?? null;
    return this.filterSnapshotForUser(state, currentUser);
  },

  filterSnapshotForUser(state: LocalStoreState, currentUser: Profile | null): WorkspaceSnapshot {
    if (!currentUser) {
      return {
        currentUser: null,
        classes: [],
        classMembers: [],
        packages: [],
        vocabItems: [],
        progress: [],
        mistakes: [],
        allProfiles: [],
      };
    }

    const effectiveRole = resolveEffectiveRole(currentUser.email, currentUser.role);
    const normalizedUser = { ...currentUser, role: effectiveRole };
    const isOwner = isOwnerEmail(normalizedUser.email);

    const accessibleClasses = state.classes.filter((cls) => {
      if (isOwner) return true;
      if (cls.teacherId === normalizedUser.id) return true;
      return state.classMembers.some(
        (cm) => cm.classId === cls.id && cm.userId === normalizedUser.id
      );
    });

    const accessibleClassIds = new Set(accessibleClasses.map((c) => c.id));
    const accessibleMembers = state.classMembers.filter((cm) =>
      accessibleClassIds.has(cm.classId)
    );
    const accessiblePackages = state.packages.filter((p) =>
      accessibleClassIds.has(p.classId)
    );
    const accessiblePkgIds = new Set(accessiblePackages.map((p) => p.id));
    const accessibleItems = state.vocabItems.filter((item) =>
      accessiblePkgIds.has(item.packageId)
    );
    const accessibleProgress = state.progress.filter((pr) =>
      isOwner || pr.userId === normalizedUser.id || accessiblePkgIds.has(pr.packageId)
    );

    const visibleProfiles = state.profiles.map((p) => ({
      ...p,
      role: resolveEffectiveRole(p.email, p.role),
    }));

    const accessibleMistakes = (state.mistakes ?? []).filter(
      (m) => m.userId === normalizedUser.id
    );

    return {
      currentUser: normalizedUser,
      classes: accessibleClasses,
      classMembers: accessibleMembers,
      packages: accessiblePackages,
      vocabItems: accessibleItems,
      progress: accessibleProgress,
      mistakes: accessibleMistakes,
      allProfiles: isOwner
        ? visibleProfiles
        : visibleProfiles.filter((p) =>
            p.id === normalizedUser.id ||
            accessibleMembers.some((cm) => cm.userId === p.id)
          ),
    };
  },

  async fetchRemoteSnapshot(userId: string): Promise<WorkspaceSnapshot> {
    if (!supabase) throw new Error('Supabase not configured');
    const [
      { data: profileRow, error: profErr },
      { data: classRows },
      { data: memberRows },
      { data: pkgRows },
      { data: itemRows },
      { data: progRows },
      { data: allProfileRows },
      { data: mistakeRows },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase.from('classes').select('*').order('created_at', { ascending: false }),
      supabase.from('class_members').select('*'),
      supabase.from('packages').select('*').order('created_at', { ascending: false }),
      supabase.from('vocabulary_items').select('*').order('position', { ascending: true }),
      supabase.from('user_progress').select('*'),
      supabase.from('profiles').select('*'),
      supabase.from('user_mistakes').select('*').eq('user_id', userId),
    ]);

    if (profErr || !profileRow) {
      throw new Error(profErr?.message ?? 'Unable to load profile');
    }

    const currentUser = mapSupabaseProfile(profileRow as Record<string, unknown>);
    const allProfiles = (allProfileRows ?? []).map((r) =>
      mapSupabaseProfile(r as Record<string, unknown>)
    );
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const classes: Classroom[] = (classRows ?? []).map((c: Record<string, unknown>) => ({
      id: String(c.id),
      name: String(c.name),
      languagePair: String(c.language_pair ?? 'English -> Spanish'),
      description: String(c.description ?? ''),
      joinCode: String(c.join_code),
      teacherId: String(c.teacher_id),
      teacherName: profileMap.get(String(c.teacher_id))?.displayName ?? 'Instructor',
      visibility: c.visibility === 'public' ? 'public' : 'private',
      createdAt: String(c.created_at),
    }));

    const classMembers: ClassMember[] = (memberRows ?? []).map((m: Record<string, unknown>) => ({
      id: String(m.id),
      classId: String(m.class_id),
      userId: String(m.user_id),
      classPoints: Number(m.class_points ?? 0),
      weeklyClassPoints: Number(m.weekly_class_points ?? 0),
      joinedAt: String(m.joined_at),
    }));

    const packages: VocabPackage[] = (pkgRows ?? []).map((p: Record<string, unknown>) => ({
      id: String(p.id),
      classId: String(p.class_id),
      teacherId: String(p.teacher_id),
      title: String(p.title),
      description: String(p.description ?? ''),
      sourceLang: String(p.source_lang ?? 'en-US'),
      targetLang: String(p.target_lang ?? 'es-ES'),
      dueDate: p.due_date ? String(p.due_date) : null,
      createdAt: String(p.created_at),
    }));

    const vocabItems: VocabItem[] = (itemRows ?? []).map((i: Record<string, unknown>) => ({
      id: String(i.id),
      packageId: String(i.package_id),
      term: String(i.term),
      translation: String(i.translation),
      exampleSentence: String(i.example_sentence ?? ''),
      imageUrl: typeof i.image_url === 'string' && isSafeImageUrl(i.image_url) ? i.image_url.trim() : null,
      position: Number(i.position ?? 0),
    }));

    const progress: UserProgress[] = (progRows ?? []).map((pr: Record<string, unknown>) => ({
      id: String(pr.id),
      userId: String(pr.user_id),
      packageId: String(pr.package_id),
      completedSessions: Number(pr.completed_sessions ?? 0),
      masteredItems: Number(pr.mastered_items ?? 0),
      bestAccuracy: Number(pr.best_accuracy ?? 0),
      lastPracticedAt: String(pr.last_practiced_at),
    }));

    const mistakes: UserMistake[] = (mistakeRows ?? []).map((mk: Record<string, unknown>) => ({
      id: String(mk.id),
      userId: String(mk.user_id),
      vocabItemId: String(mk.vocab_item_id),
      packageId: String(mk.package_id),
      missCount: Number(mk.miss_count ?? 1),
      lastMissedAt: String(mk.last_missed_at),
    }));

    return {
      currentUser,
      classes,
      classMembers,
      packages,
      vocabItems,
      progress,
      mistakes,
      allProfiles,
    };
  },

  async signIn(email: string, password: string): Promise<WorkspaceSnapshot> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Email and password are required.');
    }

    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Invalid credentials');
      }
      return this.fetchRemoteSnapshot(data.user.id);
    }

    const state = readLocalState();
    const acct = state.authAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (!acct || acct.passwordHash !== simpleHash(password)) {
      throw new Error('Invalid email or password.');
    }
    state.currentUserId = acct.userId;
    writeLocalState(state);
    const user = state.profiles.find((p) => p.id === acct.userId) ?? null;
    return this.filterSnapshotForUser(state, user);
  },

  async signUp(
    email: string,
    password: string,
    displayName: string
  ): Promise<WorkspaceSnapshot> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim() || cleanEmail.split('@')[0];
    if (!cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { display_name: cleanName },
        },
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Could not create account');
      }
      return this.fetchRemoteSnapshot(data.user.id);
    }

    const state = readLocalState();
    if (state.authAccounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
      throw new Error('An account with this email already exists.');
    }

    const newId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const role: UserRole = isOwnerEmail(cleanEmail) ? 'owner' : 'student';
    const newProfile: Profile = {
      id: newId,
      email: cleanEmail,
      displayName: cleanName,
      role,
      lexiPoints: 0,
      weeklyPoints: 0,
      dailyStreak: 0,
      streakFreezes: 0,
      lastPracticeDate: null,
      createdAt: new Date().toISOString(),
    };

    state.authAccounts.push({
      userId: newId,
      email: cleanEmail,
      passwordHash: simpleHash(password),
    });
    state.profiles.push(newProfile);

    // Auto-enroll new user in starter Spanish Essentials B1 so they can practice immediately
    const starterClass = state.classes[0];
    if (starterClass) {
      state.classMembers.push({
        id: `cm-${Date.now()}`,
        classId: starterClass.id,
        userId: newId,
        classPoints: 0,
        weeklyClassPoints: 0,
        joinedAt: new Date().toISOString(),
      });
    }

    state.currentUserId = newId;
    writeLocalState(state);
    return this.filterSnapshotForUser(state, newProfile);
  },

  async signOut(): Promise<void> {
    if (supabase) {
      await supabase.auth.signOut();
      return;
    }
    const state = readLocalState();
    state.currentUserId = null;
    writeLocalState(state);
  },

  async requestPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    if (supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });
      if (error) throw new Error(error.message);
      return;
    }

    // Local fallback: simulate verification silently without leaking account existence
    return;
  },

  async updateDisplayName(userId: string, newDisplayName: string): Promise<WorkspaceSnapshot> {
    const cleanName = newDisplayName.trim();
    if (!cleanName) {
      throw new Error('Display name cannot be empty.');
    }

    if (supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: cleanName, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (error) throw new Error(error.message);
      await supabase.auth.updateUser({ data: { display_name: cleanName } }).catch(() => {});
      return this.fetchRemoteSnapshot(userId);
    }

    const state = readLocalState();
    const idx = state.profiles.findIndex((p) => p.id === userId);
    if (idx === -1) throw new Error('User not found.');
    state.profiles[idx] = { ...state.profiles[idx], displayName: cleanName };
    writeLocalState(state);
    return this.filterSnapshotForUser(state, state.profiles[idx]);
  },

  async updatePassword(userId: string, newPassword: string): Promise<void> {
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      return;
    }

    const state = readLocalState();
    const acctIdx = state.authAccounts.findIndex((a) => a.userId === userId);
    if (acctIdx === -1) throw new Error('Account credentials not found.');
    state.authAccounts[acctIdx] = {
      ...state.authAccounts[acctIdx],
      passwordHash: simpleHash(newPassword),
    };
    writeLocalState(state);
  },

  async completePasswordRecovery(newPassword: string): Promise<WorkspaceSnapshot> {
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (supabase) {
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Unable to update password.');
      }
      return this.fetchRemoteSnapshot(data.user.id);
    }

    const state = readLocalState();
    const targetId = state.currentUserId ?? state.profiles[0]?.id;
    if (!targetId) throw new Error('No active user to recover.');
    const acctIdx = state.authAccounts.findIndex((a) => a.userId === targetId);
    if (acctIdx >= 0) {
      state.authAccounts[acctIdx] = {
        ...state.authAccounts[acctIdx],
        passwordHash: simpleHash(newPassword),
      };
    }
    state.currentUserId = targetId;
    writeLocalState(state);
    const user = state.profiles.find((p) => p.id === targetId) ?? null;
    return this.filterSnapshotForUser(state, user);
  },

  async updateEmail(
    userId: string,
    newEmail: string
  ): Promise<{ snapshot: WorkspaceSnapshot; confirmationRequired: boolean }> {
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    if (supabase) {
      const { error } = await supabase.auth.updateUser({ email: cleanEmail });
      if (error) throw new Error(error.message);
      const snapshot = await this.fetchRemoteSnapshot(userId);
      return { snapshot, confirmationRequired: true };
    }

    const state = readLocalState();
    const profileIdx = state.profiles.findIndex((p) => p.id === userId);
    if (profileIdx === -1) throw new Error('User not found.');
    const duplicate = state.profiles.some(
      (p) => p.id !== userId && p.email.toLowerCase() === cleanEmail
    );
    if (duplicate) {
      throw new Error('An account with this email already exists.');
    }

    const prevProfile = state.profiles[profileIdx];
    const nextRole: UserRole = isOwnerEmail(cleanEmail)
      ? 'owner'
      : prevProfile.role === 'owner'
        ? 'student'
        : prevProfile.role;

    state.profiles[profileIdx] = {
      ...prevProfile,
      email: cleanEmail,
      role: nextRole,
    };

    const acctIdx = state.authAccounts.findIndex((a) => a.userId === userId);
    if (acctIdx >= 0) {
      state.authAccounts[acctIdx] = {
        ...state.authAccounts[acctIdx],
        email: cleanEmail,
      };
    }

    writeLocalState(state);
    return {
      snapshot: this.filterSnapshotForUser(state, state.profiles[profileIdx]),
      confirmationRequired: false,
    };
  },

  async joinClassByCode(userId: string, code: string): Promise<WorkspaceSnapshot> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) throw new Error('Enter a 6-character class code.');

    if (supabase) {
      const { error } = await supabase.rpc('join_class_by_code', {
        code_input: cleanCode,
      });
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(userId);
    }

    const state = readLocalState();
    const cls = state.classes.find((c) => c.joinCode.toUpperCase() === cleanCode);
    if (!cls) throw new Error('No classroom found with that code.');

    const exists = state.classMembers.some(
      (cm) => cm.classId === cls.id && cm.userId === userId
    );
    if (!exists) {
      state.classMembers.push({
        id: `cm-${Date.now()}`,
        classId: cls.id,
        userId,
        classPoints: 0,
        weeklyClassPoints: 0,
        joinedAt: new Date().toISOString(),
      });
      writeLocalState(state);
    }
    const user = state.profiles.find((p) => p.id === userId) ?? null;
    return this.filterSnapshotForUser(state, user);
  },

  async recordPracticeCompletion(
    userId: string,
    packageId: string,
    pointsEarned: number,
    accuracy: number,
    masteredCount: number,
    fallbackPackageId?: string
  ): Promise<WorkspaceSnapshot> {
    if (supabase) {
      const targetPkgId =
        packageId === '__mistakes__' || packageId === '__multi__'
          ? fallbackPackageId
          : packageId;
      if (!targetPkgId) {
        return this.fetchRemoteSnapshot(userId);
      }
      const { error } = await supabase.rpc('record_practice_session', {
        p_package_id: targetPkgId,
        p_points_earned: pointsEarned,
        p_accuracy: accuracy,
        p_mastered_count: masteredCount,
      });
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(userId);
    }

    const state = readLocalState();
    const profileIdx = state.profiles.findIndex((p) => p.id === userId);
    if (profileIdx === -1) throw new Error('User not found');

    const isVirtualPkg = packageId === '__mistakes__' || packageId === '__multi__';
    const resolvedLocalPkgId = isVirtualPkg ? fallbackPackageId : packageId;
    const pkg = resolvedLocalPkgId
      ? state.packages.find((p) => p.id === resolvedLocalPkgId) ?? null
      : null;
    if (!isVirtualPkg && !pkg) throw new Error('Package not found');

    const profile = state.profiles[profileIdx];
    const streakUpdate = computeStreakUpdate(
      profile.dailyStreak,
      profile.streakFreezes,
      profile.lastPracticeDate,
      todayIso()
    );

    state.profiles[profileIdx] = {
      ...profile,
      lexiPoints: Math.max(0, profile.lexiPoints + pointsEarned),
      weeklyPoints: Math.max(0, profile.weeklyPoints + pointsEarned),
      dailyStreak: streakUpdate.dailyStreak,
      streakFreezes: streakUpdate.streakFreezes,
      lastPracticeDate: streakUpdate.lastPracticeDate,
    };

    if (pkg) {
      const cmIdx = state.classMembers.findIndex(
        (cm) => cm.classId === pkg.classId && cm.userId === userId
      );
      if (cmIdx >= 0) {
        state.classMembers[cmIdx] = {
          ...state.classMembers[cmIdx],
          classPoints: Math.max(0, state.classMembers[cmIdx].classPoints + pointsEarned),
          weeklyClassPoints: Math.max(
            0,
            state.classMembers[cmIdx].weeklyClassPoints + pointsEarned
          ),
        };
      } else {
        state.classMembers.push({
          id: `cm-${Date.now()}`,
          classId: pkg.classId,
          userId,
          classPoints: Math.max(0, pointsEarned),
          weeklyClassPoints: Math.max(0, pointsEarned),
          joinedAt: new Date().toISOString(),
        });
      }

      const progIdx = state.progress.findIndex(
        (pr) => pr.userId === userId && pr.packageId === packageId
      );
      if (progIdx >= 0) {
        const prev = state.progress[progIdx];
        state.progress[progIdx] = {
          ...prev,
          completedSessions: prev.completedSessions + 1,
          masteredItems: Math.max(prev.masteredItems, masteredCount),
          bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
          lastPracticedAt: new Date().toISOString(),
        };
      } else {
        state.progress.push({
          id: `pr-${Date.now()}`,
          userId,
          packageId,
          completedSessions: 1,
          masteredItems: masteredCount,
          bestAccuracy: accuracy,
          lastPracticedAt: new Date().toISOString(),
        });
      }
    }

    writeLocalState(state);
    return this.filterSnapshotForUser(state, state.profiles[profileIdx]);
  },

  async awardPracticePoints(
    userId: string,
    packageId: string,
    pointsEarned: number,
    fallbackPackageId?: string,
    masteredCount: number = 0
  ): Promise<WorkspaceSnapshot> {
    const safePoints = Math.max(0, Math.round(pointsEarned));
    const safeMastered = Math.max(0, Math.round(masteredCount));
    if (safePoints <= 0 && safeMastered <= 0) {
      return this.restoreSession();
    }

    const isVirtualPkg = packageId === '__mistakes__' || packageId === '__multi__';

    if (supabase) {
      const targetPkgId = isVirtualPkg ? fallbackPackageId : packageId;
      if (!targetPkgId) {
        return this.fetchRemoteSnapshot(userId);
      }
      if (safePoints > 0) {
        const { error } = await supabase.rpc('award_practice_points', {
          p_package_id: targetPkgId,
          p_points_earned: safePoints,
        });
        if (error) {
          throw new Error(error.message);
        }
      }
      if (!isVirtualPkg && safeMastered > 0) {
        const { data: existingProg } = await supabase
          .from('user_progress')
          .select('completed_sessions, mastered_items, best_accuracy')
          .eq('user_id', userId)
          .eq('package_id', targetPkgId)
          .maybeSingle();

        const nextMastered = Math.max(
          Number(existingProg?.mastered_items ?? 0),
          safeMastered
        );
        await supabase.from('user_progress').upsert(
          {
            user_id: userId,
            package_id: targetPkgId,
            completed_sessions: Number(existingProg?.completed_sessions ?? 0),
            mastered_items: nextMastered,
            best_accuracy: Number(existingProg?.best_accuracy ?? 0),
            last_practiced_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,package_id' }
        );
      }
      return this.fetchRemoteSnapshot(userId);
    }

    const state = readLocalState();
    const profileIdx = state.profiles.findIndex((p) => p.id === userId);
    if (profileIdx === -1) throw new Error('User not found');

    const resolvedPkgId = isVirtualPkg ? fallbackPackageId : packageId;
    const pkg = resolvedPkgId
      ? state.packages.find((p) => p.id === resolvedPkgId) ?? null
      : null;

    if (safePoints > 0) {
      const profile = state.profiles[profileIdx];
      state.profiles[profileIdx] = {
        ...profile,
        lexiPoints: Math.max(0, profile.lexiPoints + safePoints),
        weeklyPoints: Math.max(0, profile.weeklyPoints + safePoints),
      };

      if (pkg) {
        const cmIdx = state.classMembers.findIndex(
          (cm) => cm.classId === pkg.classId && cm.userId === userId
        );
        if (cmIdx >= 0) {
          state.classMembers[cmIdx] = {
            ...state.classMembers[cmIdx],
            classPoints: Math.max(0, state.classMembers[cmIdx].classPoints + safePoints),
            weeklyClassPoints: Math.max(
              0,
              state.classMembers[cmIdx].weeklyClassPoints + safePoints
            ),
          };
        } else {
          state.classMembers.push({
            id: `cm-${Date.now()}`,
            classId: pkg.classId,
            userId,
            classPoints: Math.max(0, safePoints),
            weeklyClassPoints: Math.max(0, safePoints),
            joinedAt: new Date().toISOString(),
          });
        }
      }
    }

    if (!isVirtualPkg && pkg && safeMastered > 0) {
      const progIdx = state.progress.findIndex(
        (pr) => pr.userId === userId && pr.packageId === pkg.id
      );
      if (progIdx >= 0) {
        const prev = state.progress[progIdx];
        state.progress[progIdx] = {
          ...prev,
          masteredItems: Math.max(prev.masteredItems, safeMastered),
          lastPracticedAt: new Date().toISOString(),
        };
      } else {
        state.progress.push({
          id: `pr-${Date.now()}`,
          userId,
          packageId: pkg.id,
          completedSessions: 0,
          masteredItems: safeMastered,
          bestAccuracy: 0,
          lastPracticedAt: new Date().toISOString(),
        });
      }
    }

    writeLocalState(state);
    return this.filterSnapshotForUser(state, state.profiles[profileIdx]);
  },

  async syncMistakeOutcome(
    userId: string,
    item: VocabItem,
    wasCorrect: boolean,
    clearOnCorrect: boolean = false
  ): Promise<WorkspaceSnapshot> {
    if (supabase) {
      if (!wasCorrect) {
        const { data: existing } = await supabase
          .from('user_mistakes')
          .select('id, miss_count')
          .eq('user_id', userId)
          .eq('vocab_item_id', item.id)
          .maybeSingle();
        if (existing) {
          await supabase
            .from('user_mistakes')
            .update({
              miss_count: Number(existing.miss_count ?? 1) + 1,
              last_missed_at: new Date().toISOString(),
            })
            .eq('id', existing.id);
        } else {
          await supabase.from('user_mistakes').insert({
            user_id: userId,
            vocab_item_id: item.id,
            package_id: item.packageId,
            miss_count: 1,
            last_missed_at: new Date().toISOString(),
          });
        }
      } else if (clearOnCorrect) {
        await supabase
          .from('user_mistakes')
          .delete()
          .eq('user_id', userId)
          .eq('vocab_item_id', item.id);
      }
      return this.fetchRemoteSnapshot(userId);
    }

    const state = readLocalState();
    const mistakes = state.mistakes ?? [];
    const idx = mistakes.findIndex(
      (m) => m.userId === userId && m.vocabItemId === item.id
    );

    if (!wasCorrect) {
      if (idx >= 0) {
        mistakes[idx] = {
          ...mistakes[idx],
          missCount: mistakes[idx].missCount + 1,
          lastMissedAt: new Date().toISOString(),
        };
      } else {
        mistakes.push({
          id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId,
          vocabItemId: item.id,
          packageId: item.packageId,
          missCount: 1,
          lastMissedAt: new Date().toISOString(),
        });
      }
    } else if (clearOnCorrect && idx >= 0) {
      mistakes.splice(idx, 1);
    }

    state.mistakes = mistakes;
    writeLocalState(state);
    const user = state.profiles.find((p) => p.id === userId) ?? null;
    return this.filterSnapshotForUser(state, user);
  },

  async createClassroom(
    actor: Profile,
    payload: { name: string; languagePair: string; description: string }
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email) && actor.role !== 'teacher') {
      throw new Error('Only Teachers or Owners can create classrooms.');
    }

    const joinCode = generateClassCode();
    if (supabase) {
      const { data: created, error } = await supabase
        .from('classes')
        .insert({
          name: payload.name.trim(),
          language_pair: payload.languagePair.trim(),
          description: payload.description.trim(),
          join_code: joinCode,
          teacher_id: actor.id,
        })
        .select()
        .single();
      if (error || !created) throw new Error(error?.message ?? 'Failed to create class');

      await supabase.from('class_members').insert({
        class_id: created.id,
        user_id: actor.id,
      });
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const newClassId = `cls-${Date.now()}`;
    state.classes.unshift({
      id: newClassId,
      name: payload.name.trim(),
      languagePair: payload.languagePair.trim() || 'English -> Spanish',
      description: payload.description.trim(),
      joinCode,
      teacherId: actor.id,
      teacherName: actor.displayName,
      visibility: 'private',
      createdAt: new Date().toISOString(),
    });
    state.classMembers.push({
      id: `cm-${Date.now()}`,
      classId: newClassId,
      userId: actor.id,
      classPoints: 0,
      weeklyClassPoints: 0,
      joinedAt: new Date().toISOString(),
    });
    writeLocalState(state);
    return this.filterSnapshotForUser(state, actor);
  },

  async createPackageWithItems(
    actor: Profile,
    payload: {
      classId: string;
      title: string;
      description: string;
      sourceLang: string;
      targetLang: string;
      dueDate: string | null;
      items: Array<{ term: string; translation: string; exampleSentence: string; imageUrl?: string | null }>;
    }
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email) && actor.role !== 'teacher') {
      throw new Error('Only Teachers or Owners can create vocabulary packages.');
    }
    if (payload.items.length === 0) {
      throw new Error('Add at least one vocabulary pair.');
    }

    if (supabase) {
      const { data: pkg, error: pkgErr } = await supabase
        .from('packages')
        .insert({
          class_id: payload.classId,
          teacher_id: actor.id,
          title: payload.title.trim(),
          description: payload.description.trim(),
          source_lang: payload.sourceLang,
          target_lang: payload.targetLang,
          due_date: payload.dueDate || null,
        })
        .select()
        .single();
      if (pkgErr || !pkg) throw new Error(pkgErr?.message ?? 'Failed to create package');

      const rows = payload.items.map((item, idx) => ({
        package_id: pkg.id,
        term: item.term,
        translation: item.translation,
        example_sentence: item.exampleSentence,
        image_url: isSafeImageUrl(item.imageUrl) ? item.imageUrl!.trim() : null,
        position: idx,
      }));
      const { error: itemsErr } = await supabase.from('vocabulary_items').insert(rows);
      if (itemsErr) {
        if (itemsErr.message.toLowerCase().includes('image_url')) {
          const fallbackRows = rows.map(({ image_url: _omit, ...rest }) => rest);
          const { error: fbErr } = await supabase.from('vocabulary_items').insert(fallbackRows);
          if (fbErr) throw new Error(fbErr.message);
        } else {
          throw new Error(itemsErr.message);
        }
      }

      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const targetClass = state.classes.find((c) => c.id === payload.classId);
    if (!targetClass) throw new Error('Classroom not found.');
    if (!isOwnerEmail(actor.email) && targetClass.teacherId !== actor.id) {
      throw new Error('Teachers can only add packages to their own classes.');
    }

    const newPkgId = `pkg-${Date.now()}`;
    state.packages.unshift({
      id: newPkgId,
      classId: payload.classId,
      teacherId: actor.id,
      title: payload.title.trim(),
      description: payload.description.trim(),
      sourceLang: payload.sourceLang,
      targetLang: payload.targetLang,
      dueDate: payload.dueDate || null,
      createdAt: new Date().toISOString(),
    });

    payload.items.forEach((item, idx) => {
      state.vocabItems.push({
        id: `v-${Date.now()}-${idx}`,
        packageId: newPkgId,
        term: item.term,
        translation: item.translation,
        exampleSentence: item.exampleSentence,
        imageUrl: isSafeImageUrl(item.imageUrl) ? item.imageUrl!.trim() : null,
        position: idx,
      });
    });

    writeLocalState(state);
    return this.filterSnapshotForUser(state, actor);
  },

  async updatePackageWithItems(
    actor: Profile,
    payload: {
      packageId: string;
      classId: string;
      title: string;
      description: string;
      sourceLang: string;
      targetLang: string;
      dueDate: string | null;
      items: Array<{ term: string; translation: string; exampleSentence: string; imageUrl?: string | null }>;
    }
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email) && actor.role !== 'teacher') {
      throw new Error('Only Teachers or Owners can edit vocabulary lessons.');
    }
    if (payload.items.length === 0) {
      throw new Error('Add at least one vocabulary pair.');
    }

    if (supabase) {
      const { error: updErr } = await supabase
        .from('packages')
        .update({
          class_id: payload.classId,
          title: payload.title.trim(),
          description: payload.description.trim(),
          source_lang: payload.sourceLang,
          target_lang: payload.targetLang,
          due_date: payload.dueDate || null,
        })
        .eq('id', payload.packageId);
      if (updErr) throw new Error(updErr.message);

      await supabase.from('vocabulary_items').delete().eq('package_id', payload.packageId);
      const rows = payload.items.map((item, idx) => ({
        package_id: payload.packageId,
        term: item.term,
        translation: item.translation,
        example_sentence: item.exampleSentence,
        image_url: isSafeImageUrl(item.imageUrl) ? item.imageUrl!.trim() : null,
        position: idx,
      }));
      const { error: itemsErr } = await supabase.from('vocabulary_items').insert(rows);
      if (itemsErr) {
        if (itemsErr.message.toLowerCase().includes('image_url')) {
          const fallbackRows = rows.map(({ image_url: _omit, ...rest }) => rest);
          const { error: fbErr } = await supabase.from('vocabulary_items').insert(fallbackRows);
          if (fbErr) throw new Error(fbErr.message);
        } else {
          throw new Error(itemsErr.message);
        }
      }

      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const pkgIdx = state.packages.findIndex((p) => p.id === payload.packageId);
    if (pkgIdx === -1) throw new Error('Lesson not found.');
    const existing = state.packages[pkgIdx];
    if (!isOwnerEmail(actor.email) && existing.teacherId !== actor.id) {
      throw new Error('Teachers can only edit their own lessons.');
    }

    state.packages[pkgIdx] = {
      ...existing,
      classId: payload.classId,
      title: payload.title.trim(),
      description: payload.description.trim(),
      sourceLang: payload.sourceLang,
      targetLang: payload.targetLang,
      dueDate: payload.dueDate || null,
    };

    state.vocabItems = state.vocabItems.filter((v) => v.packageId !== payload.packageId);
    payload.items.forEach((item, idx) => {
      state.vocabItems.push({
        id: `v-${Date.now()}-${idx}`,
        packageId: payload.packageId,
        term: item.term,
        translation: item.translation,
        exampleSentence: item.exampleSentence,
        imageUrl: isSafeImageUrl(item.imageUrl) ? item.imageUrl!.trim() : null,
        position: idx,
      });
    });

    writeLocalState(state);
    return this.filterSnapshotForUser(state, actor);
  },

  async updateClassroom(
    actor: Profile,
    payload: {
      classId: string;
      name: string;
      languagePair: string;
      description: string;
      visibility?: 'private' | 'public';
    }
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email) && actor.role !== 'teacher') {
      throw new Error('Only Teachers or Owners can edit classrooms.');
    }
    const cleanName = payload.name.trim();
    if (!cleanName) {
      throw new Error('Classroom name cannot be empty.');
    }
    const cleanLangPair = payload.languagePair.trim() || 'Čeština → Španělština';
    const cleanDesc = payload.description.trim();
    const cleanVisibility: 'private' | 'public' =
      payload.visibility === 'public' ? 'public' : 'private';

    if (supabase) {
      let query = supabase
        .from('classes')
        .update({
          name: cleanName,
          language_pair: cleanLangPair,
          description: cleanDesc,
          visibility: cleanVisibility,
        })
        .eq('id', payload.classId);

      if (!isOwnerEmail(actor.email)) {
        query = query.eq('teacher_id', actor.id);
      }

      const { error } = await query;
      if (error) {
        // Graceful fallback if visibility column migration 004 hasn't run yet
        if (error.message.toLowerCase().includes('visibility')) {
          let fallbackQuery = supabase
            .from('classes')
            .update({
              name: cleanName,
              language_pair: cleanLangPair,
              description: cleanDesc,
            })
            .eq('id', payload.classId);
          if (!isOwnerEmail(actor.email)) {
            fallbackQuery = fallbackQuery.eq('teacher_id', actor.id);
          }
          const { error: fbErr } = await fallbackQuery;
          if (fbErr) throw new Error(fbErr.message);
        } else {
          throw new Error(error.message);
        }
      }
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const clsIdx = state.classes.findIndex((c) => c.id === payload.classId);
    if (clsIdx === -1) throw new Error('Class not found.');
    const existing = state.classes[clsIdx];
    if (!isOwnerEmail(actor.email) && existing.teacherId !== actor.id) {
      throw new Error('Forbidden: you can only edit your own classrooms.');
    }

    state.classes[clsIdx] = {
      ...existing,
      name: cleanName,
      languagePair: cleanLangPair,
      description: cleanDesc,
      visibility: cleanVisibility,
    };
    writeLocalState(state);
    const updatedActor = state.profiles.find((p) => p.id === actor.id) ?? actor;
    return this.filterSnapshotForUser(state, updatedActor);
  },

  async removeClassMember(
    actor: Profile,
    payload: { classId: string; memberId?: string; memberUserId: string }
  ): Promise<WorkspaceSnapshot> {
    if (supabase) {
      let query = supabase
        .from('class_members')
        .delete()
        .eq('class_id', payload.classId)
        .eq('user_id', payload.memberUserId);
      if (payload.memberId) {
        query = query.eq('id', payload.memberId);
      }
      const { error } = await query;
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const cls = state.classes.find((c) => c.id === payload.classId);
    if (!cls) throw new Error('Class not found.');
    const canRemove =
      payload.memberUserId === actor.id ||
      isOwnerEmail(actor.email) ||
      cls.teacherId === actor.id;
    if (!canRemove) {
      throw new Error('Forbidden: only the group creator can remove members.');
    }

    state.classMembers = state.classMembers.filter(
      (cm) =>
        !(
          cm.classId === payload.classId &&
          cm.userId === payload.memberUserId &&
          (!payload.memberId || cm.id === payload.memberId)
        )
    );
    writeLocalState(state);
    const updatedActor = state.profiles.find((p) => p.id === actor.id) ?? actor;
    return this.filterSnapshotForUser(state, updatedActor);
  },

  async deleteClassroom(actor: Profile, classId: string): Promise<WorkspaceSnapshot> {
    if (supabase) {
      const { error } = await supabase.from('classes').delete().eq('id', classId);
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const cls = state.classes.find((c) => c.id === classId);
    if (!cls) throw new Error('Class not found.');
    if (!isOwnerEmail(actor.email) && cls.teacherId !== actor.id) {
      throw new Error('Forbidden: you can only delete your own classes.');
    }

    const removedPkgIds = new Set(
      state.packages.filter((p) => p.classId === classId).map((p) => p.id)
    );
    state.classes = state.classes.filter((c) => c.id !== classId);
    state.classMembers = state.classMembers.filter((cm) => cm.classId !== classId);
    state.packages = state.packages.filter((p) => p.classId !== classId);
    state.vocabItems = state.vocabItems.filter((v) => !removedPkgIds.has(v.packageId));
    state.progress = state.progress.filter((pr) => !removedPkgIds.has(pr.packageId));
    state.mistakes = (state.mistakes ?? []).filter((m) => !removedPkgIds.has(m.packageId));
    writeLocalState(state);
    return this.filterSnapshotForUser(state, actor);
  },

  async deletePackage(actor: Profile, packageId: string): Promise<WorkspaceSnapshot> {
    if (supabase) {
      const { error } = await supabase.from('packages').delete().eq('id', packageId);
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const pkg = state.packages.find((p) => p.id === packageId);
    if (!pkg) throw new Error('Package not found.');
    if (!isOwnerEmail(actor.email) && pkg.teacherId !== actor.id) {
      throw new Error('Forbidden: you can only delete your own packages.');
    }

    state.packages = state.packages.filter((p) => p.id !== packageId);
    state.vocabItems = state.vocabItems.filter((v) => v.packageId !== packageId);
    state.progress = state.progress.filter((pr) => pr.packageId !== packageId);
    state.mistakes = (state.mistakes ?? []).filter((m) => m.packageId !== packageId);
    writeLocalState(state);
    return this.filterSnapshotForUser(state, actor);
  },

  // OWNER-ONLY: Adjust points & streak via SECURITY DEFINER RPC
  async adjustOwnerPoints(
    actor: Profile,
    payload: {
      targetUserId?: string;
      pointDelta: number;
      newStreak?: number | null;
      classId?: string | null;
    }
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email)) {
      throw new Error('Forbidden: Owner privileges required.');
    }

    if (supabase) {
      const { error } = await supabase.rpc('adjust_owner_points', {
        p_target_user_id: payload.targetUserId ?? actor.id,
        p_point_delta: payload.pointDelta,
        p_new_streak: payload.newStreak ?? null,
        p_class_id: payload.classId ?? null,
      });
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const targetId = payload.targetUserId ?? actor.id;
    const idx = state.profiles.findIndex((p) => p.id === targetId);
    if (idx === -1) throw new Error('Target profile not found');

    const prev = state.profiles[idx];
    state.profiles[idx] = {
      ...prev,
      lexiPoints: Math.max(0, prev.lexiPoints + payload.pointDelta),
      weeklyPoints: Math.max(0, prev.weeklyPoints + payload.pointDelta),
      dailyStreak:
        payload.newStreak !== undefined && payload.newStreak !== null
          ? Math.max(0, payload.newStreak)
          : prev.dailyStreak,
    };

    if (payload.classId && payload.pointDelta !== 0) {
      const cmIdx = state.classMembers.findIndex(
        (cm) => cm.classId === payload.classId && cm.userId === targetId
      );
      if (cmIdx >= 0) {
        state.classMembers[cmIdx] = {
          ...state.classMembers[cmIdx],
          classPoints: Math.max(
            0,
            state.classMembers[cmIdx].classPoints + payload.pointDelta
          ),
          weeklyClassPoints: Math.max(
            0,
            state.classMembers[cmIdx].weeklyClassPoints + payload.pointDelta
          ),
        };
      }
    }

    writeLocalState(state);
    const updatedActor = state.profiles.find((p) => p.id === actor.id) ?? actor;
    return this.filterSnapshotForUser(state, updatedActor);
  },

  // OWNER-ONLY: Assign or revoke Teacher role via SECURITY DEFINER RPC
  async setUserRole(
    actor: Profile,
    targetUserId: string,
    newRole: 'teacher' | 'student'
  ): Promise<WorkspaceSnapshot> {
    if (!isOwnerEmail(actor.email)) {
      throw new Error('Forbidden: Owner privileges required.');
    }

    if (supabase) {
      const { error } = await supabase.rpc('set_user_role', {
        p_target_user_id: targetUserId,
        p_new_role: newRole,
      });
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const idx = state.profiles.findIndex((p) => p.id === targetUserId);
    if (idx === -1) throw new Error('User not found');
    if (isOwnerEmail(state.profiles[idx].email)) {
      throw new Error('Cannot demote a whitelisted Owner account.');
    }

    state.profiles[idx] = {
      ...state.profiles[idx],
      role: newRole,
    };
    writeLocalState(state);
    const updatedActor = state.profiles.find((p) => p.id === actor.id) ?? actor;
    return this.filterSnapshotForUser(state, updatedActor);
  },

  // STRICTLY ADMIN-ONLY (3 whitelisted emails): Globally remove/delete a user account & records
  async deleteUserGlobally(
    actor: Profile,
    targetUserId: string
  ): Promise<WorkspaceSnapshot> {
    if (!canDeleteUsersGlobally(actor.email)) {
      throw new Error('Forbidden: Only designated admin emails can remove users globally.');
    }
    if (!targetUserId) {
      throw new Error('Target user ID is required.');
    }
    if (targetUserId === actor.id) {
      throw new Error('Cannot delete your own active administrator account.');
    }

    if (supabase) {
      const { error } = await supabase.rpc('delete_user_globally', {
        p_target_user_id: targetUserId,
      });
      if (error) throw new Error(error.message);
      return this.fetchRemoteSnapshot(actor.id);
    }

    const state = readLocalState();
    const target = state.profiles.find((p) => p.id === targetUserId);
    if (!target) throw new Error('User not found.');
    if (isOwnerEmail(target.email)) {
      throw new Error('Cannot delete a designated administrator account.');
    }

    const ownedClassIds = new Set(
      state.classes.filter((c) => c.teacherId === targetUserId).map((c) => c.id)
    );
    const ownedPkgIds = new Set(
      state.packages
        .filter((p) => p.teacherId === targetUserId || ownedClassIds.has(p.classId))
        .map((p) => p.id)
    );

    state.profiles = state.profiles.filter((p) => p.id !== targetUserId);
    state.authAccounts = state.authAccounts.filter((a) => a.userId !== targetUserId);
    state.classMembers = state.classMembers.filter(
      (cm) => cm.userId !== targetUserId && !ownedClassIds.has(cm.classId)
    );
    state.classes = state.classes.filter((c) => !ownedClassIds.has(c.id));
    state.packages = state.packages.filter((p) => !ownedPkgIds.has(p.id));
    state.vocabItems = state.vocabItems.filter((v) => !ownedPkgIds.has(v.packageId));
    state.progress = state.progress.filter(
      (pr) => pr.userId !== targetUserId && !ownedPkgIds.has(pr.packageId)
    );
    state.mistakes = (state.mistakes ?? []).filter(
      (m) => m.userId !== targetUserId && !ownedPkgIds.has(m.packageId)
    );

    writeLocalState(state);
    const updatedActor = state.profiles.find((p) => p.id === actor.id) ?? actor;
    return this.filterSnapshotForUser(state, updatedActor);
  },

  buildLeaderboard(
    classId: string,
    timeframe: 'week' | 'all',
    snapshot: WorkspaceSnapshot
  ): LeaderboardEntry[] {
    const members = snapshot.classMembers.filter((cm) => cm.classId === classId);
    const profileMap = new Map(snapshot.allProfiles.map((p) => [p.id, p]));

    const entries = members
      .map((cm) => {
        const prof = profileMap.get(cm.userId);
        if (!prof) return null;
        return {
          userId: prof.id,
          displayName: prof.displayName,
          lexiPoints: prof.lexiPoints,
          weeklyPoints: prof.weeklyPoints,
          dailyStreak: prof.dailyStreak,
          classPoints: cm.classPoints,
          weeklyClassPoints: cm.weeklyClassPoints,
          rank: 0,
        };
      })
      .filter((e): e is LeaderboardEntry => e !== null);

    entries.sort((a, b) => {
      const scoreA = timeframe === 'week' ? a.weeklyClassPoints : a.classPoints;
      const scoreB = timeframe === 'week' ? b.weeklyClassPoints : b.classPoints;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.lexiPoints - a.lexiPoints;
    });

    return entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
  },
};
