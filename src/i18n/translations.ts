import type { AppLanguage } from '../types';

export interface Translations {
  common: {
    appName: string;
    loading: string;
    pts: string;
    daysShort: string;
    save: string;
    cancel: string;
    close: string;
    done: string;
    on: string;
    off: string;
    you: string;
    online: string;
    offline: string;
  };
  nav: {
    dashboard: string;
    packages: string;
    leaderboard: string;
    live: string;
    liveShort: string;
    studio: string;
    settings: string;
    startPractice: string;
    signOutShort: string;
    switchToLight: string;
    switchToDark: string;
  };
  auth: {
    heroTitle: string;
    heroSubtitle: string;
    statModes: string;
    statFreeze: string;
    statPwa: string;
    inviteDetected: string;
    signIn: string;
    createAccount: string;
    displayName: string;
    displayNamePlaceholder: string;
    emailAddress: string;
    emailPlaceholder: string;
    password: string;
    passwordPlaceholder: string;
    authenticating: string;
    invalidEmail: string;
    passwordMin: string;
    authFailed: string;
    previewAccounts: string;
    studentDemo: string;
    teacherDemo: string;
    forgotPassword: string;
    resetTitle: string;
    resetSubtitle: string;
    sendResetLink: string;
    sendingReset: string;
    resetEmailSent: string;
    backToSignIn: string;
    recoveryTitle: string;
    recoverySubtitle: string;
    newPassword: string;
    confirmPassword: string;
    passwordMismatch: string;
    saveNewPassword: string;
    savingPassword: string;
  };
  dashboard: {
    activeClasses: (count: number) => string;
    vocabLessons: (count: number) => string;
    continueWith: (title: string) => string;
    joinToBegin: string;
    defaultPkgDesc: string;
    noClassDesc: string;
    startPractice: string;
    dailyStreak: string;
    freezesCount: (count: number) => string;
    consecutiveDays: (count: number) => string;
    nextFreeze: string;
    streakHint: string;
    allClassrooms: string;
    joinPlaceholder: string;
    joinClass: string;
    joining: string;
    joinedSuccess: (code: string) => string;
    enterCodeError: string;
    assignedSets: string;
    setsCount: (count: number) => string;
    emptyTitle: string;
    emptySubtitle: string;
    cardsCount: (count: number) => string;
    duePrefix: (date: string) => string;
    mastery: string;
    bestPrefix: (acc: number) => string;
    practiceSet: string;
    practiceMistakes: string;
    mistakesReadyCount: (count: number) => string;
    mistakesEmpty: string;
    mistakesPkgTitle: string;
    mistakesPkgDesc: string;
    viewWords: string;
    hideWords: string;
    difficultyLabel: string;
    mode1Pt: string;
    mode2Pt: string;
    subChoice: string;
    subMatch: string;
    completedCount: (count: number) => string;
    modes: {
      mixed: string;
      flashcard: string;
      multiple_choice: string;
      smart_translate: string;
      letter_builder: string;
      speed_match: string;
    };
  };
  practice: {
    exit: string;
    remaining: (count: number) => string;
    reviewRetry: string;
    speedMatchTitle: string;
    speedMatchHint: string;
    flashcardFlipHint: string;
    translationLabel: string;
    pronounce: string;
    stillLearning: string;
    knowIt: string;
    selectTranslation: string;
    typeTranslation: string;
    accents: string;
    lenient: string;
    strict: string;
    typePlaceholder: string;
    checkAnswer: string;
    exactMatch: string;
    charComparison: string;
    expected: string;
    continueBtn: string;
    tapTilesHint: string;
    tapTilesPlaceholder: string;
    backspace: string;
    startsWith: string;
    sessionComplete: string;
    syncingProgress: string;
    progressSaved: string;
    lexiPoints: string;
    accuracy: string;
    peakCombo: string;
    practiceAgain: string;
    backToDashboard: string;
    streakCount: (count: number) => string;
    nextMilestoneHint: (remaining: number, bonus: number) => string;
    milestoneToast: (streak: number, bonus: number) => string;
    totalScore: string;
    streakBonusLabel: string;
    unlimitedRepeatsHint: string;
    matchRoundLabel: (current: number, total: number) => string;
    switchFormatChoice: string;
    switchFormatMatch: string;
    mode1PtBadge: string;
    mode2PtBadge: string;
    mode3PtBadge: string;
    firstCompletionLocked: string;
    firstCompletionBadge: string;
    saveAndExit: string;
    sliderOnePt: string;
    sliderTwoPts: string;
    sliderOnePtGames: string;
    sliderTwoPtsTyping: string;
    cantListenNow: string;
    listenAndTypePrompt: string;
    typeCorrectTranslation: string;
    chooseCorrectTranslation: string;
    chooseCorrectSpelling: string;
    findAllPairs: string;
    matchCorrectPair: string;
    fillMissingLetters: string;
    whatsInPicture: string;
    playAudio: string;
    autoPlayAudio: string;
    clearWord: string;
    autoPlayAudioLabel: string;
    visualRevealHint: string;
    visualPromptTitle: string;
    saveExitLockedWarning: string;
    exitWithoutSavingBtn: string;
    pointsUnlockAt50Hint: (pct: number) => string;
    pendingPointsHint: (pts: number) => string;
    checkpointReached: (pct: number, mastered: number, total: number) => string;
    checkpointProgressLabel: (pct: number, mastered: number, total: number) => string;
    modeTypeLabels: {
      A_choice: string;
      B_spelling: string;
      C_pexeso: string;
      D_pairs: string;
      E_missing_letters: string;
      F_visual: string;
      G_typing: string;
      H_listening: string;
    };
    modeLabels: {
      flashcard: string;
      multiple_choice: string;
      smart_translate: string;
      letter_builder: string;
      speed_match: string;
    };
  };
  classroomUi: {
    myNotes: string;
    notesPlaceholder: string;
    notesSaved: string;
    practiceSectionTitle: string;
    myOverviewTitle: string;
    wordOfDay: string;
    wordOfDayDone: string;
    quickGames: string;
    gamesAvailable: (count: number) => string;
    aiStories: string;
    aiStoriesSub: string;
    activeDays: string;
    todayEarned: (pts: number) => string;
    myCharts: string;
    chartsSub: string;
    packageListTitle: string;
    filterPlaceholder: string;
    repeatBanner: string;
    tabToComplete: (count: number) => string;
    tabForPractice: (count: number) => string;
    tabToCompleteFull: (count: number) => string;
    tabForPracticeFull: (count: number) => string;
    completedBadge: string;
    uncompletedTag: string;
    launchLessonBtn: string;
    practiceBtn: string;
    wordListTitle: string;
    legendUnstarted: string;
    legendCurrent: string;
    legendCompleted: string;
    showLabel: string;
    showAll: string;
    practiceMultipleBtn: string;
    practiceSelectedBtn: (count: number) => string;
    cancelMultiSelect: string;
    selectAtLeastOne: string;
    classLeaderboardTitle: string;
    yourPlace: (rank: number, total: number) => string;
    yourRankShort: string;
    viewFullLeaderboard: string;
    backBtn: string;
    mistakesQuickLabel: string;
    joinClassTitle: string;
    chartsModalTitle: string;
    totalMasteredLabel: string;
    bestAccuracyLabel: string;
    sessionsCompletedLabel: string;
    storyModalTitle: string;
    nextStoryCard: string;
    emptyCompletedTitle: string;
    emptyCompletedSubtitle: string;
    emptyToCompleteTitle: string;
    emptyToCompleteSubtitle: string;
    classLabelPrefix: string;
    unlimitedHeroSub: string;
    checkpointProgress: (mastered: number, total: number, pct: number) => string;
    quickGameRequiresImages: string;
  };
  leaderboard: {
    title: string;
    subtitle: string;
    thisWeek: string;
    allTime: string;
    emptyTitle: string;
    emptySubtitle: string;
    colRank: string;
    colLearner: string;
    colStreak: string;
    colPoints: string;
  };
  studio: {
    title: string;
    subtitle: string;
    newClassroom: string;
    classroomName: string;
    classroomPlaceholder: string;
    languagePair: string;
    descriptionOpt: string;
    descriptionPlaceholder: string;
    createClassroom: string;
    creating: string;
    yourClassrooms: string;
    noClassroomsYet: string;
    membersCount: (count: number) => string;
    invite: string;
    copied: string;
    bulkTitle: string;
    bulkSubtitle: string;
    targetClassroom: string;
    noClassroomsAvailable: string;
    lessonTitle: string;
    lessonPlaceholder: string;
    ttsLanguage: string;
    dueDateOpt: string;
    shortNote: string;
    notePlaceholder: string;
    vocabPairs: string;
    parsedPairs: (count: number) => string;
    publishLesson: string;
    publishing: string;
    publishedSuccess: (count: number) => string;
    publishedLessons: string;
    noLessonsYet: string;
    itemsCount: (count: number) => string;
    studentProgress: string;
    shareInviteHint: string;
    completedSessions: (count: number) => string;
    streakLabel: string;
    editLesson: string;
    editingLessonPrefix: string;
    saveLessonChanges: string;
    cancelEdit: string;
    updatedSuccess: (count: number) => string;
    tabBulk: string;
    tabTable: string;
    tabPhoto: string;
    addRow: string;
    termHeader: string;
    translationHeader: string;
    exampleHeader: string;
    photoUploadTitle: string;
    photoUploadHint: string;
    choosePhoto: string;
    ocrLangLabel: string;
    ocrProcessing: (pct: number) => string;
    ocrNoPairsFound: string;
    ocrParsedInfo: (count: number) => string;
    ocrAddToLesson: string;
    ocrRawTextToggle: string;
    editGroup: string;
    editGroupTitle: string;
    groupVisibilityLabel: string;
    visibilityPrivate: string;
    visibilityPublic: string;
    saveGroupChanges: string;
    groupUpdatedSuccess: string;
    removeMember: string;
    confirmRemoveMember: string;
    confirmRemoveAction: string;
    memberRemovedSuccess: string;
    imageHeader: string;
    uploadImage: string;
    removeImage: string;
    imageUploadHint: string;
    customImagesCount: (count: number) => string;
    noImagesWarningTitle: string;
    noImagesWarningBody: string;
    noImagesGoUploadBtn: string;
    noImagesConfirmBtn: string;
  };
  settings: {
    title: string;
    profileSectionTitle: string;
    profileSectionDesc: string;
    displayNameLabel: string;
    updateNameBtn: string;
    nameUpdated: string;
    newPasswordLabel: string;
    confirmPasswordLabel: string;
    updatePasswordBtn: string;
    passwordUpdated: string;
    emailLabel: string;
    updateEmailBtn: string;
    emailUpdated: string;
    emailConfirmSent: string;
    ownerEmailWarning: string;
    appearance: string;
    appearanceDesc: string;
    lightMode: string;
    darkMode: string;
    language: string;
    languageDesc: string;
    audioFeedback: string;
    audioFeedbackDesc: string;
    enabled: string;
    muted: string;
    smartAccents: string;
    smartAccentsDesc: string;
    installApp: string;
    installAppDesc: string;
    accountSession: string;
    accountSessionDesc: string;
    signOut: string;
    controlCenterTitle: string;
    controlCenterDesc: string;
    registeredUsers: (count: number) => string;
    teacherRole: string;
    adjustStats: string;
    pointDelta: string;
    setStreak: string;
    allClassrooms: (count: number) => string;
    instructor: string;
    codeLabel: string;
    deleteUserGlobally: string;
    confirmDeleteUser: string;
    confirmDeleteUserAction: string;
    userDeletedSuccess: string;
  };
  stealth: {
    title: string;
    currentTotal: string;
    weekly: string;
    pointDeltaLabel: string;
    dailyStreakLabel: string;
    syncToClass: string;
    globalOnly: string;
    applyUpdate: string;
    applying: string;
    balanceUpdated: string;
    modifiersTitle: string;
    autoHint: string;
    autoHintDesc: string;
    streakShield: string;
    streakShieldDesc: string;
    pointMultiplier: string;
    pointMultiplierDesc: string;
    liveAlerts: string;
    liveAlertsDesc: string;
    isNowOnline: string;
  };
  pwa: {
    installApp: string;
    installIOS: string;
    addToHome: string;
    guideTitle: string;
    guideIntro: string;
    guideStep1: string;
    guideStep2: string;
    offlineMsg: string;
  };
  liveArena: {
    title: string;
    subtitle: string;
    hostModeTitle: string;
    hostModeDesc: string;
    joinModeTitle: string;
    joinModeDesc: string;
    pinLabel: string;
    pinPlaceholder: string;
    nicknameLabel: string;
    nicknamePlaceholder: string;
    joinBtn: string;
    joiningBtn: string;
    rejoinBanner: (pin: string) => string;
    rejoinBtn: string;
    selectSetLabel: string;
    noEligibleSets: string;
    emptySetError: string;
    timerLabel: string;
    questionCountLabel: string;
    allWordsCount: (count: number) => string;
    modesLabel: string;
    modeChoiceTranslation: string;
    modeChoiceReverse: string;
    modeAudioChoice: string;
    modeImageChoice: string;
    modeQuickType: string;
    lateJoinLabel: string;
    autoAudioLabel: string;
    launchRoomBtn: string;
    launchingRoomBtn: string;
    launchFromStudio: string;
    roomPinHeading: string;
    copyLinkBtn: string;
    linkCopied: string;
    scanToJoin: string;
    playersConnected: (count: number) => string;
    waitingForPlayers: string;
    kickPlayer: string;
    startGameBtn: string;
    closeRoomBtn: string;
    roomClosedNotice: string;
    kickedNotice: string;
    leaveRoomBtn: string;
    questionProgress: (current: number, total: number) => string;
    getReady: string;
    unlockingSoon: string;
    answersSubmitted: (answered: number, total: number) => string;
    playPronunciation: string;
    muteAudio: string;
    unmuteAudio: string;
    endRoundEarly: string;
    nextQuestionBtn: string;
    showPodiumBtn: string;
    correctAnswerLabel: string;
    topStandingsTitle: string;
    playerWaitTitle: string;
    playerWaitHint: string;
    answerLockedTitle: string;
    answerLockedHint: string;
    quickTypePlaceholder: string;
    submitAnswerBtn: string;
    correctFeedback: (pts: number) => string;
    incorrectFeedback: string;
    timeoutFeedback: string;
    streakFeedback: (streak: number) => string;
    rankFeedback: (rank: number, total: number) => string;
    totalPointsLabel: (pts: number) => string;
    podiumTitle: string;
    podiumSubtitle: string;
    fullStandingsTitle: string;
    reviewWordsTitle: string;
    reviewWordsEmpty: string;
    personalStatsTitle: string;
    accuracyLabel: string;
    bestStreakLabel: string;
    avgSpeedLabel: string;
    playAgainBtn: string;
    backToHubBtn: string;
    shortcutsHint: string;
    syncMistakesNote: string;
    showQrBtn: string;
    hideQrBtn: string;
    miniGames: {
      widgetTitle: string;
      widgetSubtitle: string;
      showBtn: string;
      hideBtn: string;
      scoreLabel: string;
      bestLabel: string;
      comboLabel: string;
      livesLabel: string;
      playAgainBtn: string;
      flappyTitle: string;
      flappyHint: string;
      flappyStartBtn: string;
      flappyFlapBtn: string;
      runnerTitle: string;
      runnerHint: string;
      runnerStartBtn: string;
      runnerJumpBtn: string;
      runnerDuckBtn: string;
      reflexTitle: string;
      reflexHint: string;
      reflexStartBtn: string;
      reflexPromptPrefix: string;
    };
    errors: {
      pinInvalid: string;
      nicknameRequired: string;
      sessionNotFound: string;
      sessionClosed: string;
      lateJoinLocked: string;
      alreadyKicked: string;
      duplicateNickname: string;
      unauthorizedHost: string;
      roundClosed: string;
      createFailed: string;
      packageNotFound: string;
      serviceUnavailable: string;
      joinFailed: string;
    };
  };
}

const cs: Translations = {
  common: {
    appName: 'Avox',
    loading: 'Načítání Avox...',
    pts: 'b.',
    daysShort: 'd',
    save: 'Uložit',
    cancel: 'Zrušit',
    close: 'Zavřít',
    done: 'Hotovo',
    on: 'ZAP',
    off: 'VYP',
    you: 'Vy',
    online: 'Online',
    offline: 'Offline',
  },
  nav: {
    dashboard: 'Přehled',
    packages: 'Balíčky',
    leaderboard: 'Žebříček',
    live: 'Live Aréna',
    liveShort: 'Live',
    studio: 'Správa třídy',
    settings: 'Nastavení',
    startPractice: 'Procvičovat',
    signOutShort: 'Odhlásit',
    switchToLight: 'Přepnout na světlý režim',
    switchToDark: 'Přepnout na tmavý režim',
  },
  auth: {
    heroTitle: 'Cílené zvládnutí slovní zásoby pro třídy i samouky.',
    heroSubtitle:
      'Procvičujte s adaptivním opakováním v pěti interaktivních režimech, budujte denní série a soutěžte v živých žebříčcích třídy.',
    statModes: 'Režimů cvičení',
    statFreeze: 'Cyklus zmrazení',
    statPwa: 'iOS a Android PWA',
    inviteDetected: 'Zjištěna pozvánka — přihlaste se nebo si vytvořte účet pro vstup do třídy',
    signIn: 'Přihlásit se',
    createAccount: 'Vytvořit účet',
    displayName: 'Zobrazované jméno',
    displayNamePlaceholder: 'Jan Novák',
    emailAddress: 'E-mailová adresa',
    emailPlaceholder: 'vas@email.cz',
    password: 'Heslo',
    passwordPlaceholder: 'Minimálně 6 znaků',
    authenticating: 'Ověřování...',
    invalidEmail: 'Zadejte platnou e-mailovou adresu.',
    passwordMin: 'Heslo musí mít alespoň 6 znaků.',
    authFailed: 'Přihlášení se nezdařilo.',
    previewAccounts: 'Ukázkové účty pro náhled:',
    studentDemo: 'Ukázkový student',
    teacherDemo: 'Ukázkový učitel',
    forgotPassword: 'Zapomenuté heslo?',
    resetTitle: 'Obnovení hesla',
    resetSubtitle: 'Zadejte e-mail účtu a pošleme vám odkaz pro nastavení nového hesla.',
    sendResetLink: 'Odeslat odkaz pro obnovení',
    sendingReset: 'Odesílání...',
    resetEmailSent: 'Pokud účet existuje, odkaz pro obnovení hesla byl odeslán na váš e-mail.',
    backToSignIn: 'Zpět na přihlášení',
    recoveryTitle: 'Nastavit nové heslo',
    recoverySubtitle: 'Zadejte nové heslo pro svůj účet Avox (minimálně 6 znaků).',
    newPassword: 'Nové heslo',
    confirmPassword: 'Potvrdit nové heslo',
    passwordMismatch: 'Hesla se neshodují.',
    saveNewPassword: 'Uložit nové heslo',
    savingPassword: 'Ukládání...',
  },
  dashboard: {
    activeClasses: (count) =>
      count === 1 ? '1 aktivní třída' : count < 5 ? `${count} aktivní třídy` : `${count} aktivních tříd`,
    vocabLessons: (count) =>
      count === 1 ? '1 sada slovíček' : count < 5 ? `${count} sady slovíček` : `${count} sad slovíček`,
    continueWith: (title) => `Pokračovat v sadě ${title}`,
    joinToBegin: 'Připojte se ke třídě a začněte procvičovat',
    defaultPkgDesc: 'Adaptivní procvičování, které automaticky vrací chybně zodpovězená slovíčka.',
    noClassDesc: 'Zadejte 6místný kód od učitele pro odemčení zadaných sad slovní zásoby.',
    startPractice: 'Spustit cvičení',
    dailyStreak: 'Denní série',
    freezesCount: (count) =>
      count === 1 ? '1 zmrazení' : `${count} zmrazení`,
    consecutiveDays: (count) => (count === 1 ? 'den v řadě' : count < 5 ? 'dny v řadě' : 'dní v řadě'),
    nextFreeze: 'Další zmrazení série',
    streakHint: 'Dokončete 1 lekci denně. Každých 7 dní získáte zmrazení série.',
    allClassrooms: 'Všechny třídy',
    joinPlaceholder: 'Kód (např. FRA219)',
    joinClass: 'Připojit se',
    joining: 'Připojování...',
    joinedSuccess: (code) => `Připojeno ke třídě ${code}.`,
    enterCodeError: 'Zadejte 6místný kód třídy.',
    assignedSets: 'Zadané sady slovní zásoby',
    setsCount: (count) => (count === 1 ? '1 sada' : count < 5 ? `${count} sady` : `${count} sad`),
    emptyTitle: 'V tomto zobrazení nejsou žádné sady',
    emptySubtitle: 'Připojte se ke třídě pomocí 6místného kódu nebo požádejte učitele o lekci.',
    cardsCount: (count) => `${count} kartiček`,
    duePrefix: (date) => `Termín ${date}`,
    mastery: 'Zvládnuto',
    bestPrefix: (acc) => `Nejlepší ${acc}%`,
    practiceSet: 'Procvičit sadu',
    practiceMistakes: 'Procvičit chyby',
    mistakesReadyCount: (count) =>
      count === 1 ? '1 slovíčko k opakování' : count < 5 ? `${count} slovíčka k opakování` : `${count} slovíček k opakování`,
    mistakesEmpty: 'Zatím nemáte žádná chybná slovíčka',
    mistakesPkgTitle: 'Chybná slovíčka',
    mistakesPkgDesc: 'Cílené opakování slovíček, ve kterých jste v předchozích lekcích udělali chybu.',
    viewWords: 'Slovíčka',
    hideWords: 'Skrýt',
    difficultyLabel: 'Režim a bodování',
    mode1Pt: '1 bod (Přiřazování / Výběr)',
    mode2Pt: '2 body (Psaní)',
    subChoice: 'Výběr z možností',
    subMatch: 'Přiřazování dvojic',
    completedCount: (count) => `Dokončeno ${count}×`,
    modes: {
      mixed: 'Adaptivní mix',
      flashcard: '3D kartičky',
      multiple_choice: 'Výběr z možností',
      smart_translate: 'Psaní překladu',
      letter_builder: 'Skládání slov',
      speed_match: 'Přiřazování dvojic',
    },
  },
  practice: {
    exit: 'Ukončit',
    remaining: (count) => `Zbývá ${count}`,
    reviewRetry: 'opakování',
    speedMatchTitle: 'Přiřazování dvojic',
    speedMatchHint: 'Klepněte na odpovídající dvojice a vyčistěte mřížku.',
    flashcardFlipHint: 'Pojem · klepněte nebo stiskněte Mezerník pro otočení',
    translationLabel: 'Překlad',
    pronounce: 'Vyslovit',
    stillLearning: 'Stále se učím',
    knowIt: 'Už umím',
    selectTranslation: 'Vyberte správný překlad',
    typeTranslation: 'Napište překlad',
    accents: 'Diakritika',
    lenient: 'Volná',
    strict: 'Přísná',
    typePlaceholder: 'Napište překlad...',
    checkAnswer: 'Zkontrolovat',
    exactMatch: 'Přesná shoda',
    charComparison: 'Porovnání znaků',
    expected: 'Správně',
    continueBtn: 'Pokračovat',
    tapTilesHint: 'Sestavte překlad klepáním na písmena v pořadí',
    tapTilesPlaceholder: 'Klepněte na písmena níže…',
    backspace: 'Smazat',
    startsWith: 'Začíná na',
    sessionComplete: 'Lekce dokončena',
    syncingProgress: 'Ukládání pokroku...',
    progressSaved: 'Pokrok uložen',
    lexiPoints: 'AvoxPoints',
    accuracy: 'Přesnost',
    peakCombo: 'Nejvyšší série',
    practiceAgain: 'Procvičovat znovu',
    backToDashboard: 'Zpět na přehled',
    streakCount: (count) => `Série ${count}`,
    nextMilestoneHint: (remaining, bonus) => `Za ${remaining} správně: +${bonus} b.`,
    milestoneToast: (streak, bonus) => `Série ${streak}! +${bonus} bonusových bodů`,
    totalScore: 'Celkem',
    streakBonusLabel: 'Bonus za sérii',
    unlimitedRepeatsHint: 'Lekci můžete procvičovat znovu kolikrát chcete bez omezení.',
    matchRoundLabel: (current, total) => `Kolo ${current}/${total}`,
    switchFormatChoice: 'Výběr',
    switchFormatMatch: 'Přiřazování',
    mode1PtBadge: '+1 bod za odpověď',
    mode2PtBadge: '+2 body za odpověď',
    mode3PtBadge: '+3 body za odpověď',
    firstCompletionLocked: 'První plnění • +3 body za odpověď (přepínač uzamčen)',
    firstCompletionBadge: 'První plnění · +3 b.',
    saveAndExit: 'Uložit a odejít',
    sliderOnePt: '1 Bod',
    sliderTwoPts: '2 Body',
    sliderOnePtGames: '1 Bod (Hry)',
    sliderTwoPtsTyping: '2 Body (Psaní)',
    cantListenNow: 'Teď nemůžu poslouchat',
    listenAndTypePrompt: 'Vyslechni a napiš',
    typeCorrectTranslation: 'Přelož',
    chooseCorrectTranslation: 'Zvol správný překlad',
    chooseCorrectSpelling: 'Vyber správně napsané slovo',
    findAllPairs: 'Najdi všechny dvojice',
    matchCorrectPair: 'Označ správný pár',
    fillMissingLetters: 'Doplň chybějící písmena',
    whatsInPicture: 'Co je na obrázku?',
    playAudio: 'Přehrát výslovnost',
    autoPlayAudio: 'Automaticky přehrávat zvuk',
    clearWord: 'Smazat',
    autoPlayAudioLabel: 'Automaticky přehrávat zvuk',
    visualRevealHint: 'Zobrazit význam (nápověda)',
    visualPromptTitle: 'Poznávání obrázků',
    saveExitLockedWarning: 'Uložení pokroku a připsání bodů se odemyká až od 50 % lekce (nebo při 100 % dokončení). Pokud odejdeš dříve, získáš 0 bodů.',
    exitWithoutSavingBtn: 'Odejít bez uložení (0 bodů)',
    pointsUnlockAt50Hint: (pct) => `Body se přičtou při dosažení 50 % (nyní ${pct} %)`,
    pendingPointsHint: (pts) => `+${pts} b. čeká na 50 %`,
    checkpointReached: (pct, mastered, total) =>
      `Milník ${pct}% splněn (${mastered}/${total} kroků)`,
    checkpointProgressLabel: (pct, mastered, total) =>
      `Postup: ${pct}% (${mastered}/${total})`,
    modeTypeLabels: {
      A_choice: 'Zvol správný překlad',
      B_spelling: 'Pravopis / Chytáky',
      C_pexeso: 'Pexeso dvojic',
      D_pairs: 'Označ správný pár',
      E_missing_letters: 'Doplň chybějící písmena',
      F_visual: 'Poznávání obrázků',
      G_typing: 'Přelož psaním',
      H_listening: 'Vyslechni a napiš',
    },
    modeLabels: {
      flashcard: '3D kartička',
      multiple_choice: 'výběr z možností (+1 b.)',
      smart_translate: 'psaní překladu (+2 b.)',
      letter_builder: 'skládání slov (+1 b.)',
      speed_match: 'přiřazování dvojic (+1 b.)',
    },
  },
  classroomUi: {
    myNotes: 'Moje poznámky',
    notesPlaceholder: 'Zapište si vlastní poznámky ke slovíčkům, gramatice nebo výslovnosti...',
    notesSaved: 'Poznámky uloženy',
    practiceSectionTitle: 'PROCVIČOVÁNÍ',
    myOverviewTitle: 'MŮJ PŘEHLED',
    wordOfDay: 'Slovíčko dne',
    wordOfDayDone: 'Splněno',
    quickGames: 'QuickGames',
    gamesAvailable: (count) => `${count} dostupných her`,
    aiStories: 'Příběhy a kontext',
    aiStoriesSub: 'Ukázkové věty z lekcí',
    activeDays: 'Aktivní dny',
    todayEarned: (pts) => `Dnes získáno ${pts} bodů ✓`,
    myCharts: 'Moje grafy',
    chartsSub: 'Přesnost a zvládnuté balíky',
    packageListTitle: 'Seznam balíků',
    filterPlaceholder: 'Filtrovat balíčky...',
    repeatBanner: 'Splněné balíky si můžeš kdykoli neomezeně procvičit za 1 nebo 2 body.',
    tabToComplete: (count) => `Ke splnění (${count})`,
    tabForPractice: (count) => `K procvičování (${count})`,
    tabToCompleteFull: (count) => `Ke splnění (${count}) • 3 Body`,
    tabForPracticeFull: (count) => `K procvičování (${count}) • 1 / 2 Body`,
    completedBadge: 'SPLNĚNO ✓',
    uncompletedTag: 'KE SPLNĚNÍ • 3 BODY',
    launchLessonBtn: 'Spustit lekci',
    practiceBtn: 'Procvičit',
    wordListTitle: 'Přehled slovíček v balíku',
    legendUnstarted: 'nezačaté',
    legendCurrent: 'rozpracované',
    legendCompleted: 'splněno',
    showLabel: 'Zobrazit:',
    showAll: 'Všechny',
    practiceMultipleBtn: 'Procvičit vícero balíků',
    practiceSelectedBtn: (count) => `Spustit vybrané balíky (${count})`,
    cancelMultiSelect: 'Zrušit výběr',
    selectAtLeastOne: 'Vyberte alespoň jeden balík k procvičování.',
    classLeaderboardTitle: 'Žebříček třídy',
    yourPlace: (rank, total) => `Tvoje místo: ${rank}. z ${total}.`,
    yourRankShort: 'Tvoje pořadí v žebříčku',
    viewFullLeaderboard: 'Zobrazit celý žebříček',
    backBtn: 'Zpět nahoru',
    mistakesQuickLabel: 'Chybná slovíčka',
    joinClassTitle: 'Připojit se do třídy kódem',
    chartsModalTitle: 'Moje grafy a statistiky',
    totalMasteredLabel: 'Zvládnutá slovíčka',
    bestAccuracyLabel: 'Nejlepší přesnost',
    sessionsCompletedLabel: 'Dokončené relace',
    storyModalTitle: 'Příběhy a věty z lekcí',
    nextStoryCard: 'Další věta',
    emptyCompletedTitle: 'Zatím žádné splněné balíčky',
    emptyCompletedSubtitle: 'Nejprve dokončete některý z balíčků v záložce Ke splnění (+3 body za slovíčko).',
    emptyToCompleteTitle: 'Všechny balíčky jsou splněné',
    emptyToCompleteSubtitle: 'Skvělá práce! Přejděte do záložky K procvičování pro neomezené opakování.',
    classLabelPrefix: 'Třída',
    unlimitedHeroSub: 'Neomezené procvičování slovní zásoby',
    checkpointProgress: (mastered, total, pct) =>
      `${mastered}/${total} kroků (${pct}%)`,
    quickGameRequiresImages: 'Bez obrázků',
  },
  leaderboard: {
    title: 'Žebříček třídy',
    subtitle: 'Živé pořadí synchronizované napříč vaší aktivní třídou.',
    thisWeek: 'Tento týden',
    allTime: 'Celkově',
    emptyTitle: 'Zatím žádné výsledky',
    emptySubtitle: 'Připojte se ke třídě nebo dokončete lekci pro zápis do žebříčku.',
    colRank: 'Pořadí',
    colLearner: 'Student',
    colStreak: 'Série',
    colPoints: 'Body',
  },
  studio: {
    title: 'Učitelské studio',
    subtitle: 'Spravujte své třídy, sdílejte zvací odkazy a hromadně importujte slovíčka.',
    newClassroom: 'Nová třída',
    classroomName: 'Název třídy',
    classroomPlaceholder: 'např. Němčina pro pokročilé B2',
    languagePair: 'Jazykový pár',
    descriptionOpt: 'Popis (volitelné)',
    descriptionPlaceholder: 'Týdenní procvičování slovní zásoby',
    createClassroom: 'Vytvořit třídu',
    creating: 'Vytváření...',
    yourClassrooms: 'Vaše třídy',
    noClassroomsYet: 'Zatím jste nevytvořili žádnou třídu.',
    membersCount: (count) => (count === 1 ? '1 člen' : count < 5 ? `${count} členové` : `${count} členů`),
    invite: 'Pozvat',
    copied: 'Zkopírováno',
    bulkTitle: 'Vytvořit lekci slovíček (Hromadný import)',
    bulkSubtitle:
      'Vložte dvojice slov oddělené tabulátorem, pomlčkou ( - ), středníkem nebo čárkou. Třetí sloupec přidá příkladovou větu.',
    targetClassroom: 'Cílová třída',
    noClassroomsAvailable: 'Žádná dostupná třída',
    lessonTitle: 'Název lekce',
    lessonPlaceholder: 'např. Cestování a doprava',
    ttsLanguage: 'Jazyk výslovnosti (TTS)',
    dueDateOpt: 'Termín (volitelné)',
    shortNote: 'Krátká poznámka',
    notePlaceholder: 'Pokyny pro studenty',
    vocabPairs: 'Dvojice slovíček',
    parsedPairs: (count) => `${count} rozpoznaných dvojic`,
    publishLesson: 'Publikovat lekci',
    publishing: 'Publikování...',
    publishedSuccess: (count) => `Lekce s ${count} kartičkami byla publikována.`,
    publishedLessons: 'Publikované lekce',
    noLessonsYet: 'Zatím nejsou publikovány žádné lekce.',
    itemsCount: (count) => `${count} položek`,
    studentProgress: 'Pokrok studentů',
    shareInviteHint: 'Sdílejte zvací odkaz třídy, aby se studenti mohli připojit.',
    completedSessions: (count) =>
      count === 1 ? '1 dokončená lekce' : count < 5 ? `${count} dokončené lekce` : `${count} dokončených lekcí`,
    streakLabel: 'série',
    editLesson: 'Upravit lekci',
    editingLessonPrefix: 'Úprava lekce:',
    saveLessonChanges: 'Uložit změny lekce',
    cancelEdit: 'Zrušit úpravy',
    updatedSuccess: (count) => `Lekce aktualizována (${count} kartiček).`,
    tabBulk: 'Hromadný text',
    tabTable: 'Tabulka slovíček',
    tabPhoto: 'Import z fotky',
    addRow: 'Přidat řádek',
    termHeader: 'Pojem',
    translationHeader: 'Překlad',
    exampleHeader: 'Příkladová věta',
    photoUploadTitle: 'Nahrát nebo vyfotit stránku se slovíčky',
    photoUploadHint: 'Rozpoznání probíhá lokálně v prohlížeči bez externích API klíčů.',
    choosePhoto: 'Vybrat nebo vyfotit obrázek',
    ocrLangLabel: 'Jazyk rozpoznávání (OCR)',
    ocrProcessing: (pct) => `Rozpoznávám text z fotky (${pct}%)...`,
    ocrNoPairsFound: 'Z obrázku se nepodařilo automaticky oddělit dvojice (zkuste upravit surový text nebo doplnit řádky ručně).',
    ocrParsedInfo: (count) => `Rozpoznáno ${count} dvojic k úpravě před vložením`,
    ocrAddToLesson: 'Přidat do lekce',
    ocrRawTextToggle: 'Zobrazit rozpoznaný text',
    editGroup: 'Upravit skupinu',
    editGroupTitle: 'Upravit skupinu',
    groupVisibilityLabel: 'Viditelnost skupiny',
    visibilityPrivate: 'Soukromá (pouze kódem)',
    visibilityPublic: 'Veřejná',
    saveGroupChanges: 'Uložit změny',
    groupUpdatedSuccess: 'Skupina byla aktualizována.',
    removeMember: 'Odebrat',
    confirmRemoveMember: 'Opravdu chceš odebrat tohoto uživatele ze skupiny?',
    confirmRemoveAction: 'Odebrat uživatele',
    memberRemovedSuccess: 'Uživatel byl odebrán ze skupiny.',
    imageHeader: 'Obrázek (volitelné)',
    uploadImage: 'Nahrát obrázek',
    removeImage: 'Odebrat obrázek',
    imageUploadHint: 'Volitelné vlastní obrázky se zobrazí v režimu „Poznej co je na obrázku“. Pokud žádný nenahraješ, režim se automaticky přeskočí.',
    customImagesCount: (count) =>
      count === 1 ? '1 vlastní obrázek' : count < 5 ? `${count} vlastní obrázky` : `${count} vlastních obrázků`,
    noImagesWarningTitle: 'Upozornění: Nenahrál jsi žádné obrázky',
    noImagesWarningBody:
      'K žádnému slovíčku nebyl nahrán vlastní obrázek. Pokud lekci uložíš bez obrázků, nebude obsahovat žádná cvičení „Poznávání obrázků“.',
    noImagesGoUploadBtn: 'Vrátit se a nahrát obrázky',
    noImagesConfirmBtn: 'Uložit lekci bez obrázků',
  },
  settings: {
    title: 'Nastavení',
    profileSectionTitle: 'Profil a zabezpečení účtu',
    profileSectionDesc: 'Upravte své zobrazované jméno, heslo nebo e-mailovou adresu.',
    displayNameLabel: 'Zobrazované jméno',
    updateNameBtn: 'Uložit jméno',
    nameUpdated: 'Zobrazované jméno bylo aktualizováno.',
    newPasswordLabel: 'Nové heslo (min. 6 znaků)',
    confirmPasswordLabel: 'Potvrdit nové heslo',
    updatePasswordBtn: 'Změnit heslo',
    passwordUpdated: 'Heslo bylo úspěšně změněno.',
    emailLabel: 'E-mailová adresa',
    updateEmailBtn: 'Změnit e-mail',
    emailUpdated: 'E-mailová adresa byla aktualizována.',
    emailConfirmSent: 'Na novou e-mailovou adresu byl odeslán potvrzovací odkaz.',
    ownerEmailWarning: 'Upozornění pro vlastníka: Pokud změníte e-mail mimo 3 povolené adresy vlastníků, tento účet ztratí oprávnění vlastníka.',
    appearance: 'Vzhled',
    appearanceDesc: 'Přepínejte mezi světlým plátnem a tmavým režimem.',
    lightMode: 'Světlý režim',
    darkMode: 'Tmavý režim',
    language: 'Jazyk rozhraní',
    languageDesc: 'Zvolte češtinu nebo angličtinu pro celé rozhraní.',
    audioFeedback: 'Zvuková odezva',
    audioFeedbackDesc: 'Jemné zvukové signály během procvičování.',
    enabled: 'Zapnuto',
    muted: 'Ztlumeno',
    smartAccents: 'Diakritika v překladech',
    smartAccentsDesc: 'Povolit psaní bez diakritiky (např. cafe místo café).',
    installApp: 'Nainstalovat aplikaci Avox',
    installAppDesc: 'Přidejte Avox na plochu iOS, Androidu nebo počítače pro offline režim.',
    accountSession: 'Relace účtu',
    accountSessionDesc: 'Odhlásit se z účtu na tomto zařízení.',
    signOut: 'Odhlásit se',
    controlCenterTitle: 'Centrum správy vlastníka',
    controlCenterDesc: 'Globální správa rolí, úprava bodů a přehled všech tříd.',
    registeredUsers: (count) => `Registrovaní uživatelé (${count})`,
    teacherRole: 'Role učitele',
    adjustStats: 'Upravit body',
    pointDelta: 'Změna bodů',
    setStreak: 'Nastavit sérii',
    allClassrooms: (count) => `Všechny třídy (${count})`,
    instructor: 'Vyučující',
    codeLabel: 'Kód',
    deleteUserGlobally: 'Smazat uživatele',
    confirmDeleteUser: 'Trvale odstranit účet?',
    confirmDeleteUserAction: 'Potvrdit smazání',
    userDeletedSuccess: 'Uživatel byl globálně odstraněn.',
  },
  stealth: {
    title: 'Rozpis bodů',
    currentTotal: 'Celkem',
    weekly: 'Tento týden',
    pointDeltaLabel: 'Úprava bodů (+/-)',
    dailyStreakLabel: 'Denní série',
    syncToClass: 'Synchronizovat se třídou',
    globalOnly: 'Pouze globální profil',
    applyUpdate: 'Použít úpravu',
    applying: 'Ukládání...',
    balanceUpdated: 'Stav bodů aktualizován.',
    modifiersTitle: 'Aktivní modifikátory lekce',
    autoHint: 'Automatická nápověda',
    autoHintDesc: 'Jemně zvýrazní správnou odpověď nebo začátek slova',
    streakShield: 'Štít série',
    streakShieldDesc: 'Chyby během lekce nepřeruší aktuální kombo',
    pointMultiplier: 'Násobič bodů',
    pointMultiplierDesc: 'Vypněte (1x) pro běžné studium nebo zvyšte zisk',
    liveAlerts: 'Živá upozornění na připojení',
    liveAlertsDesc: 'Zobrazí upozornění, když se jiný uživatel připojí do aplikace',
    isNowOnline: 'je nyní online',
  },
  pwa: {
    installApp: 'Nainstalovat',
    installIOS: 'Instalovat na iOS',
    addToHome: 'Přidat na plochu',
    guideTitle: 'Instalace aplikace Avox',
    guideIntro: 'Spouštějte Avox na celou obrazovku z domovské obrazovky s offline podporou:',
    guideStep1: 'Na iOS Safari klepněte na tlačítko Sdílet a vyberte Přidat na plochu.',
    guideStep2: 'Na Androidu nebo počítači otevřete menu prohlížeče a zvolte Nainstalovat Avox.',
    offlineMsg: 'Offline režim — používají se uložená data lekcí',
  },
  liveArena: {
    title: 'Live Aréna',
    subtitle: 'Živá třídní hra v reálném čase: sdílená obrazovka pro učitele a dotykový ovladač pro studenty.',
    hostModeTitle: 'Spustit živou hru (Učitel / Host)',
    hostModeDesc: 'Vyberte balíček slovíček, nastavte časovač a promítněte kód PIN nebo QR kód třídě.',
    joinModeTitle: 'Připojit se přes PIN',
    joinModeDesc: 'Zadejte 6místný PIN z obrazovky a svou přezdívku — bez nutnosti registrace.',
    pinLabel: '6místný PIN hry',
    pinPlaceholder: '123456',
    nicknameLabel: 'Přezdívka',
    nicknamePlaceholder: 'Např. Adam',
    joinBtn: 'Vstoupit do hry',
    joiningBtn: 'Připojování...',
    rejoinBanner: (pin) => `Aktivní rozehraná hra s kódem ${pin}`,
    rejoinBtn: 'Vrátit se do místnosti',
    selectSetLabel: 'Balíček slovní zásoby',
    noEligibleSets: 'Nemáte zatím žádný balíček s právy pro spuštění hry. Vytvořte lekci ve Správě třídy.',
    emptySetError: 'Vybraný balíček neobsahuje žádná slovíčka.',
    timerLabel: 'Čas na otázku',
    questionCountLabel: 'Počet otázek',
    allWordsCount: (count) => `Všechna (${count})`,
    modesLabel: 'Typy otázek',
    modeChoiceTranslation: 'Výběr překladu',
    modeChoiceReverse: 'Zpětný výběr',
    modeAudioChoice: 'Poslech cizího slova',
    modeImageChoice: 'Obrázek (pouze s fotkou)',
    modeQuickType: 'Rychlé psaní',
    lateJoinLabel: 'Povolit pozdní připojení',
    autoAudioLabel: 'Automaticky přehrát výslovnost',
    launchRoomBtn: 'Vytvořit živou místnost',
    launchingRoomBtn: 'Vytváření místnosti...',
    launchFromStudio: 'Spustit Live',
    roomPinHeading: 'PIN místnosti',
    copyLinkBtn: 'Kopírovat odkaz',
    linkCopied: 'Odkaz zkopírován',
    scanToJoin: 'Naskenuj QR nebo zadej PIN',
    playersConnected: (count) =>
      count === 1 ? '1 připojený hráč' : count < 5 ? `${count} připojení hráči` : `${count} připojených hráčů`,
    waitingForPlayers: 'Čekání na připojení hráčů přes PIN nebo QR kód…',
    kickPlayer: 'Odebrat',
    startGameBtn: 'Spustit hru',
    closeRoomBtn: 'Ukončit místnost',
    roomClosedNotice: 'Hostitel tuto živou místnost ukončil.',
    kickedNotice: 'Hostitel vás odebral z této místnosti.',
    leaveRoomBtn: 'Opustit hru',
    questionProgress: (current, total) => `Otázka ${current} z ${total}`,
    getReady: 'Připravte se!',
    unlockingSoon: 'Možnosti se odemknou za okamžik…',
    answersSubmitted: (answered, total) => `Odpovědělo ${answered} z ${total}`,
    playPronunciation: 'Přehrát výslovnost',
    muteAudio: 'Ztlumit zvuk',
    unmuteAudio: 'Zapnout zvuk',
    endRoundEarly: 'Ukončit kolo',
    nextQuestionBtn: 'Další otázka',
    showPodiumBtn: 'Zobrazit pódium',
    correctAnswerLabel: 'Správná odpověď',
    topStandingsTitle: 'Aktuální pořadí (Top 5)',
    playerWaitTitle: 'Jste ve hře!',
    playerWaitHint: 'Sledujte sdílenou obrazovku a počkejte, až učitel spustí první otázku.',
    answerLockedTitle: 'Odpověď odeslána',
    answerLockedHint: 'Čekáme na ostatní hráče a vyhodnocení kola…',
    quickTypePlaceholder: 'Napište správný výraz…',
    submitAnswerBtn: 'Odeslat',
    correctFeedback: (pts) => `Správně! +${pts} b.`,
    incorrectFeedback: 'Tentokrát to nevyšlo • 0 b.',
    timeoutFeedback: 'Čas vypršel • 0 b.',
    streakFeedback: (streak) => `Série ${streak}×`,
    rankFeedback: (rank, total) => `Pořadí: ${rank}. z ${total}`,
    totalPointsLabel: (pts) => `Celkem ${pts} b.`,
    podiumTitle: 'Konečné pódium',
    podiumSubtitle: 'Skvělá týmová energie — zde jsou nejrychlejší a nejpřesnější hráči kola.',
    fullStandingsTitle: 'Kompletní výsledky',
    reviewWordsTitle: 'Slovíčka k zopakování',
    reviewWordsEmpty: 'Všechna slovíčka z této hry byla zvládnuta bez chyby!',
    personalStatsTitle: 'Váš osobní souhrn',
    accuracyLabel: 'Úspěšnost',
    bestStreakLabel: 'Nejdelší série',
    avgSpeedLabel: 'Průměrná reakce',
    playAgainBtn: 'Hrát znovu',
    backToHubBtn: 'Zpět do Live Arény',
    shortcutsHint: 'Klávesy: Mezerník / Šipka vpravo = další krok, M = ztlumit zvuk',
    syncMistakesNote: 'Chybné výrazy byly uloženy do „Procvičit chyby“ bez zásahu do postupu lekcí.',
    showQrBtn: 'Zobrazit QR kód',
    hideQrBtn: 'Skrýt QR kód',
    miniGames: {
      widgetTitle: 'Čekací minihry',
      widgetSubtitle: 'Zábava než učitel spustí hru — jakmile hra začne, automaticky se přepne.',
      showBtn: 'Otevřít minihry',
      hideBtn: 'Skrýt minihry',
      scoreLabel: 'Skóre',
      bestLabel: 'Rekord',
      comboLabel: 'Série',
      livesLabel: 'Životy',
      playAgainBtn: 'Hrát znovu',
      flappyTitle: 'Flappy Avox',
      flappyHint: 'Klepni nebo stiskni Mezerník a proleť bránami.',
      flappyStartBtn: 'Vzlétnout',
      flappyFlapBtn: 'Mávnout',
      runnerTitle: 'Avox Runner',
      runnerHint: 'Přeskakuj překážky nebo se skrč šipkou dolů.',
      runnerStartBtn: 'Rozběhnout se',
      runnerJumpBtn: 'Skok',
      runnerDuckBtn: 'Skrčit',
      reflexTitle: 'Reflex Slovíčko',
      reflexHint: 'Chytej padající kartičku se správným překladem dřív, než dopadne.',
      reflexStartBtn: 'Spustit reflex',
      reflexPromptPrefix: 'Najdi překlad:',
    },
    errors: {
      pinInvalid: 'Zadejte platný 6místný PIN kód.',
      nicknameRequired: 'Zadejte svou přezdívku (alespoň 2 znaky).',
      sessionNotFound: 'Živá místnost s tímto PIN kódem nebyla nalezena.',
      sessionClosed: 'Tato hra již byla ukončena.',
      lateJoinLocked: 'Hra již běží a hostitel uzamkl pozdní připojení.',
      alreadyKicked: 'Do této místnosti se již nemůžete připojit.',
      duplicateNickname: 'Tato přezdívka je už v místnosti obsazená — zvolte jinou.',
      unauthorizedHost: 'Pouze učitel, tvůrce balíčku nebo admin může řídit tuto místnost.',
      roundClosed: 'Kolo již bylo uzavřeno a odpověď nelze přijmout.',
      createFailed: 'Nepodařilo se vytvořit živou místnost. Zkuste to prosím znovu.',
      packageNotFound: 'Vybraný balíček slovíček nebyl nalezen. Zkuste stránku obnovit nebo vybrat jiný balíček.',
      serviceUnavailable: 'Služba Live Arény není na serveru ještě aktivní (chybí databázová migrace).',
      joinFailed: 'Nepodařilo se připojit k živé místnosti. Zkontrolujte PIN a zkuste to znovu.',
    },
  },
};

const en: Translations = {
  common: {
    appName: 'Avox',
    loading: 'Loading Avox...',
    pts: 'pts',
    daysShort: 'd',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    done: 'Done',
    on: 'ON',
    off: 'OFF',
    you: 'You',
    online: 'Online',
    offline: 'Offline',
  },
  nav: {
    dashboard: 'Overview',
    packages: 'Packages',
    leaderboard: 'Leaderboard',
    live: 'Live Arena',
    liveShort: 'Live',
    studio: 'Class Studio',
    settings: 'Settings',
    startPractice: 'Start Practice',
    signOutShort: 'Sign Out',
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
  },
  auth: {
    heroTitle: 'Focused vocabulary mastery for classrooms and solo learners.',
    heroSubtitle:
      'Practice with adaptive spaced repetition across five interactive modes, build daily streaks, and compete on live classroom leaderboards.',
    statModes: 'Exercise modes',
    statFreeze: 'Streak freeze cycle',
    statPwa: 'iOS & Android ready',
    inviteDetected: 'Invite detected — sign in or create an account to join classroom',
    signIn: 'Sign In',
    createAccount: 'Create Account',
    displayName: 'Display Name',
    displayNamePlaceholder: 'Alex Chen',
    emailAddress: 'Email Address',
    emailPlaceholder: 'you@example.com',
    password: 'Password',
    passwordPlaceholder: 'At least 6 characters',
    authenticating: 'Authenticating...',
    invalidEmail: 'Enter a valid email address.',
    passwordMin: 'Password must be at least 6 characters.',
    authFailed: 'Authentication failed.',
    previewAccounts: 'Local preview accounts (password pre-seeded):',
    studentDemo: 'Student Demo',
    teacherDemo: 'Teacher Demo',
    forgotPassword: 'Forgot password?',
    resetTitle: 'Reset Password',
    resetSubtitle: 'Enter your account email and we will send you a password recovery link.',
    sendResetLink: 'Send Reset Link',
    sendingReset: 'Sending...',
    resetEmailSent: 'If an account exists for that email, a password reset link has been sent.',
    backToSignIn: 'Back to Sign In',
    recoveryTitle: 'Set New Password',
    recoverySubtitle: 'Enter and confirm a new password for your Avox account (minimum 6 characters).',
    newPassword: 'New Password',
    confirmPassword: 'Confirm Password',
    passwordMismatch: 'Passwords do not match.',
    saveNewPassword: 'Save New Password',
    savingPassword: 'Saving...',
  },
  dashboard: {
    activeClasses: (count) =>
      count === 1 ? '1 active class' : `${count} active classes`,
    vocabLessons: (count) =>
      count === 1 ? '1 vocabulary lesson' : `${count} vocabulary lessons`,
    continueWith: (title) => `Continue with ${title}`,
    joinToBegin: 'Join a classroom to begin practicing',
    defaultPkgDesc: 'Adaptive spaced-repetition session that queues missed words back until mastered.',
    noClassDesc: 'Enter a 6-character invite code from your instructor to unlock assigned vocabulary sets.',
    startPractice: 'Start Practice',
    dailyStreak: 'Daily Streak',
    freezesCount: (count) => (count === 1 ? '1 freeze' : `${count} freezes`),
    consecutiveDays: (count) => (count === 1 ? 'consecutive day' : 'consecutive days'),
    nextFreeze: 'Next Streak Freeze',
    streakHint: 'Complete 1 session daily. Every 7-day milestone awards a Streak Freeze.',
    allClassrooms: 'All Classrooms',
    joinPlaceholder: 'Code (e.g. FRA219)',
    joinClass: 'Join Class',
    joining: 'Joining...',
    joinedSuccess: (code) => `Joined classroom ${code}.`,
    enterCodeError: 'Enter a 6-character classroom code.',
    assignedSets: 'Assigned Vocabulary Sets',
    setsCount: (count) => (count === 1 ? '1 set' : `${count} sets`),
    emptyTitle: 'No vocabulary sets in this view',
    emptySubtitle: 'Join a classroom with a 6-character code or ask your teacher to publish a lesson.',
    cardsCount: (count) => `${count} cards`,
    duePrefix: (date) => `Due ${date}`,
    mastery: 'Mastery',
    bestPrefix: (acc) => `Best ${acc}%`,
    practiceSet: 'Practice Set',
    practiceMistakes: 'Practice Mistakes',
    mistakesReadyCount: (count) =>
      count === 1 ? '1 word to review' : `${count} words to review`,
    mistakesEmpty: 'No missed words to review right now',
    mistakesPkgTitle: 'Missed Words Review',
    mistakesPkgDesc: 'Focused drill targeting vocabulary items you previously missed across your lessons.',
    viewWords: 'Word List',
    hideWords: 'Hide',
    difficultyLabel: 'Difficulty & scoring',
    mode1Pt: '1 pt (Matching / Choice)',
    mode2Pt: '2 pts (Typing)',
    subChoice: 'Multiple Choice',
    subMatch: 'Match Pairs',
    completedCount: (count) => `Completed ${count}×`,
    modes: {
      mixed: 'Adaptive Mix',
      flashcard: '3D Flashcards',
      multiple_choice: 'Multiple Choice',
      smart_translate: 'Typing Translation',
      letter_builder: 'Letter Builder',
      speed_match: 'Match Pairs',
    },
  },
  practice: {
    exit: 'Exit',
    remaining: (count) => `${count} remaining`,
    reviewRetry: 'review retry',
    speedMatchTitle: 'Match Pairs',
    speedMatchHint: 'Tap matching pairs to clear the grid.',
    flashcardFlipHint: 'Term · tap or press Space to flip',
    translationLabel: 'Translation',
    pronounce: 'Pronounce',
    stillLearning: 'Still learning',
    knowIt: 'Know it',
    selectTranslation: 'Select the matching translation',
    typeTranslation: 'Type the translation',
    accents: 'Accents',
    lenient: 'Lenient',
    strict: 'Strict',
    typePlaceholder: 'Type translation...',
    checkAnswer: 'Check Answer',
    exactMatch: 'Exact match',
    charComparison: 'Character comparison',
    expected: 'Expected',
    continueBtn: 'Continue',
    tapTilesHint: 'Tap tiles in order to build the translation',
    tapTilesPlaceholder: 'Tap letter tiles below…',
    backspace: 'Backspace',
    startsWith: 'Starts with',
    sessionComplete: 'Session Complete',
    syncingProgress: 'Syncing progress...',
    progressSaved: 'Progress saved',
    lexiPoints: 'AvoxPoints',
    accuracy: 'Accuracy',
    peakCombo: 'Peak Combo',
    practiceAgain: 'Practice Again',
    backToDashboard: 'Back to Dashboard',
    streakCount: (count) => `Streak ${count}`,
    nextMilestoneHint: (remaining, bonus) => `${remaining} more for +${bonus} pts`,
    milestoneToast: (streak, bonus) => `Streak ${streak}! +${bonus} bonus points`,
    totalScore: 'Total',
    streakBonusLabel: 'Streak Bonus',
    unlimitedRepeatsHint: 'Repeat this lesson as many times as you want with no limits.',
    matchRoundLabel: (current, total) => `Round ${current}/${total}`,
    switchFormatChoice: 'Choice',
    switchFormatMatch: 'Matching',
    mode1PtBadge: '+1 pt per answer',
    mode2PtBadge: '+2 pts per answer',
    mode3PtBadge: '+3 pts per answer',
    firstCompletionLocked: 'First Completion • +3 pts per answer (difficulty locked)',
    firstCompletionBadge: 'First Pass · +3 pts',
    saveAndExit: 'Save & Exit',
    sliderOnePt: '1 Pt',
    sliderTwoPts: '2 Pts',
    sliderOnePtGames: '1 Pt (Games)',
    sliderTwoPtsTyping: '2 Pts (Typing)',
    cantListenNow: "Can't listen right now",
    listenAndTypePrompt: 'Listen and type',
    typeCorrectTranslation: 'Translate',
    chooseCorrectTranslation: 'Choose the right translation',
    chooseCorrectSpelling: 'Select the correctly spelled word',
    findAllPairs: 'Find all pairs',
    matchCorrectPair: 'Select the matching pair',
    fillMissingLetters: 'Fill in missing letters',
    whatsInPicture: 'What is in the picture?',
    playAudio: 'Play pronunciation',
    autoPlayAudio: 'Auto-play audio',
    clearWord: 'Clear',
    autoPlayAudioLabel: 'Auto-play audio',
    visualRevealHint: 'Show meaning (hint)',
    visualPromptTitle: 'Image recognition',
    saveExitLockedWarning: 'Saving progress and awarding points unlocks once you reach 50% (or 100% completion). Leaving earlier awards 0 points.',
    exitWithoutSavingBtn: 'Exit without saving (0 pts)',
    pointsUnlockAt50Hint: (pct) => `Points unlock at 50% checkpoint (${pct}% now)`,
    pendingPointsHint: (pts) => `+${pts} pts pending 50%`,
    checkpointReached: (pct, mastered, total) =>
      `${pct}% milestone reached (${mastered}/${total} steps)`,
    checkpointProgressLabel: (pct, mastered, total) =>
      `Progress: ${pct}% (${mastered}/${total})`,
    modeTypeLabels: {
      A_choice: 'Choose translation',
      B_spelling: 'Spelling trap',
      C_pexeso: 'Memory pairs',
      D_pairs: 'Match the pair',
      E_missing_letters: 'Missing letters',
      F_visual: 'Image recognition',
      G_typing: 'Type translation',
      H_listening: 'Listen & type',
    },
    modeLabels: {
      flashcard: 'flashcard',
      multiple_choice: 'multiple choice (+1 pt)',
      smart_translate: 'typing (+2 pts)',
      letter_builder: 'letter builder (+1 pt)',
      speed_match: 'match pairs (+1 pt)',
    },
  },
  classroomUi: {
    myNotes: 'My Notes',
    notesPlaceholder: 'Write personal notes for vocabulary, grammar, or pronunciation...',
    notesSaved: 'Notes saved',
    practiceSectionTitle: 'PRACTICE',
    myOverviewTitle: 'MY OVERVIEW',
    wordOfDay: 'Word of the Day',
    wordOfDayDone: 'Done',
    quickGames: 'QuickGames',
    gamesAvailable: (count) => `${count} games available`,
    aiStories: 'Stories & Context',
    aiStoriesSub: 'Lesson sentences in context',
    activeDays: 'Active Days',
    todayEarned: (pts) => `Earned ${pts} pts today ✓`,
    myCharts: 'My Charts',
    chartsSub: 'Accuracy & mastered packs',
    packageListTitle: 'Package List',
    filterPlaceholder: 'Filter packages...',
    repeatBanner: 'Completed packages can be practiced unlimited times for 1 or 2 pts.',
    tabToComplete: (count) => `To Complete (${count})`,
    tabForPractice: (count) => `For Practice (${count})`,
    tabToCompleteFull: (count) => `To Complete (${count}) • 3 Pts`,
    tabForPracticeFull: (count) => `For Practice (${count}) • 1 / 2 Pts`,
    completedBadge: 'COMPLETED ✓',
    uncompletedTag: 'TO COMPLETE • 3 PTS',
    launchLessonBtn: 'Start Lesson',
    practiceBtn: 'Practice',
    wordListTitle: 'Package Word List',
    legendUnstarted: 'unstarted',
    legendCurrent: 'in progress',
    legendCompleted: 'completed',
    showLabel: 'Show:',
    showAll: 'All',
    practiceMultipleBtn: 'Practice multiple packages',
    practiceSelectedBtn: (count) => `Start selected packages (${count})`,
    cancelMultiSelect: 'Cancel selection',
    selectAtLeastOne: 'Select at least one package to practice.',
    classLeaderboardTitle: 'Class Leaderboard',
    yourPlace: (rank, total) => `Your place: ${rank}. of ${total}.`,
    yourRankShort: 'Your leaderboard rank',
    viewFullLeaderboard: 'View full leaderboard',
    backBtn: 'Back to top',
    mistakesQuickLabel: 'Missed Words',
    joinClassTitle: 'Join a class with a code',
    chartsModalTitle: 'My Charts & Stats',
    totalMasteredLabel: 'Mastered words',
    bestAccuracyLabel: 'Best accuracy',
    sessionsCompletedLabel: 'Completed sessions',
    storyModalTitle: 'Lesson Sentences & Stories',
    nextStoryCard: 'Next sentence',
    emptyCompletedTitle: 'No completed packages yet',
    emptyCompletedSubtitle: 'Complete a package in To Complete first (+3 pts per word).',
    emptyToCompleteTitle: 'All packages completed',
    emptyToCompleteSubtitle: 'Great work! Switch to For Practice for unlimited repetitions.',
    classLabelPrefix: 'Class',
    unlimitedHeroSub: 'Unlimited vocabulary practice',
    checkpointProgress: (mastered, total, pct) =>
      `${mastered}/${total} steps (${pct}%)`,
    quickGameRequiresImages: 'No images',
  },
  leaderboard: {
    title: 'Classroom Leaderboard',
    subtitle: 'Live rankings synchronized across your active classroom.',
    thisWeek: 'This Week',
    allTime: 'All Time',
    emptyTitle: 'No rankings yet',
    emptySubtitle: 'Join a classroom or complete a practice session to appear on the leaderboard.',
    colRank: 'Rank',
    colLearner: 'Learner',
    colStreak: 'Streak',
    colPoints: 'Points',
  },
  studio: {
    title: 'Teacher Studio',
    subtitle: 'Manage your classrooms, copy invite links, and bulk-import vocabulary sets.',
    newClassroom: 'New Classroom',
    classroomName: 'Classroom Name',
    classroomPlaceholder: 'e.g. German Business B2',
    languagePair: 'Language Pair',
    descriptionOpt: 'Description (optional)',
    descriptionPlaceholder: 'Weekly vocabulary drills',
    createClassroom: 'Create Classroom',
    creating: 'Creating...',
    yourClassrooms: 'Your Classrooms',
    noClassroomsYet: 'You have not created any classrooms yet.',
    membersCount: (count) => (count === 1 ? '1 member' : `${count} members`),
    invite: 'Invite',
    copied: 'Copied',
    bulkTitle: 'Create Vocabulary Lesson (Bulk Import)',
    bulkSubtitle:
      'Paste word pairs separated by tabs, dashes ( - ), semicolons, or commas. Optional third column adds an example sentence.',
    targetClassroom: 'Target Classroom',
    noClassroomsAvailable: 'No classrooms available',
    lessonTitle: 'Lesson Title',
    lessonPlaceholder: 'e.g. Week 4 Travel Phrases',
    ttsLanguage: 'TTS Language',
    dueDateOpt: 'Due Date (optional)',
    shortNote: 'Short Note',
    notePlaceholder: 'Optional instructions',
    vocabPairs: 'Vocabulary Pairs',
    parsedPairs: (count) => `${count} parsed ${count === 1 ? 'pair' : 'pairs'}`,
    publishLesson: 'Publish Vocabulary Lesson',
    publishing: 'Publishing...',
    publishedSuccess: (count) => `Published lesson with ${count} cards.`,
    publishedLessons: 'Published Lessons',
    noLessonsYet: 'No lessons published yet.',
    itemsCount: (count) => `${count} items`,
    studentProgress: 'Student Progress',
    shareInviteHint: 'Share the classroom invite link so students can enroll.',
    completedSessions: (count) =>
      count === 1 ? '1 completed session' : `${count} completed sessions`,
    streakLabel: 'streak',
    editLesson: 'Edit Lesson',
    editingLessonPrefix: 'Editing lesson:',
    saveLessonChanges: 'Save Lesson Changes',
    cancelEdit: 'Cancel Edit',
    updatedSuccess: (count) => `Updated lesson (${count} cards).`,
    tabBulk: 'Bulk Paste',
    tabTable: 'Manual Table',
    tabPhoto: 'Photo Scan',
    addRow: 'Add Row',
    termHeader: 'Term',
    translationHeader: 'Translation',
    exampleHeader: 'Example Sentence',
    photoUploadTitle: 'Upload or photograph a printed word list',
    photoUploadHint: 'Runs 100% locally in your browser with zero external API keys.',
    choosePhoto: 'Choose or Take Photo',
    ocrLangLabel: 'OCR Recognition Language',
    ocrProcessing: (pct) => `Reading text from photo (${pct}%)...`,
    ocrNoPairsFound: 'No clear pairs detected automatically — adjust the extracted text or add rows below.',
    ocrParsedInfo: (count) => `Parsed ${count} editable pairs`,
    ocrAddToLesson: 'Add to Lesson',
    ocrRawTextToggle: 'Show raw OCR text',
    editGroup: 'Edit Group',
    editGroupTitle: 'Edit Classroom',
    groupVisibilityLabel: 'Classroom visibility',
    visibilityPrivate: 'Private (invite code)',
    visibilityPublic: 'Public',
    saveGroupChanges: 'Save Changes',
    groupUpdatedSuccess: 'Classroom updated.',
    removeMember: 'Remove',
    confirmRemoveMember: 'Are you sure you want to remove this user from the group?',
    confirmRemoveAction: 'Remove Member',
    memberRemovedSuccess: 'Member removed from group.',
    imageHeader: 'Image (optional)',
    uploadImage: 'Upload image',
    removeImage: 'Remove image',
    imageUploadHint: 'Optional custom images power the Image Recognition mode. Lessons with no uploaded images automatically skip that mode.',
    customImagesCount: (count) =>
      count === 1 ? '1 custom image' : `${count} custom images`,
    noImagesWarningTitle: 'Warning: No images uploaded',
    noImagesWarningBody:
      'You have not uploaded any custom images for this lesson. If you continue without images, no Image Recognition ("Poznávání obrázků") exercises will be included.',
    noImagesGoUploadBtn: 'Go back & upload images',
    noImagesConfirmBtn: 'Save without image exercises',
  },
  settings: {
    title: 'Settings',
    profileSectionTitle: 'Account Profile & Security',
    profileSectionDesc: 'Update your display name, password, or email address anytime.',
    displayNameLabel: 'Display Name',
    updateNameBtn: 'Update Name',
    nameUpdated: 'Display name updated.',
    newPasswordLabel: 'New Password (min 6 chars)',
    confirmPasswordLabel: 'Confirm New Password',
    updatePasswordBtn: 'Update Password',
    passwordUpdated: 'Password updated successfully.',
    emailLabel: 'Email Address',
    updateEmailBtn: 'Update Email',
    emailUpdated: 'Email address updated.',
    emailConfirmSent: 'Confirmation link sent to your new email address.',
    ownerEmailWarning: 'Owner protection notice: Changing your email away from the 3 whitelisted Owner addresses will revoke Owner privileges on this account.',
    appearance: 'Appearance',
    appearanceDesc: 'Switch between light canvas and obsidian dark mode.',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    language: 'Language',
    languageDesc: 'Choose Czech or English across the entire interface.',
    audioFeedback: 'Audio Feedback',
    audioFeedbackDesc: 'Play subtle confirmation chimes during practice sessions.',
    enabled: 'Enabled',
    muted: 'Muted',
    smartAccents: 'Smart Translate Accents',
    smartAccentsDesc: 'Allow missing diacritics (e.g. cafe for café) when typing answers.',
    installApp: 'Install Avox App',
    installAppDesc: 'Add Avox to your iOS, Android, or desktop home screen for standalone offline access.',
    accountSession: 'Account Session',
    accountSessionDesc: 'Sign out of your account on this device.',
    signOut: 'Sign Out',
    controlCenterTitle: 'Owner Control Center',
    controlCenterDesc: 'Global user role manager, score adjustments, and classroom inspector.',
    registeredUsers: (count) => `Registered Users (${count})`,
    teacherRole: 'Teacher Role',
    adjustStats: 'Adjust Stats',
    pointDelta: 'Point Delta',
    setStreak: 'Set Streak',
    allClassrooms: (count) => `All Classrooms (${count})`,
    instructor: 'Instructor',
    codeLabel: 'Code',
    deleteUserGlobally: 'Delete user',
    confirmDeleteUser: 'Permanently delete?',
    confirmDeleteUserAction: 'Confirm delete',
    userDeletedSuccess: 'User permanently deleted.',
  },
  stealth: {
    title: 'Points Breakdown',
    currentTotal: 'Current total',
    weekly: 'Weekly',
    pointDeltaLabel: 'Point Adjustment (+/-)',
    dailyStreakLabel: 'Daily Streak',
    syncToClass: 'Sync to Class Leaderboard',
    globalOnly: 'Global Profile Only',
    applyUpdate: 'Apply Balance Update',
    applying: 'Applying...',
    balanceUpdated: 'Balance updated.',
    modifiersTitle: 'Active Session Modifiers',
    autoHint: 'Auto-Hint / Instant Reveal',
    autoHintDesc: 'Subtly highlights the right answer or opening letters',
    streakShield: 'Streak Shield',
    streakShieldDesc: 'Prevents mistakes from breaking your active combo',
    pointMultiplier: 'Point Multiplier',
    pointMultiplierDesc: 'Keep OFF (1x) for normal study or multiply earned points',
    liveAlerts: 'Live Online Alerts',
    liveAlertsDesc: 'Show an alert whenever another user comes online in the app',
    isNowOnline: 'is now online',
  },
  pwa: {
    installApp: 'Install App',
    installIOS: 'Install on iOS',
    addToHome: 'Add to Home Screen',
    guideTitle: 'Install Avox App',
    guideIntro: 'Run Avox full-screen from your home screen with offline practice support:',
    guideStep1: 'On iOS Safari, tap Share, then choose Add to Home Screen.',
    guideStep2: 'On Android Chrome or Desktop Edge/Chrome, open the browser menu and select Install Avox.',
    offlineMsg: 'Offline mode — cached lessons remain available',
  },
  liveArena: {
    title: 'Live Arena',
    subtitle: 'Real-time classroom quiz: shared screen for the host and tactile controller tiles for students.',
    hostModeTitle: 'Host Live Session (Teacher / Host)',
    hostModeDesc: 'Pick a vocabulary set, configure the round timer, and project the 6-digit PIN or QR code.',
    joinModeTitle: 'Join with PIN',
    joinModeDesc: 'Enter the 6-digit PIN on screen and your nickname — no account required.',
    pinLabel: '6-Digit Game PIN',
    pinPlaceholder: '123456',
    nicknameLabel: 'Nickname',
    nicknamePlaceholder: 'e.g. Alex',
    joinBtn: 'Join Game',
    joiningBtn: 'Joining...',
    rejoinBanner: (pin) => `Active match found with PIN ${pin}`,
    rejoinBtn: 'Rejoin Room',
    selectSetLabel: 'Vocabulary Set',
    noEligibleSets: 'No hostable sets available yet. Create a lesson inside Class Studio first.',
    emptySetError: 'The selected vocabulary set contains zero items.',
    timerLabel: 'Seconds per question',
    questionCountLabel: 'Questions',
    allWordsCount: (count) => `All (${count})`,
    modesLabel: 'Question types',
    modeChoiceTranslation: 'Choose translation',
    modeChoiceReverse: 'Reverse choice',
    modeAudioChoice: 'Audio prompt',
    modeImageChoice: 'Image prompt (with photo only)',
    modeQuickType: 'Quick Type',
    lateJoinLabel: 'Allow late joins',
    autoAudioLabel: 'Auto-play pronunciation',
    launchRoomBtn: 'Create Live Room',
    launchingRoomBtn: 'Creating room...',
    launchFromStudio: 'Go Live',
    roomPinHeading: 'Room PIN',
    copyLinkBtn: 'Copy join link',
    linkCopied: 'Link copied',
    scanToJoin: 'Scan QR or enter PIN',
    playersConnected: (count) => (count === 1 ? '1 player connected' : `${count} players connected`),
    waitingForPlayers: 'Waiting for players to join via PIN or QR code…',
    kickPlayer: 'Kick',
    startGameBtn: 'Start Game',
    closeRoomBtn: 'Close Room',
    roomClosedNotice: 'The host closed this Live Arena room.',
    kickedNotice: 'You were removed from this room by the host.',
    leaveRoomBtn: 'Leave Game',
    questionProgress: (current, total) => `Question ${current} of ${total}`,
    getReady: 'Get ready!',
    unlockingSoon: 'Answer options unlock in a moment…',
    answersSubmitted: (answered, total) => `${answered} / ${total} answered`,
    playPronunciation: 'Play pronunciation',
    muteAudio: 'Mute audio',
    unmuteAudio: 'Unmute audio',
    endRoundEarly: 'End Round',
    nextQuestionBtn: 'Next Question',
    showPodiumBtn: 'Show Podium',
    correctAnswerLabel: 'Correct Answer',
    topStandingsTitle: 'Current Standings (Top 5)',
    playerWaitTitle: "You're in!",
    playerWaitHint: 'Watch the shared screen and wait for your host to start the match.',
    answerLockedTitle: 'Answer locked in',
    answerLockedHint: 'Waiting for other players and the round reveal…',
    quickTypePlaceholder: 'Type the matching term…',
    submitAnswerBtn: 'Submit',
    correctFeedback: (pts) => `Correct! +${pts} pts`,
    incorrectFeedback: 'Not this time • 0 pts',
    timeoutFeedback: 'Time expired • 0 pts',
    streakFeedback: (streak) => `${streak}× streak`,
    rankFeedback: (rank, total) => `Rank: #${rank} of ${total}`,
    totalPointsLabel: (pts) => `Total ${pts} pts`,
    podiumTitle: 'Final Podium',
    podiumSubtitle: 'Sharp speed and accuracy across the room — here are the top performers.',
    fullStandingsTitle: 'Full Standings',
    reviewWordsTitle: 'Words to Review',
    reviewWordsEmpty: 'Every word in this match was answered accurately!',
    personalStatsTitle: 'Your Match Summary',
    accuracyLabel: 'Accuracy',
    bestStreakLabel: 'Best Streak',
    avgSpeedLabel: 'Avg Response',
    playAgainBtn: 'Play Again',
    backToHubBtn: 'Back to Live Arena',
    shortcutsHint: 'Keys: Space / Right Arrow = advance, M = mute audio',
    syncMistakesNote: 'Missed terms were queued into Practice Mistakes without changing lesson checkpoints.',
    showQrBtn: 'Show QR Code',
    hideQrBtn: 'Hide QR Code',
    miniGames: {
      widgetTitle: 'Waiting Mini-Games',
      widgetSubtitle: 'Play while waiting — pauses automatically as soon as the host starts.',
      showBtn: 'Open mini-games',
      hideBtn: 'Hide mini-games',
      scoreLabel: 'Score',
      bestLabel: 'Best',
      comboLabel: 'Combo',
      livesLabel: 'Lives',
      playAgainBtn: 'Play Again',
      flappyTitle: 'Flappy Avox',
      flappyHint: 'Tap or press Space to fly through the geometric gates.',
      flappyStartBtn: 'Take Flight',
      flappyFlapBtn: 'Flap',
      runnerTitle: 'Avox Runner',
      runnerHint: 'Jump over blocks or hold Down to duck under high barriers.',
      runnerStartBtn: 'Start Run',
      runnerJumpBtn: 'Jump',
      runnerDuckBtn: 'Duck',
      reflexTitle: 'Reflex Slovíčko',
      reflexHint: 'Tap the falling tile matching the prompt before it reaches the bottom.',
      reflexStartBtn: 'Start Reflex',
      reflexPromptPrefix: 'Catch translation:',
    },
    errors: {
      pinInvalid: 'Enter a valid 6-digit PIN.',
      nicknameRequired: 'Enter a nickname (at least 2 characters).',
      sessionNotFound: 'No live room found for that PIN.',
      sessionClosed: 'This live room has already ended.',
      lateJoinLocked: 'This match is already underway and late join is disabled.',
      alreadyKicked: 'You cannot rejoin this room.',
      duplicateNickname: 'That nickname is already taken in this room — pick another.',
      unauthorizedHost: 'Only teachers, package creators, or admins can control this room.',
      roundClosed: 'Round is closed and no longer accepting answers.',
      createFailed: 'Could not create the live room. Please try again.',
      packageNotFound: 'The selected vocabulary set could not be found. Refresh or pick another set.',
      serviceUnavailable: 'Live Arena service is not enabled on the server yet (database migration missing).',
      joinFailed: 'Could not join the live room. Check the PIN and try again.',
    },
  },
};

export function getTranslations(lang: AppLanguage): Translations {
  return lang === 'en' ? en : cs;
}
