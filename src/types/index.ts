export type UserRole = 'owner' | 'teacher' | 'student';

export type ExerciseMode =
  | 'first_completion'
  | 'mixed'
  | 'flashcard'
  | 'multiple_choice'
  | 'smart_translate'
  | 'letter_builder'
  | 'speed_match';

export type SingleExerciseMode = Exclude<ExerciseMode, 'mixed' | 'first_completion'>;

export type PracticeDifficulty = '1pt' | '2pt';

export type EightModeType =
  | 'A_choice'
  | 'B_spelling'
  | 'C_pexeso'
  | 'D_pairs'
  | 'E_missing_letters'
  | 'F_visual'
  | 'G_typing'
  | 'H_listening';

export type PackageMasteryState = 'unstarted' | 'in_progress' | 'completed';

export type AppView = 'dashboard' | 'practice' | 'leaderboard' | 'studio' | 'settings' | 'live';

export interface Profile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  lexiPoints: number;
  weeklyPoints: number;
  dailyStreak: number;
  streakFreezes: number;
  lastPracticeDate: string | null;
  createdAt: string;
}

export interface Classroom {
  id: string;
  name: string;
  languagePair: string;
  description: string;
  joinCode: string;
  teacherId: string;
  teacherName?: string;
  memberCount?: number;
  visibility?: 'private' | 'public';
  createdAt: string;
}

export interface ClassMember {
  id: string;
  classId: string;
  userId: string;
  classPoints: number;
  weeklyClassPoints: number;
  joinedAt: string;
}

export interface VocabPackage {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  description: string;
  sourceLang: string;
  targetLang: string;
  dueDate: string | null;
  createdAt: string;
}

export interface VocabItem {
  id: string;
  packageId: string;
  term: string;
  translation: string;
  exampleSentence: string;
  imageUrl?: string | null;
  position: number;
}

export interface UserProgress {
  id: string;
  userId: string;
  packageId: string;
  completedSessions: number;
  masteredItems: number;
  bestAccuracy: number;
  lastPracticedAt: string;
}

export interface UserMistake {
  id: string;
  userId: string;
  vocabItemId: string;
  packageId: string;
  missCount: number;
  lastMissedAt: string;
}

export const TARGET_LANGUAGES = [
  { code: 'en-US', label: 'English (en-US)' },
  { code: 'de-DE', label: 'Deutsch (de-DE)' },
  { code: 'es-ES', label: 'Español (es-ES)' },
  { code: 'fr-FR', label: 'Français (fr-FR)' },
  { code: 'it-IT', label: 'Italiano (it-IT)' },
  { code: 'ru-RU', label: 'Русский (ru-RU)' },
  { code: 'pl-PL', label: 'Polski (pl-PL)' },
  { code: 'cs-CZ', label: 'Čeština (cs-CZ)' },
] as const;

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  lexiPoints: number;
  weeklyPoints: number;
  dailyStreak: number;
  classPoints: number;
  weeklyClassPoints: number;
  rank: number;
}

export interface SessionCard {
  item: VocabItem;
  mode: SingleExerciseMode;
  attemptCount: number;
}

export interface OwnerStealthBoosts {
  autoHint: boolean;
  pointMultiplier: 1 | 2 | 3 | 5;
  streakShield: boolean;
  liveOnlineAlerts: boolean;
}

export interface PresenceUserPayload {
  userId: string;
  displayName: string;
  email: string;
  lexiPoints: number;
  onlineAt: string;
}

export interface OwnerOnlineAlert {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  lexiPoints: number;
  timestamp: number;
}

export type AppLanguage = 'cs' | 'en';

export interface UserPreferences {
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  autoPlayAudio: boolean;
  diacriticsLenient: boolean;
  language: AppLanguage;
}

export type LiveSessionStatus =
  | 'LOBBY'
  | 'QUESTION_INTRO'
  | 'ANSWERING'
  | 'ROUND_RESULT'
  | 'PODIUM'
  | 'CLOSED';

export type LiveQuestionType =
  | 'choice_translation'
  | 'choice_reverse'
  | 'audio_choice'
  | 'image_choice'
  | 'quick_type';

export interface LiveSessionSettings {
  timerSeconds: number;
  introSeconds: number;
  questionCount: number;
  enabledTypes: LiveQuestionType[];
  allowLateJoin: boolean;
  autoPlayAudio: boolean;
  diacriticsLenient: boolean;
}

export interface LiveQuestionPublic {
  index: number;
  vocabItemId: string;
  type: LiveQuestionType;
  promptText: string;
  promptSubtext: string;
  ttsText: string;
  ttsLang: string;
  imageUrl: string | null;
  options: string[];
  optionCount: number;
}

export interface LiveQuestionPrivate extends LiveQuestionPublic {
  correctIndex: number | null;
  correctText: string;
  term: string;
  translation: string;
  exampleSentence: string;
}

export interface LiveRoundReveal {
  questionIndex: number;
  vocabItemId: string;
  term: string;
  translation: string;
  exampleSentence: string;
  correctIndex: number | null;
  correctText: string;
  optionCounts: number[];
  totalAnswers: number;
  totalPlayers: number;
}

export interface LivePlayer {
  id: string;
  sessionId: string;
  userId: string | null;
  nickname: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
  isKicked: boolean;
  isConnected: boolean;
  joinedAt: string;
  lastSeenAt: string;
}

export interface LiveAnswerRecord {
  id: string;
  sessionId: string;
  playerId: string;
  questionIndex: number;
  vocabItemId: string;
  submittedOptionIndex: number | null;
  submittedText: string | null;
  isCorrect: boolean;
  pointsAwarded: number;
  responseMs: number;
  createdAt: string;
}

export interface LiveSession {
  id: string;
  pin: string;
  hostUserId: string;
  hostName: string;
  packageId: string;
  classId: string | null;
  title: string;
  targetLang: string;
  status: LiveSessionStatus;
  currentQuestionIndex: number;
  totalQuestions: number;
  phaseStartedAt: string;
  phaseDeadlineAt: string | null;
  settings: LiveSessionSettings;
  currentPrompt: LiveQuestionPublic | null;
  lastReveal: LiveRoundReveal | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface LiveReviewWord {
  vocabItemId: string;
  term: string;
  translation: string;
  exampleSentence: string;
  imageUrl: string | null;
  missCount: number;
  attemptCount: number;
}

