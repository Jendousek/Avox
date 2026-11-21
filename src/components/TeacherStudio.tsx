import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Pencil,
  Plus,
  Table,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import {
  TARGET_LANGUAGES,
  type ClassMember,
  type Classroom,
  type Profile,
  type UserProgress,
  type VocabItem,
  type VocabPackage,
} from '../types';
import { parseBulkVocabulary, parseOcrVocabulary } from '../utils/learningEngine';
import { isOwnerEmail } from '../utils/roles';
import { speakWord } from '../utils/sound';
import { UserAvatarWithStatus } from './UserAvatarWithStatus';

interface DraftVocabRow {
  term: string;
  translation: string;
  exampleSentence: string;
}

const OCR_LANGUAGE_OPTIONS = [
  { code: 'eng+ces', label: 'English + Čeština' },
  { code: 'deu+ces', label: 'Deutsch + Čeština' },
  { code: 'spa+ces', label: 'Español + Čeština' },
  { code: 'fra+ces', label: 'Français + Čeština' },
  { code: 'ita+ces', label: 'Italiano + Čeština' },
  { code: 'rus+ces', label: 'Русский + Čeština' },
  { code: 'pol+ces', label: 'Polski + Čeština' },
  { code: 'ces', label: 'Čeština' },
] as const;

function mapTargetLangToOcrLang(lang: string): string {
  switch (lang) {
    case 'de-DE':
      return 'deu+ces';
    case 'es-ES':
      return 'spa+ces';
    case 'fr-FR':
      return 'fra+ces';
    case 'it-IT':
      return 'ita+ces';
    case 'ru-RU':
      return 'rus+ces';
    case 'pl-PL':
      return 'pol+ces';
    case 'cs-CZ':
      return 'ces';
    default:
      return 'eng+ces';
  }
}

function serializeRowsToBulkText(rows: DraftVocabRow[]): string {
  return rows
    .filter((r) => r.term.trim() || r.translation.trim())
    .map((r) =>
      r.exampleSentence.trim()
        ? `${r.term.trim()} - ${r.translation.trim()} - ${r.exampleSentence.trim()}`
        : `${r.term.trim()} - ${r.translation.trim()}`
    )
    .join('\n');
}

interface TeacherStudioProps {
  currentUser: Profile;
  classes: Classroom[];
  classMembers: ClassMember[];
  packages: VocabPackage[];
  vocabItems: VocabItem[];
  progress: UserProgress[];
  allProfiles: Profile[];
  onlineUserIds: Set<string>;
  onCreateClass: (payload: {
    name: string;
    languagePair: string;
    description: string;
  }) => Promise<void>;
  onCreatePackage: (payload: {
    classId: string;
    title: string;
    description: string;
    sourceLang: string;
    targetLang: string;
    dueDate: string | null;
    items: DraftVocabRow[];
  }) => Promise<void>;
  onUpdatePackage: (payload: {
    packageId: string;
    classId: string;
    title: string;
    description: string;
    sourceLang: string;
    targetLang: string;
    dueDate: string | null;
    items: DraftVocabRow[];
  }) => Promise<void>;
  onDeleteClass: (classId: string) => Promise<void>;
  onDeletePackage: (packageId: string) => Promise<void>;
  t: Translations;
}

export const TeacherStudio: React.FC<TeacherStudioProps> = ({
  currentUser,
  classes,
  classMembers,
  packages,
  vocabItems,
  progress,
  allProfiles,
  onlineUserIds,
  onCreateClass,
  onCreatePackage,
  onUpdatePackage,
  onDeleteClass,
  onDeletePackage,
  t,
}) => {
  const isOwner = isOwnerEmail(currentUser.email);

  const manageableClasses = useMemo(
    () => (isOwner ? classes : classes.filter((c) => c.teacherId === currentUser.id)),
    [isOwner, classes, currentUser.id]
  );

  const manageableClassIds = useMemo(
    () => new Set(manageableClasses.map((c) => c.id)),
    [manageableClasses]
  );

  const manageablePackages = useMemo(
    () =>
      isOwner
        ? packages
        : packages.filter((p) => p.teacherId === currentUser.id && manageableClassIds.has(p.classId)),
    [isOwner, packages, currentUser.id, manageableClassIds]
  );

  const [className, setClassName] = useState('');
  const [languagePair, setLanguagePair] = useState('English -> Spanish');
  const [classDesc, setClassDesc] = useState('');
  const [classError, setClassError] = useState<string | null>(null);
  const [creatingClass, setCreatingClass] = useState(false);

  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [targetClassId, setTargetClassId] = useState<string>(
    manageableClasses[0]?.id ?? ''
  );
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDesc, setPkgDesc] = useState('');
  const [targetLang, setTargetLang] = useState('es-ES');
  const [dueDate, setDueDate] = useState('');

  const [inputTab, setInputTab] = useState<'bulk' | 'table' | 'photo'>('bulk');
  const [bulkText, setBulkText] = useState(
    'the library - la biblioteca - Voy a la biblioteca hoy.\nto travel - viajar - Me gusta viajar en tren.\nthe key - la llave'
  );
  const [tableRows, setTableRows] = useState<DraftVocabRow[]>(() =>
    parseBulkVocabulary(
      'the library - la biblioteca - Voy a la biblioteca hoy.\nto travel - viajar - Me gusta viajar en tren.\nthe key - la llave'
    )
  );

  // Client-side OCR state
  const [ocrLang, setOcrLang] = useState<string>(() => mapTargetLangToOcrLang('es-ES'));
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string>('');
  const [showOcrRaw, setShowOcrRaw] = useState(false);
  const [ocrPreviewRows, setOcrPreviewRows] = useState<DraftVocabRow[]>([]);
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);

  const [pkgError, setPkgError] = useState<string | null>(null);
  const [pkgSuccess, setPkgSuccess] = useState<string | null>(null);
  const [creatingPkg, setCreatingPkg] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [selectedInspectClassId, setSelectedInspectClassId] = useState<string>(
    manageableClasses[0]?.id ?? ''
  );

  const parsedBulkItems = useMemo(() => parseBulkVocabulary(bulkText), [bulkText]);
  const activeDraftItems = useMemo(() => {
    if (inputTab === 'table') {
      return tableRows.filter((r) => r.term.trim() && r.translation.trim());
    }
    return parsedBulkItems;
  }, [inputTab, tableRows, parsedBulkItems]);

  const profileMap = useMemo(
    () => new Map(allProfiles.map((p) => [p.id, p])),
    [allProfiles]
  );

  const activeClassForPkg =
    manageableClasses.find((c) => c.id === targetClassId)?.id ??
    manageableClasses[0]?.id ??
    '';

  const activeInspectClassId =
    manageableClasses.find((c) => c.id === selectedInspectClassId)?.id ??
    manageableClasses[0]?.id ??
    '';

  const handleSwitchInputTab = (nextTab: 'bulk' | 'table' | 'photo') => {
    if (nextTab === 'table' && inputTab === 'bulk') {
      const parsed = parseBulkVocabulary(bulkText);
      setTableRows(
        parsed.length > 0 ? parsed : [{ term: '', translation: '', exampleSentence: '' }]
      );
    } else if (nextTab === 'bulk' && inputTab === 'table') {
      setBulkText(serializeRowsToBulkText(tableRows));
    }
    setInputTab(nextTab);
  };

  const handleTargetLangChange = (nextLang: string) => {
    setTargetLang(nextLang);
    setOcrLang(mapTargetLangToOcrLang(nextLang));
  };

  const handleCopyInvite = async (cls: Classroom) => {
    const url = `${window.location.origin}/?join=${cls.joinCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(cls.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(cls.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleCreateClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassError(null);
    if (!className.trim()) {
      setClassError(t.studio.classroomPlaceholder);
      return;
    }
    setCreatingClass(true);
    try {
      await onCreateClass({
        name: className.trim(),
        languagePair: languagePair.trim() || 'English -> Spanish',
        description: classDesc.trim(),
      });
      setClassName('');
      setClassDesc('');
    } catch (err) {
      setClassError(err instanceof Error ? err.message : 'Error');
    } finally {
      setCreatingClass(false);
    }
  };

  const handleStartEditLesson = (pkg: VocabPackage) => {
    const items = vocabItems
      .filter((v) => v.packageId === pkg.id)
      .sort((a, b) => a.position - b.position)
      .map((v) => ({
        term: v.term,
        translation: v.translation,
        exampleSentence: v.exampleSentence,
      }));
    setEditingPackageId(pkg.id);
    setTargetClassId(pkg.classId);
    setPkgTitle(pkg.title);
    setPkgDesc(pkg.description);
    setTargetLang(pkg.targetLang);
    setOcrLang(mapTargetLangToOcrLang(pkg.targetLang));
    setDueDate(pkg.dueDate ?? '');
    setTableRows(items.length > 0 ? items : [{ term: '', translation: '', exampleSentence: '' }]);
    setBulkText(serializeRowsToBulkText(items));
    setPkgError(null);
    setPkgSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingPackageId(null);
    setPkgTitle('');
    setPkgDesc('');
    setDueDate('');
    setBulkText('');
    setTableRows([{ term: '', translation: '', exampleSentence: '' }]);
    setPkgError(null);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrMessage(null);
    setOcrProgress(0);
    try {
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(file, ocrLang, {
        logger: (msg) => {
          if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
            setOcrProgress(Math.round(msg.progress * 100));
          }
        },
      });
      const text = result.data.text ?? '';
      setOcrRawText(text);
      const parsed = parseOcrVocabulary(text);
      setOcrPreviewRows(parsed);
      if (parsed.length === 0) {
        setOcrMessage(t.studio.ocrNoPairsFound);
        setShowOcrRaw(true);
      }
    } catch (err) {
      setOcrMessage(err instanceof Error ? err.message : t.studio.ocrNoPairsFound);
    } finally {
      setOcrProgress(null);
      e.target.value = '';
    }
  };

  const handleCommitOcrPairs = () => {
    const validOcr = ocrPreviewRows.filter(
      (r) => r.term.trim() && r.translation.trim()
    );
    if (validOcr.length === 0) return;

    const existing =
      inputTab === 'table'
        ? tableRows.filter((r) => r.term.trim() && r.translation.trim())
        : parseBulkVocabulary(bulkText);
    const merged = [...existing, ...validOcr];
    setTableRows(merged);
    setBulkText(serializeRowsToBulkText(merged));
    setOcrPreviewRows([]);
    setOcrRawText('');
    setOcrMessage(null);
    setInputTab('table');
  };

  const handleSavePackageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPkgError(null);
    setPkgSuccess(null);

    if (!activeClassForPkg) {
      setPkgError(t.studio.noClassroomsAvailable);
      return;
    }
    if (!pkgTitle.trim()) {
      setPkgError(t.studio.lessonPlaceholder);
      return;
    }
    if (activeDraftItems.length === 0) {
      setPkgError(t.studio.bulkSubtitle);
      return;
    }

    setCreatingPkg(true);
    try {
      if (editingPackageId) {
        await onUpdatePackage({
          packageId: editingPackageId,
          classId: activeClassForPkg,
          title: pkgTitle.trim(),
          description: pkgDesc.trim(),
          sourceLang: 'en-US',
          targetLang,
          dueDate: dueDate || null,
          items: activeDraftItems,
        });
        setPkgSuccess(t.studio.updatedSuccess(activeDraftItems.length));
        setEditingPackageId(null);
      } else {
        await onCreatePackage({
          classId: activeClassForPkg,
          title: pkgTitle.trim(),
          description: pkgDesc.trim(),
          sourceLang: 'en-US',
          targetLang,
          dueDate: dueDate || null,
          items: activeDraftItems,
        });
        setPkgSuccess(t.studio.publishedSuccess(activeDraftItems.length));
      }
      setPkgTitle('');
      setPkgDesc('');
      setDueDate('');
      setBulkText('');
      setTableRows([{ term: '', translation: '', exampleSentence: '' }]);
    } catch (err) {
      setPkgError(err instanceof Error ? err.message : 'Error');
    } finally {
      setCreatingPkg(false);
    }
  };

  const inspectedMembers = classMembers.filter(
    (cm) => cm.classId === activeInspectClassId
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {t.studio.title}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {t.studio.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.studio.newClassroom}
            </h2>
            <form onSubmit={handleCreateClassSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="studio-class-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.classroomName}
                </label>
                <input
                  id="studio-class-name"
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder={t.studio.classroomPlaceholder}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="studio-lang-pair"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.languagePair}
                </label>
                <input
                  id="studio-lang-pair"
                  type="text"
                  value={languagePair}
                  onChange={(e) => setLanguagePair(e.target.value)}
                  placeholder="English -> Spanish"
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="studio-class-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.descriptionOpt}
                </label>
                <input
                  id="studio-class-desc"
                  type="text"
                  value={classDesc}
                  onChange={(e) => setClassDesc(e.target.value)}
                  placeholder={t.studio.descriptionPlaceholder}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {classError && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                  {classError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingClass}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{creatingClass ? t.studio.creating : t.studio.createClassroom}</span>
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.studio.yourClassrooms}
            </h2>

            {manageableClasses.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {t.studio.noClassroomsYet}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {manageableClasses.map((cls) => {
                  const memberCount = classMembers.filter((m) => m.classId === cls.id).length;
                  return (
                    <li key={cls.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {cls.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {cls.languagePair} ·{' '}
                            <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                              {cls.joinCode}
                            </span>{' '}
                            · {t.studio.membersCount(memberCount)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyInvite(cls)}
                            aria-label={`${t.studio.invite} ${cls.name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-black/[0.08] px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {copiedId === cls.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>{t.studio.copied}</span>
                              </>
                            ) : (
                              <>
                                <Link2 className="h-3.5 w-3.5" />
                                <span>{t.studio.invite}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClass(cls.id)}
                            aria-label={`Delete ${cls.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right: Vocabulary Lesson Creator / Editor with Bulk, Table & OCR Photo Import */}
        <section className="lg:col-span-7 rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingPackageId
                  ? `${t.studio.editingLessonPrefix} ${pkgTitle}`
                  : t.studio.bulkTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.studio.bulkSubtitle}
              </p>
            </div>
            {editingPackageId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-1 rounded-lg border border-black/[0.08] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.studio.cancelEdit}</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSavePackageSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pkg-class-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.targetClassroom}
                </label>
                <select
                  id="pkg-class-select"
                  value={activeClassForPkg}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                >
                  {manageableClasses.length === 0 ? (
                    <option value="">{t.studio.noClassroomsAvailable}</option>
                  ) : (
                    manageableClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pkg-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.lessonTitle}
                </label>
                <input
                  id="pkg-title"
                  type="text"
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder={t.studio.lessonPlaceholder}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="pkg-target-lang"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.ttsLanguage}
                </label>
                <select
                  id="pkg-target-lang"
                  value={targetLang}
                  onChange={(e) => handleTargetLangChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                >
                  {TARGET_LANGUAGES.map((langOpt) => (
                    <option key={langOpt.code} value={langOpt.code}>
                      {langOpt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pkg-due-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.dueDateOpt}
                </label>
                <input
                  id="pkg-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="pkg-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.studio.shortNote}
                </label>
                <input
                  id="pkg-desc"
                  type="text"
                  value={pkgDesc}
                  onChange={(e) => setPkgDesc(e.target.value)}
                  placeholder={t.studio.notePlaceholder}
                  className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* 3 Input Modes: Bulk Paste / Manual Table / Photo Scan (OCR) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex rounded-lg border border-black/[0.08] bg-slate-50 p-0.5 dark:border-white/[0.1] dark:bg-slate-900"
                  role="tablist"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputTab === 'bulk'}
                    onClick={() => handleSwitchInputTab('bulk')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      inputTab === 'bulk'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111827] dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {t.studio.tabBulk}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputTab === 'table'}
                    onClick={() => handleSwitchInputTab('table')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      inputTab === 'table'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111827] dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Table className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.studio.tabTable}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputTab === 'photo'}
                    onClick={() => handleSwitchInputTab('photo')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      inputTab === 'photo'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#111827] dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.studio.tabPhoto}</span>
                  </button>
                </div>

                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {t.studio.parsedPairs(activeDraftItems.length)}
                </span>
              </div>

              {inputTab === 'bulk' && (
                <div>
                  <label htmlFor="pkg-bulk-input" className="sr-only">
                    {t.studio.vocabPairs}
                  </label>
                  <textarea
                    id="pkg-bulk-input"
                    rows={6}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={'term - translation - optional example\nterm\ttranslation'}
                    className="font-mono-tabular w-full rounded-lg border border-black/[0.08] bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {inputTab === 'table' && (
                <div className="space-y-2.5">
                  <div className="max-h-72 overflow-y-auto rounded-lg border border-black/[0.08] dark:border-white/[0.1]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-black/[0.06] bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-slate-900/70 dark:text-slate-400">
                        <tr>
                          <th className="px-2.5 py-2 font-medium">{t.studio.termHeader}</th>
                          <th className="px-2.5 py-2 font-medium">{t.studio.translationHeader}</th>
                          <th className="px-2.5 py-2 font-medium">{t.studio.exampleHeader}</th>
                          <th className="w-8 px-1 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {tableRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.term}
                                onChange={(e) => {
                                  const next = [...tableRows];
                                  next[idx] = { ...next[idx], term: e.target.value };
                                  setTableRows(next);
                                }}
                                placeholder={t.studio.termHeader}
                                className="w-full rounded border border-black/[0.06] bg-transparent px-2 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:text-slate-100"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.translation}
                                onChange={(e) => {
                                  const next = [...tableRows];
                                  next[idx] = { ...next[idx], translation: e.target.value };
                                  setTableRows(next);
                                }}
                                placeholder={t.studio.translationHeader}
                                className="w-full rounded border border-black/[0.06] bg-transparent px-2 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:text-slate-100"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.exampleSentence}
                                onChange={(e) => {
                                  const next = [...tableRows];
                                  next[idx] = {
                                    ...next[idx],
                                    exampleSentence: e.target.value,
                                  };
                                  setTableRows(next);
                                }}
                                placeholder={t.studio.exampleHeader}
                                className="w-full rounded border border-black/[0.06] bg-transparent px-2 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:text-slate-100"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = tableRows.filter((_, i) => i !== idx);
                                  setTableRows(
                                    next.length > 0
                                      ? next
                                      : [{ term: '', translation: '', exampleSentence: '' }]
                                  );
                                }}
                                aria-label="Remove row"
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-red-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTableRows([
                        ...tableRows,
                        { term: '', translation: '', exampleSentence: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.studio.addRow}</span>
                  </button>
                </div>
              )}

              {inputTab === 'photo' && (
                <div className="space-y-4 rounded-xl border border-dashed border-black/[0.14] bg-slate-50/50 p-4 dark:border-white/[0.14] dark:bg-slate-900/40">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {t.studio.photoUploadTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {t.studio.photoUploadHint}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={t.studio.ocrLangLabel}
                        value={ocrLang}
                        onChange={(e) => setOcrLang(e.target.value)}
                        className="rounded-lg border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200"
                      >
                        {OCR_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.studio.choosePhoto}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoSelect}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  {ocrProgress !== null && (
                    <div className="space-y-1.5">
                      <p className="font-mono-tabular text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {t.studio.ocrProcessing(ocrProgress)}
                      </p>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all"
                          style={{ width: `${ocrProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {ocrMessage && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      {ocrMessage}
                    </p>
                  )}

                  {ocrRawText && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowOcrRaw((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300"
                      >
                        <span>{t.studio.ocrRawTextToggle}</span>
                        {showOcrRaw ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {showOcrRaw && (
                        <textarea
                          rows={4}
                          value={ocrRawText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOcrRawText(val);
                            setOcrPreviewRows(parseOcrVocabulary(val));
                          }}
                          className="font-mono-tabular mt-2 w-full rounded-lg border border-black/[0.08] bg-white p-2.5 text-xs text-slate-900 outline-none dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100"
                        />
                      )}
                    </div>
                  )}

                  {ocrPreviewRows.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {t.studio.ocrParsedInfo(ocrPreviewRows.length)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOcrPreviewRows([
                              ...ocrPreviewRows,
                              { term: '', translation: '', exampleSentence: '' },
                            ])
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{t.studio.addRow}</span>
                        </button>
                      </div>

                      <div className="max-h-56 overflow-y-auto rounded-lg border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#111827]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-black/[0.06] bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-slate-900">
                            <tr>
                              <th className="px-2.5 py-1.5 font-medium">{t.studio.termHeader}</th>
                              <th className="px-2.5 py-1.5 font-medium">
                                {t.studio.translationHeader}
                              </th>
                              <th className="w-8 px-1 py-1.5" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                            {ocrPreviewRows.map((row, idx) => (
                              <tr key={idx}>
                                <td className="p-1.5">
                                  <input
                                    type="text"
                                    value={row.term}
                                    onChange={(e) => {
                                      const next = [...ocrPreviewRows];
                                      next[idx] = { ...next[idx], term: e.target.value };
                                      setOcrPreviewRows(next);
                                    }}
                                    className="w-full rounded border border-black/[0.06] bg-transparent px-2 py-1 text-xs text-slate-900 dark:border-white/[0.08] dark:text-slate-100"
                                  />
                                </td>
                                <td className="p-1.5">
                                  <input
                                    type="text"
                                    value={row.translation}
                                    onChange={(e) => {
                                      const next = [...ocrPreviewRows];
                                      next[idx] = {
                                        ...next[idx],
                                        translation: e.target.value,
                                      };
                                      setOcrPreviewRows(next);
                                    }}
                                    className="w-full rounded border border-black/[0.06] bg-transparent px-2 py-1 text-xs text-slate-900 dark:border-white/[0.08] dark:text-slate-100"
                                  />
                                </td>
                                <td className="p-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOcrPreviewRows(
                                        ocrPreviewRows.filter((_, i) => i !== idx)
                                      )
                                    }
                                    aria-label="Remove OCR row"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-red-600"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <button
                        type="button"
                        onClick={handleCommitOcrPairs}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.studio.ocrAddToLesson}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {pkgError && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {pkgError}
              </p>
            )}
            {pkgSuccess && (
              <p role="status" className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {pkgSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={creatingPkg}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {creatingPkg
                  ? t.studio.publishing
                  : editingPackageId
                    ? t.studio.saveLessonChanges
                    : t.studio.publishLesson}
              </span>
            </button>
          </form>
        </section>
      </div>

      {/* Published Lessons & Class Roster Progress (Zero role/admin badges) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.studio.publishedLessons}
          </h2>
          {manageablePackages.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {t.studio.noLessonsYet}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {manageablePackages.map((pkg) => {
                const pkgItems = vocabItems
                  .filter((v) => v.packageId === pkg.id)
                  .sort((a, b) => a.position - b.position);
                const clsName = classes.find((c) => c.id === pkg.classId)?.name ?? '';
                const isExpanded = expandedLessonId === pkg.id;

                return (
                  <li key={pkg.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {pkg.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {clsName} · {pkg.targetLang} ·{' '}
                          <span className="font-mono-tabular">
                            {t.studio.itemsCount(pkgItems.length)}
                          </span>
                          {pkg.dueDate ? ` · ${t.dashboard.duePrefix(pkg.dueDate)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLessonId(isExpanded ? null : pkg.id)
                          }
                          aria-label={isExpanded ? t.dashboard.hideWords : t.dashboard.viewWords}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-black/[0.08] px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <span>{isExpanded ? t.dashboard.hideWords : t.dashboard.viewWords}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditLesson(pkg)}
                          aria-label={`${t.studio.editLesson} ${pkg.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePackage(pkg.id)}
                          aria-label={`Delete ${pkg.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && pkgItems.length > 0 && (
                      <ul className="mt-3 divide-y divide-black/[0.05] rounded-lg border border-black/[0.06] bg-slate-50/60 px-3 py-1.5 dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-slate-900/50">
                        {pkgItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {item.term}
                              </span>
                              <span className="mx-1.5 text-slate-400">—</span>
                              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                {item.translation}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakWord(item.translation, pkg.targetLang)}
                              aria-label={`${t.practice.pronounce} ${item.translation}`}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-6 rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.studio.studentProgress}
            </h2>
            {manageableClasses.length > 0 && (
              <select
                aria-label={t.studio.studentProgress}
                value={activeInspectClassId}
                onChange={(e) => setSelectedInspectClassId(e.target.value)}
                className="rounded-lg border border-black/[0.08] bg-slate-50/50 px-2.5 py-1 text-xs text-slate-800 outline-none dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-200"
              >
                {manageableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {inspectedMembers.length === 0 ? (
            <div className="mt-6 flex flex-col items-center py-6 text-center">
              <Users className="h-6 w-6 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {t.studio.shareInviteHint}
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {inspectedMembers.map((cm) => {
                const prof = profileMap.get(cm.userId);
                if (!prof) return null;
                const classPkgIds = new Set(
                  packages
                    .filter((p) => p.classId === activeInspectClassId)
                    .map((p) => p.id)
                );
                const userSessions = progress
                  .filter((pr) => pr.userId === prof.id && classPkgIds.has(pr.packageId))
                  .reduce((acc, pr) => acc + pr.completedSessions, 0);

                return (
                  <li
                    key={cm.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatarWithStatus
                        name={prof.displayName}
                        isOnline={onlineUserIds.has(prof.id)}
                        onlineLabel={t.common.online}
                        offlineLabel={t.common.offline}
                        highlight={prof.id === currentUser.id}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {prof.displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.studio.completedSessions(userSessions)} ·{' '}
                          <span className="font-mono-tabular">{prof.dailyStreak}{t.common.daysShort}</span>{' '}
                          {t.studio.streakLabel}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {cm.classPoints} {t.common.pts}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
