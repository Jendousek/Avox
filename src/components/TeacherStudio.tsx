import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Radio,
  Table,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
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
import {
  isSafeImageUrl,
  parseBulkVocabulary,
  parseOcrVocabulary,
} from '../utils/learningEngine';
import { isOwnerEmail } from '../utils/roles';
import { smoothScrollToElement } from '../utils/smoothScroll';
import { speakWord } from '../utils/sound';
import {
  ACCORDION_TRANSITION,
  CONTENT_SLIDE_TRANSITION,
  SlidingPill,
} from './SlidingControls';
import { UserAvatarWithStatus } from './UserAvatarWithStatus';

interface DraftVocabRow {
  term: string;
  translation: string;
  exampleSentence: string;
  imageUrl?: string | null;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

async function compressWordImageFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Unsupported image format. Use PNG, JPG, WEBP, or GIF.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file is too large (max 10 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image file.'));
      el.src = objectUrl;
    });

    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (!isSafeImageUrl(dataUrl)) {
      throw new Error('Processed image failed safety validation.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  onUpdateClass: (payload: {
    classId: string;
    name: string;
    languagePair: string;
    description: string;
    visibility?: 'private' | 'public';
  }) => Promise<void>;
  onRemoveMember: (payload: {
    classId: string;
    memberId: string;
    memberUserId: string;
  }) => Promise<void>;
  onDeletePackage: (packageId: string) => Promise<void>;
  onLaunchLiveForPackage?: (pkg: VocabPackage) => void;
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
  onUpdateClass,
  onRemoveMember,
  onDeletePackage,
  onLaunchLiveForPackage,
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
  const [tabDirection, setTabDirection] = useState<number>(1);
  const inputTabGroupId = useId();
  const [bulkText, setBulkText] = useState(
    'the library - la biblioteca - Voy a la biblioteca hoy.\nto travel - viajar - Me gusta viajar en tren.\nthe key - la llave'
  );
  const [tableRows, setTableRows] = useState<DraftVocabRow[]>(() =>
    parseBulkVocabulary(
      'the library - la biblioteca - Voy a la biblioteca hoy.\nto travel - viajar - Me gusta viajar en tren.\nthe key - la llave'
    )
  );

  const [ocrLang, setOcrLang] = useState<string>(() => mapTargetLangToOcrLang('es-ES'));
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string>('');
  const [showOcrRaw, setShowOcrRaw] = useState(false);
  const [ocrPreviewRows, setOcrPreviewRows] = useState<DraftVocabRow[]>([]);
  const [ocrMessage, setOcrMessage] = useState<string | null>(null);

  const [pkgError, setPkgError] = useState<string | null>(null);
  const [pkgSuccess, setPkgSuccess] = useState<string | null>(null);
  const [creatingPkg, setCreatingPkg] = useState(false);
  const [noImagesWarningOpen, setNoImagesWarningOpen] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [selectedInspectClassId, setSelectedInspectClassId] = useState<string>(
    manageableClasses[0]?.id ?? ''
  );

  const [editGroupClass, setEditGroupClass] = useState<Classroom | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupLangPair, setEditGroupLangPair] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [editGroupVisibility, setEditGroupVisibility] = useState<'private' | 'public'>('private');
  const [editGroupError, setEditGroupError] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupSaved, setGroupSaved] = useState(false);

  const lessonEditorSectionRef = useRef<HTMLElement | null>(null);
  const lessonTitleInputRef = useRef<HTMLInputElement | null>(null);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const noImagesWarningRef = useRef<HTMLDivElement | null>(null);

  const [pendingRemoveMemberId, setPendingRemoveMemberId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [removeMemberError, setRemoveMemberError] = useState<string | null>(null);

  const imageUrlByTermMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of tableRows) {
      const key = row.term.trim().toLowerCase();
      if (key && row.imageUrl && isSafeImageUrl(row.imageUrl)) {
        map.set(key, row.imageUrl);
      }
    }
    return map;
  }, [tableRows]);

  const parsedBulkItems = useMemo(() => parseBulkVocabulary(bulkText), [bulkText]);
  const activeDraftItems = useMemo(() => {
    if (inputTab === 'table') {
      return tableRows
        .filter((r) => r.term.trim() && r.translation.trim())
        .map((r) => ({
          ...r,
          imageUrl: isSafeImageUrl(r.imageUrl) ? r.imageUrl : null,
        }));
    }
    return parsedBulkItems.map((r) => ({
      ...r,
      imageUrl: imageUrlByTermMap.get(r.term.trim().toLowerCase()) ?? null,
    }));
  }, [inputTab, tableRows, parsedBulkItems, imageUrlByTermMap]);

  const customImageCount = useMemo(
    () => activeDraftItems.filter((it) => isSafeImageUrl(it.imageUrl)).length,
    [activeDraftItems]
  );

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
    const order: Record<'bulk' | 'table' | 'photo', number> = {
      bulk: 0,
      table: 1,
      photo: 2,
    };
    setTabDirection(order[nextTab] >= order[inputTab] ? 1 : -1);
    setNoImagesWarningOpen(false);
    if (nextTab === 'table' && inputTab === 'bulk') {
      const parsed = parseBulkVocabulary(bulkText).map((r) => ({
        ...r,
        imageUrl: imageUrlByTermMap.get(r.term.trim().toLowerCase()) ?? null,
      }));
      setTableRows(
        parsed.length > 0
          ? parsed
          : [{ term: '', translation: '', exampleSentence: '', imageUrl: null }]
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

  const handleOpenEditGroup = (cls: Classroom) => {
    setEditGroupClass(cls);
    setEditGroupName(cls.name);
    setEditGroupLangPair(cls.languagePair);
    setEditGroupDesc(cls.description);
    setEditGroupVisibility(cls.visibility === 'public' ? 'public' : 'private');
    setEditGroupError(null);
    setGroupSaved(false);
  };

  const handleEditGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGroupClass) return;
    setEditGroupError(null);
    if (!editGroupName.trim()) {
      setEditGroupError(t.studio.classroomPlaceholder);
      return;
    }
    setSavingGroup(true);
    try {
      await onUpdateClass({
        classId: editGroupClass.id,
        name: editGroupName.trim(),
        languagePair: editGroupLangPair.trim(),
        description: editGroupDesc.trim(),
        visibility: editGroupVisibility,
      });
      setGroupSaved(true);
      window.setTimeout(() => {
        setEditGroupClass(null);
        setGroupSaved(false);
      }, 900);
    } catch (err) {
      setEditGroupError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleRemoveMember = async (cm: ClassMember) => {
    setRemoveMemberError(null);
    setRemovingMemberId(cm.id);
    try {
      await onRemoveMember({
        classId: cm.classId,
        memberId: cm.id,
        memberUserId: cm.userId,
      });
      setPendingRemoveMemberId(null);
    } catch (err) {
      setRemoveMemberError(err instanceof Error ? err.message : 'Error');
    } finally {
      setRemovingMemberId(null);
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
        imageUrl: v.imageUrl ?? null,
      }));
    setEditingPackageId(pkg.id);
    setTargetClassId(pkg.classId);
    setPkgTitle(pkg.title);
    setPkgDesc(pkg.description);
    setTargetLang(pkg.targetLang);
    setOcrLang(mapTargetLangToOcrLang(pkg.targetLang));
    setDueDate(pkg.dueDate ?? '');
    setTableRows(
      items.length > 0
        ? items
        : [{ term: '', translation: '', exampleSentence: '', imageUrl: null }]
    );
    setBulkText(serializeRowsToBulkText(items));
    setPkgError(null);
    setPkgSuccess(null);
    setNoImagesWarningOpen(false);
    window.requestAnimationFrame(() => {
      smoothScrollToElement(lessonEditorSectionRef.current);
      lessonTitleInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleRowWordImageUpload = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPkgError(null);
    try {
      const compressed = await compressWordImageFile(file);
      setTableRows((prev) => {
        const next = [...prev];
        if (!next[idx]) return prev;
        next[idx] = { ...next[idx], imageUrl: compressed };
        return next;
      });
      setNoImagesWarningOpen(false);
    } catch (err) {
      setPkgError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleCancelEdit = () => {
    setEditingPackageId(null);
    setPkgTitle('');
    setPkgDesc('');
    setDueDate('');
    setBulkText('');
    setTableRows([{ term: '', translation: '', exampleSentence: '', imageUrl: null }]);
    setPkgError(null);
    setNoImagesWarningOpen(false);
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

  const executeSavePackage = async () => {
    setPkgError(null);
    setPkgSuccess(null);
    setNoImagesWarningOpen(false);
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
      setTableRows([{ term: '', translation: '', exampleSentence: '', imageUrl: null }]);
    } catch (err) {
      setPkgError(err instanceof Error ? err.message : 'Error');
    } finally {
      setCreatingPkg(false);
    }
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

    if (customImageCount === 0 && !noImagesWarningOpen) {
      setNoImagesWarningOpen(true);
      window.requestAnimationFrame(() => {
        smoothScrollToElement(noImagesWarningRef.current, { extraGapPx: 24 });
      });
      return;
    }

    await executeSavePackage();
  };

  const handleGoBackToUploadImages = () => {
    setNoImagesWarningOpen(false);
    const switchingTab = inputTab !== 'table';
    if (switchingTab) {
      handleSwitchInputTab('table');
    }
    window.setTimeout(
      () => {
        smoothScrollToElement(tableContainerRef.current ?? lessonEditorSectionRef.current, {
          extraGapPx: 24,
        });
      },
      switchingTab ? 230 : 30
    );
  };

  const inspectedMembers = classMembers.filter(
    (cm) => cm.classId === activeInspectClassId
  );

  useEffect(() => {
    if (!editGroupClass) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditGroupClass(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editGroupClass]);

  const inputClass =
    'mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm';

  const selectClass =
    'mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm';

  return (
    <div className="pb-mobile-nav mx-auto max-w-[1440px] space-y-6 px-3.5 py-5 text-[#111815] sm:space-y-8 sm:px-8 sm:py-10">
      <div className="border-b border-[#e2e6e3] pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#15803d]">
          {t.nav.studio}
        </p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111815] sm:text-5xl">
          {t.studio.title}
        </h1>
        <p className="mt-2 text-sm text-[#5f6b65]">
          {t.studio.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <section className="editorial-card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-[#111815]">
              {t.studio.newClassroom}
            </h2>
            <form onSubmit={handleCreateClassSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="studio-class-name"
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.classroomName}
                </label>
                <input
                  id="studio-class-name"
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder={t.studio.classroomPlaceholder}
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="studio-lang-pair"
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.languagePair}
                </label>
                <input
                  id="studio-lang-pair"
                  type="text"
                  value={languagePair}
                  onChange={(e) => setLanguagePair(e.target.value)}
                  placeholder="English -> Spanish"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="studio-class-desc"
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.descriptionOpt}
                </label>
                <input
                  id="studio-class-desc"
                  type="text"
                  value={classDesc}
                  onChange={(e) => setClassDesc(e.target.value)}
                  placeholder={t.studio.descriptionPlaceholder}
                  className={inputClass}
                />
              </div>

              {classError && (
                <p role="alert" className="text-xs font-semibold text-[#dc2626]">
                  {classError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingClass}
                className="btn-pill-forest inline-flex h-11 w-full items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{creatingClass ? t.studio.creating : t.studio.createClassroom}</span>
              </button>
            </form>
          </section>

          <section className="editorial-card p-4 sm:p-6">
            <h2 className="text-xl font-bold text-[#111815]">
              {t.studio.yourClassrooms}
            </h2>

            {manageableClasses.length === 0 ? (
              <p className="mt-3 text-xs text-[#5f6b65]">
                {t.studio.noClassroomsYet}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#e2e6e3]">
                {manageableClasses.map((cls) => {
                  const memberCount = classMembers.filter((m) => m.classId === cls.id).length;
                  return (
                    <li key={cls.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-bold text-[#111815]">
                            {cls.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#5f6b65]">
                            {cls.languagePair} ·{' '}
                            <span className="tabular-nums font-bold text-[#15803d]">
                              {cls.joinCode}
                            </span>{' '}
                            · {t.studio.membersCount(memberCount)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyInvite(cls)}
                            aria-label={`${t.studio.invite} ${cls.name}`}
                            className="btn-pill-outline inline-flex min-h-[44px] items-center gap-1.5 px-3.5 text-xs font-semibold sm:min-h-[36px]"
                          >
                            {copiedId === cls.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#15803d]" />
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
                            onClick={() => handleOpenEditGroup(cls)}
                            data-testid={`edit-group-${cls.id}`}
                            aria-label={`${t.studio.editGroup} ${cls.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] transition-colors hover:bg-[#ede9fe] hover:text-[#4c1d95] sm:h-9 sm:w-9"
                          >
                            <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClass(cls.id)}
                            aria-label={`Delete ${cls.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] transition-colors hover:bg-[#fee2e2] hover:text-[#dc2626] sm:h-9 sm:w-9"
                          >
                            <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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

        {/* Right: Vocabulary Lesson Creator / Editor */}
        <section
          ref={lessonEditorSectionRef}
          data-testid="lesson-editor-section"
          className="editorial-card scroll-mt-24 p-4 sm:p-7 lg:col-span-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e6e3] pb-4">
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-[#111815]">
                {editingPackageId
                  ? `${t.studio.editingLessonPrefix} ${pkgTitle}`
                  : t.studio.bulkTitle}
              </h2>
              <p className="mt-1 text-xs text-[#5f6b65]">
                {t.studio.bulkSubtitle}
              </p>
            </div>
            {editingPackageId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="btn-pill-outline inline-flex min-h-[44px] items-center gap-1.5 px-3.5 text-xs font-semibold whitespace-nowrap sm:min-h-[36px]"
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
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.targetClassroom}
                </label>
                <select
                  id="pkg-class-select"
                  value={activeClassForPkg}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className={selectClass}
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
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.lessonTitle}
                </label>
                <input
                  ref={lessonTitleInputRef}
                  id="pkg-title"
                  type="text"
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder={t.studio.lessonPlaceholder}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="pkg-target-lang"
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.ttsLanguage}
                </label>
                <select
                  id="pkg-target-lang"
                  value={targetLang}
                  onChange={(e) => handleTargetLangChange(e.target.value)}
                  className={selectClass}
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
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.dueDateOpt}
                </label>
                <input
                  id="pkg-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="pkg-desc"
                  className="block text-xs font-semibold text-[#5f6b65]"
                >
                  {t.studio.shortNote}
                </label>
                <input
                  id="pkg-desc"
                  type="text"
                  value={pkgDesc}
                  onChange={(e) => setPkgDesc(e.target.value)}
                  placeholder={t.studio.notePlaceholder}
                  className={inputClass}
                />
              </div>
            </div>

            {/* 3 Input Modes */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <LayoutGroup id={inputTabGroupId}>
                  <div
                    className="flex w-full flex-wrap gap-1 rounded-[1.25rem] bg-[#f5f6f4] p-1 sm:inline-flex sm:w-auto sm:rounded-full"
                    role="tablist"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputTab === 'bulk'}
                      onClick={() => handleSwitchInputTab('bulk')}
                      className={`relative min-h-[44px] flex-1 overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:flex-none ${
                        inputTab === 'bulk'
                          ? 'text-[#ffffff]'
                          : 'text-[#5f6b65] hover:text-[#111815]'
                      }`}
                    >
                      {inputTab === 'bulk' && (
                        <SlidingPill
                          layoutId={`${inputTabGroupId}-pill`}
                          activeColor="#0e3b2c"
                          className="rounded-full"
                        />
                      )}
                      <span className="relative z-10">{t.studio.tabBulk}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputTab === 'table'}
                      onClick={() => handleSwitchInputTab('table')}
                      className={`relative inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:flex-none ${
                        inputTab === 'table'
                          ? 'text-[#ffffff]'
                          : 'text-[#5f6b65] hover:text-[#111815]'
                      }`}
                    >
                      {inputTab === 'table' && (
                        <SlidingPill
                          layoutId={`${inputTabGroupId}-pill`}
                          activeColor="#0e3b2c"
                          className="rounded-full"
                        />
                      )}
                      <Table className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                      <span className="relative z-10">{t.studio.tabTable}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputTab === 'photo'}
                      onClick={() => handleSwitchInputTab('photo')}
                      className={`relative inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:flex-none ${
                        inputTab === 'photo'
                          ? 'text-[#ffffff]'
                          : 'text-[#5f6b65] hover:text-[#111815]'
                      }`}
                    >
                      {inputTab === 'photo' && (
                        <SlidingPill
                          layoutId={`${inputTabGroupId}-pill`}
                          activeColor="#4c1d95"
                          className="rounded-full"
                        />
                      )}
                      <Camera className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                      <span className="relative z-10">{t.studio.tabPhoto}</span>
                    </button>
                  </div>
                </LayoutGroup>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#0e3b2c]">
                    {t.studio.parsedPairs(activeDraftItems.length)}
                  </span>
                  {customImageCount > 0 && (
                    <span className="tabular-nums rounded-full bg-[#ede9fe] px-3 py-1 text-xs font-bold text-[#4c1d95]">
                      {t.studio.customImagesCount(customImageCount)}
                    </span>
                  )}
                </div>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {inputTab === 'bulk' && (
                  <motion.div
                    key="tab-bulk"
                    initial={{ opacity: 0, x: tabDirection >= 0 ? 14 : -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: tabDirection >= 0 ? -14 : 14 }}
                    transition={CONTENT_SLIDE_TRANSITION}
                  >
                    <label htmlFor="pkg-bulk-input" className="sr-only">
                      {t.studio.vocabPairs}
                    </label>
                    <textarea
                      id="pkg-bulk-input"
                      rows={6}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={'term - translation - optional example\nterm\ttranslation'}
                      className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-4 text-base leading-relaxed text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-xs"
                    />
                  </motion.div>
                )}

                {inputTab === 'table' && (
                  <motion.div
                    key="tab-table"
                    initial={{ opacity: 0, x: tabDirection >= 0 ? 14 : -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: tabDirection >= 0 ? -14 : 14 }}
                    transition={CONTENT_SLIDE_TRANSITION}
                    ref={tableContainerRef}
                    className="space-y-2.5"
                  >
                  <p className="text-[11px] font-medium text-[#5f6b65]">
                    {t.studio.imageUploadHint}
                  </p>
                  <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-2xl border border-[#e2e6e3] bg-[#ffffff]">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="border-b border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65]">
                        <tr>
                          <th className="px-3 py-2 font-bold">{t.studio.termHeader}</th>
                          <th className="px-3 py-2 font-bold">{t.studio.translationHeader}</th>
                          <th className="px-3 py-2 font-bold">{t.studio.exampleHeader}</th>
                          <th className="px-3 py-2 font-bold">{t.studio.imageHeader}</th>
                          <th className="w-11 px-1 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e6e3]">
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
                                className="w-full rounded-xl border border-[#e2e6e3] bg-[#f5f6f4] px-2.5 py-2 text-base text-[#111815] outline-none focus:border-[#7c3aed] focus:bg-[#ffffff] md:py-1.5 md:text-xs"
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
                                className="w-full rounded-xl border border-[#e2e6e3] bg-[#f5f6f4] px-2.5 py-2 text-base text-[#111815] outline-none focus:border-[#7c3aed] focus:bg-[#ffffff] md:py-1.5 md:text-xs"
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
                                className="w-full rounded-xl border border-[#e2e6e3] bg-[#f5f6f4] px-2.5 py-2 text-base text-[#111815] outline-none focus:border-[#7c3aed] focus:bg-[#ffffff] md:py-1.5 md:text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              {isSafeImageUrl(row.imageUrl) ? (
                                <div className="flex items-center gap-1.5">
                                  <img
                                    src={row.imageUrl!}
                                    alt={row.term || 'Word preview'}
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[#e2e6e3] object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...tableRows];
                                      next[idx] = { ...next[idx], imageUrl: null };
                                      setTableRows(next);
                                    }}
                                    aria-label={`${t.studio.removeImage} ${row.term}`}
                                    title={t.studio.removeImage}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] hover:border-[#dc2626] hover:bg-[#fee2e2] hover:text-[#dc2626]"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-2.5 py-1 text-[11px] font-semibold text-[#5f6b65] transition-colors hover:border-[#7c3aed] hover:text-[#4c1d95]">
                                  <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span className="whitespace-nowrap">{t.studio.uploadImage}</span>
                                  <input
                                    type="file"
                                    data-testid={`word-image-input-${idx}`}
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    onChange={(e) => handleRowWordImageUpload(idx, e)}
                                    className="sr-only"
                                  />
                                </label>
                              )}
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = tableRows.filter((_, i) => i !== idx);
                                  setTableRows(
                                    next.length > 0
                                      ? next
                                      : [{ term: '', translation: '', exampleSentence: '', imageUrl: null }]
                                  );
                                }}
                                aria-label="Remove row"
                                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] hover:bg-[#fee2e2] hover:text-[#dc2626] sm:h-8 sm:w-8"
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
                        { term: '', translation: '', exampleSentence: '', imageUrl: null },
                      ])
                    }
                    className="btn-pill-outline inline-flex min-h-[44px] items-center gap-1.5 px-4 text-xs font-semibold sm:min-h-[36px]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.studio.addRow}</span>
                  </button>
                </motion.div>
              )}

              {inputTab === 'photo' && (
                <motion.div
                  key="tab-photo"
                  initial={{ opacity: 0, x: tabDirection >= 0 ? 14 : -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: tabDirection >= 0 ? -14 : 14 }}
                  transition={CONTENT_SLIDE_TRANSITION}
                  className="space-y-4 rounded-2xl border border-dashed border-[#7c3aed]/40 bg-[#f5f6f4] p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#111815]">
                        {t.studio.photoUploadTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5f6b65]">
                        {t.studio.photoUploadHint}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={t.studio.ocrLangLabel}
                        value={ocrLang}
                        onChange={(e) => setOcrLang(e.target.value)}
                        className="min-h-[44px] rounded-full border border-[#e2e6e3] bg-[#ffffff] px-3 py-1.5 text-base text-[#111815] outline-none sm:min-h-[38px] md:text-xs"
                      >
                        {OCR_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <label className="btn-pill-violet inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-4 text-xs sm:min-h-[38px]">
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
                      <p className="tabular-nums text-xs font-bold text-[#15803d]">
                        {t.studio.ocrProcessing(ocrProgress)}
                      </p>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e6e3]">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-[#15803d] to-[#7c3aed]"
                          initial={false}
                          animate={{ width: `${ocrProgress}%` }}
                          transition={{ duration: 0.16 }}
                        />
                      </div>
                    </div>
                  )}

                  {ocrMessage && (
                    <p className="text-xs font-medium text-[#5f6b65]">
                      {ocrMessage}
                    </p>
                  )}

                  {ocrRawText && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowOcrRaw((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#5f6b65] hover:text-[#111815]"
                      >
                        <span>{t.studio.ocrRawTextToggle}</span>
                        {showOcrRaw ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <AnimatePresence initial={false}>
                        {showOcrRaw && (
                          <motion.div
                            key="ocr-raw-drawer"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={ACCORDION_TRANSITION}
                            className="overflow-hidden"
                          >
                            <textarea
                              rows={4}
                              value={ocrRawText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setOcrRawText(val);
                                setOcrPreviewRows(parseOcrVocabulary(val));
                              }}
                              className="mt-2 w-full rounded-2xl border border-[#e2e6e3] bg-[#ffffff] p-2.5 text-xs text-[#111815] outline-none"
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {ocrPreviewRows.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#111815]">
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
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#15803d]"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{t.studio.addRow}</span>
                        </button>
                      </div>

                      <div className="max-h-56 overflow-x-auto overflow-y-auto rounded-2xl border border-[#e2e6e3] bg-[#ffffff]">
                        <table className="w-full min-w-[400px] text-left text-xs">
                          <thead className="border-b border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65]">
                            <tr>
                              <th className="px-2.5 py-1.5 font-bold">{t.studio.termHeader}</th>
                              <th className="px-2.5 py-1.5 font-bold">
                                {t.studio.translationHeader}
                              </th>
                              <th className="w-11 px-1 py-1.5" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e2e6e3]">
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
                                    className="w-full rounded-lg border border-[#e2e6e3] bg-[#f5f6f4] px-2 py-1.5 text-base text-[#111815] md:py-1 md:text-xs"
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
                                    className="w-full rounded-lg border border-[#e2e6e3] bg-[#f5f6f4] px-2 py-1.5 text-base text-[#111815] md:py-1 md:text-xs"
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
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] hover:bg-[#fee2e2] hover:text-[#dc2626] sm:h-8 sm:w-8"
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
                        className="btn-pill-forest inline-flex min-h-[44px] items-center gap-1.5 px-4 text-xs font-semibold sm:min-h-[38px]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.studio.ocrAddToLesson}</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            {pkgError && (
              <p role="alert" className="text-xs font-semibold text-[#dc2626]">
                {pkgError}
              </p>
            )}
            {pkgSuccess && (
              <p role="status" className="text-xs font-semibold text-[#15803d]">
                {pkgSuccess}
              </p>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {noImagesWarningOpen ? (
                <motion.div
                  key="pkg-no-images-warn"
                  ref={noImagesWarningRef}
                  data-testid="no-images-warning"
                  role="alertdialog"
                  aria-labelledby="no-images-warning-title"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={CONTENT_SLIDE_TRANSITION}
                  className="overflow-hidden rounded-2xl border-2 border-[#dc2626] bg-[#fef2f2] shadow-md"
                >
                  <div className="flex items-center gap-2.5 bg-[#dc2626] px-4 py-3 text-[#ffffff]">
                    <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <h3 id="no-images-warning-title" className="text-sm font-bold leading-snug">
                      {t.studio.noImagesWarningTitle}
                    </h3>
                  </div>
                  <div className="space-y-4 p-4">
                    <p className="text-xs font-semibold leading-relaxed text-[#7f1d1d] sm:text-sm">
                      {t.studio.noImagesWarningBody}
                    </p>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <button
                        type="button"
                        data-testid="no-images-go-back-btn"
                        onClick={handleGoBackToUploadImages}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#dc2626] bg-[#ffffff] px-4 py-2 text-xs font-bold text-[#b91c1c] transition-colors hover:bg-[#fee2e2]"
                      >
                        <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{t.studio.noImagesGoUploadBtn}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="no-images-confirm-submit-btn"
                        disabled={creatingPkg}
                        onClick={executeSavePackage}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#dc2626] px-4 py-2 text-xs font-bold text-[#ffffff] transition-colors hover:bg-[#b91c1c] disabled:opacity-50"
                      >
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {creatingPkg ? t.studio.publishing : t.studio.noImagesConfirmBtn}
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="pkg-submit-btn"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={CONTENT_SLIDE_TRANSITION}
                >
                  <button
                    type="submit"
                    disabled={creatingPkg}
                    data-testid="studio-submit-lesson-btn"
                    className="btn-pill-forest inline-flex h-12 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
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
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </section>
      </div>

      {/* Published Lessons & Class Roster Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="editorial-card p-4 sm:p-6 lg:col-span-6">
          <h2 className="text-xl font-bold text-[#111815]">
            {t.studio.publishedLessons}
          </h2>
          {manageablePackages.length === 0 ? (
            <p className="mt-3 text-xs text-[#5f6b65]">
              {t.studio.noLessonsYet}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#e2e6e3]">
              {manageablePackages.map((pkg) => {
                const pkgItems = vocabItems
                  .filter((v) => v.packageId === pkg.id)
                  .sort((a, b) => a.position - b.position);
                const clsName = classes.find((c) => c.id === pkg.classId)?.name ?? '';
                const isExpanded = expandedLessonId === pkg.id;

                return (
                  <li key={pkg.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#111815]">
                          {pkg.title}
                        </p>
                        <p className="text-xs text-[#5f6b65]">
                          {clsName} · {pkg.targetLang} ·{' '}
                          <span className="tabular-nums font-semibold text-[#0e3b2c]">
                            {t.studio.itemsCount(pkgItems.length)}
                          </span>
                          {pkg.dueDate ? ` · ${t.dashboard.duePrefix(pkg.dueDate)}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {onLaunchLiveForPackage && pkgItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onLaunchLiveForPackage(pkg)}
                            data-testid={`studio-launch-live-${pkg.id}`}
                            className="btn-pill-lime inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-bold whitespace-nowrap sm:min-h-[36px]"
                          >
                            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.liveArena.launchFromStudio}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLessonId(isExpanded ? null : pkg.id)
                          }
                          aria-label={isExpanded ? t.dashboard.hideWords : t.dashboard.viewWords}
                          className="btn-pill-outline inline-flex min-h-[44px] items-center gap-1 px-3 text-xs font-semibold sm:min-h-[36px]"
                        >
                          <span>{isExpanded ? t.dashboard.hideWords : t.dashboard.viewWords}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditLesson(pkg)}
                          data-testid={`edit-lesson-${pkg.id}`}
                          aria-label={`${t.studio.editLesson} ${pkg.title}`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] transition-colors hover:bg-[#ede9fe] hover:text-[#4c1d95] sm:h-9 sm:w-9"
                        >
                          <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePackage(pkg.id)}
                          aria-label={`Delete ${pkg.title}`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#5f6b65] transition-colors hover:bg-[#fee2e2] hover:text-[#dc2626] sm:h-9 sm:w-9"
                        >
                          <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded && pkgItems.length > 0 && (
                        <motion.div
                          key={`lesson-words-${pkg.id}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={ACCORDION_TRANSITION}
                          className="overflow-hidden"
                        >
                          <ul className="mt-3 divide-y divide-[#e2e6e3] rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2">
                            {pkgItems.map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-2 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  {isSafeImageUrl(item.imageUrl) && (
                                    <img
                                      src={item.imageUrl!}
                                      alt={item.term}
                                      className="h-7 w-7 shrink-0 rounded-lg border border-[#e2e6e3] object-cover"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <span className="font-semibold text-[#111815]">
                                      {item.term}
                                    </span>
                                    <span className="mx-1.5 text-[#5f6b65]/50">—</span>
                                    <span className="font-medium text-[#5f6b65]">
                                      {item.translation}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => speakWord(item.term, pkg.targetLang)}
                                  aria-label={`${t.practice.pronounce} ${item.term}`}
                                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] transition-colors hover:bg-[#0e3b2c] hover:text-[#ffffff] sm:h-8 sm:w-8"
                                >
                                  <Volume2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="editorial-card p-4 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#111815]">
              {t.studio.studentProgress}
            </h2>
            {manageableClasses.length > 0 && (
              <select
                aria-label={t.studio.studentProgress}
                value={activeInspectClassId}
                onChange={(e) => setSelectedInspectClassId(e.target.value)}
                className="min-h-[44px] rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-1.5 text-base font-semibold text-[#111815] outline-none sm:min-h-[36px] md:text-xs"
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
              <Users className="h-6 w-6 text-[#5f6b65]" aria-hidden="true" />
              <p className="mt-2 text-xs text-[#5f6b65]">
                {t.studio.shareInviteHint}
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#e2e6e3]">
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
                    className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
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
                        <p className="truncate font-bold text-[#111815]">
                          {prof.displayName}
                        </p>
                        <p className="text-xs text-[#5f6b65]">
                          {t.studio.completedSessions(userSessions)} ·{' '}
                          <span className="tabular-nums font-semibold text-[#7c3aed]">
                            {prof.dailyStreak}
                            {t.common.daysShort}
                          </span>{' '}
                          {t.studio.streakLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#0e3b2c]">
                        {cm.classPoints} {t.common.pts}
                      </span>
                      {cm.userId !== currentUser.id && (
                        <AnimatePresence mode="wait" initial={false}>
                          {pendingRemoveMemberId === cm.id ? (
                            <motion.div
                              key="confirm-rm"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={CONTENT_SLIDE_TRANSITION}
                              className="flex items-center gap-1"
                            >
                              <button
                                type="button"
                                disabled={removingMemberId === cm.id}
                                onClick={() => handleRemoveMember(cm)}
                                className="inline-flex min-h-[36px] items-center rounded-full bg-[#dc2626] px-2.5 text-[11px] font-bold text-[#ffffff] transition-opacity disabled:opacity-50"
                              >
                                {t.studio.confirmRemoveAction}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingRemoveMemberId(null)}
                                aria-label={t.common.close}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e2e6e3] text-[#5f6b65] hover:text-[#111815]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="idle-rm"
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 8 }}
                              transition={CONTENT_SLIDE_TRANSITION}
                            >
                              <button
                                type="button"
                                onClick={() => setPendingRemoveMemberId(cm.id)}
                                aria-label={`${t.studio.removeMember} ${prof.displayName}`}
                                className="inline-flex min-h-[36px] items-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-2.5 text-[11px] font-semibold text-[#5f6b65] transition-colors hover:border-[#dc2626] hover:bg-[#fee2e2] hover:text-[#dc2626]"
                              >
                                {t.studio.removeMember}
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {removeMemberError && (
            <p role="alert" className="mt-3 text-xs font-semibold text-[#dc2626]">
              {removeMemberError}
            </p>
          )}
        </section>
      </div>

      {/* Edit Group Modal */}
      <AnimatePresence>
        {editGroupClass && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-group-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditGroupClass(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-[#111815] sm:p-6"
            >
            <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-3.5">
              <h3 id="edit-group-modal-title" className="text-lg font-bold text-[#111815]">
                {t.studio.editGroupTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditGroupClass(null)}
                aria-label={t.common.close}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#5f6b65] hover:bg-[#f5f6f4] hover:text-[#111815]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditGroupSubmit} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="edit-group-name" className="block text-xs font-semibold text-[#5f6b65]">
                  {t.studio.classroomName}
                </label>
                <input
                  id="edit-group-name"
                  type="text"
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="edit-group-lang" className="block text-xs font-semibold text-[#5f6b65]">
                  {t.studio.languagePair}
                </label>
                <input
                  id="edit-group-lang"
                  type="text"
                  value={editGroupLangPair}
                  onChange={(e) => setEditGroupLangPair(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="edit-group-desc" className="block text-xs font-semibold text-[#5f6b65]">
                  {t.studio.descriptionOpt}
                </label>
                <input
                  id="edit-group-desc"
                  type="text"
                  value={editGroupDesc}
                  onChange={(e) => setEditGroupDesc(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="edit-group-vis" className="block text-xs font-semibold text-[#5f6b65]">
                  {t.studio.groupVisibilityLabel}
                </label>
                <select
                  id="edit-group-vis"
                  value={editGroupVisibility}
                  onChange={(e) =>
                    setEditGroupVisibility(e.target.value === 'public' ? 'public' : 'private')
                  }
                  className={selectClass}
                >
                  <option value="private">{t.studio.visibilityPrivate}</option>
                  <option value="public">{t.studio.visibilityPublic}</option>
                </select>
              </div>

              {editGroupError && (
                <p role="alert" className="text-xs font-semibold text-[#dc2626]">
                  {editGroupError}
                </p>
              )}
              {groupSaved && (
                <p role="status" className="text-xs font-semibold text-[#15803d]">
                  {t.studio.groupUpdatedSuccess}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditGroupClass(null)}
                  className="btn-pill-outline min-h-[44px] px-4 text-xs font-semibold"
                >
                  {t.common.close}
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="btn-pill-forest min-h-[44px] px-5 text-xs font-semibold uppercase tracking-[0.08em] disabled:opacity-50"
                >
                  {savingGroup ? t.studio.creating : t.studio.saveGroupChanges}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
