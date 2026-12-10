let audioCtx: AudioContext | null = null;
let hasUserInteracted = false;
let interactionListenersAttached = false;
let pendingAutoPlay: { text: string; lang: string } | null = null;

const AUTOPLAY_AUDIO_STORAGE_KEY = 'avox_autoplay_audio_v1';

const LANGUAGE_ALIAS_MAP: Record<string, string> = {
  en: 'en-US',
  'en-us': 'en-US',
  'en-gb': 'en-GB',
  english: 'en-US',
  anglictina: 'en-US',
  'angličtina': 'en-US',
  anglicky: 'en-US',

  es: 'es-ES',
  'es-es': 'es-ES',
  'es-mx': 'es-MX',
  spanish: 'es-ES',
  espanol: 'es-ES',
  'español': 'es-ES',
  spanelstina: 'es-ES',
  'španělština': 'es-ES',
  spanelsky: 'es-ES',
  'španělsky': 'es-ES',

  de: 'de-DE',
  'de-de': 'de-DE',
  german: 'de-DE',
  deutsch: 'de-DE',
  nemcina: 'de-DE',
  'němčina': 'de-DE',
  nemecky: 'de-DE',
  'německy': 'de-DE',

  it: 'it-IT',
  'it-it': 'it-IT',
  italian: 'it-IT',
  italiano: 'it-IT',
  italstina: 'it-IT',
  'italština': 'it-IT',
  italsky: 'it-IT',

  fr: 'fr-FR',
  'fr-fr': 'fr-FR',
  french: 'fr-FR',
  francais: 'fr-FR',
  'français': 'fr-FR',
  francouzstina: 'fr-FR',
  'francouzština': 'fr-FR',
  francouzsky: 'fr-FR',

  ru: 'ru-RU',
  'ru-ru': 'ru-RU',
  russian: 'ru-RU',
  'русский': 'ru-RU',
  rustina: 'ru-RU',
  'ruština': 'ru-RU',
  rusky: 'ru-RU',

  pl: 'pl-PL',
  'pl-pl': 'pl-PL',
  polish: 'pl-PL',
  polski: 'pl-PL',
  polstina: 'pl-PL',
  'polština': 'pl-PL',
  polsky: 'pl-PL',

  cs: 'cs-CZ',
  'cs-cz': 'cs-CZ',
  cz: 'cs-CZ',
  czech: 'cs-CZ',
  cestina: 'cs-CZ',
  'čeština': 'cs-CZ',
  cesky: 'cs-CZ',
  'česky': 'cs-CZ',
};

export function normalizeBcp47Lang(rawLang?: string | null): string {
  const raw = (rawLang ?? '').trim();
  if (!raw) return 'en-US';

  // If passed a language pair string like "Čeština → Italština", extract target right-hand side
  const arrowParts = raw.split(/->|→/);
  const candidate = (arrowParts.length > 1 ? arrowParts[arrowParts.length - 1] : raw).trim();
  const normalized = candidate.toLowerCase();

  if (normalized in LANGUAGE_ALIAS_MAP) {
    return LANGUAGE_ALIAS_MAP[normalized];
  }

  for (const [alias, tag] of Object.entries(LANGUAGE_ALIAS_MAP)) {
    if (alias.length >= 4 && normalized.includes(alias)) {
      return tag;
    }
  }

  const bcp47Match = /^([a-z]{2,3})(?:[-_]([a-z]{2}))?$/i.exec(candidate);
  if (bcp47Match) {
    const base = bcp47Match[1].toLowerCase();
    if (!bcp47Match[2] && base in LANGUAGE_ALIAS_MAP) {
      return LANGUAGE_ALIAS_MAP[base];
    }
    const region = bcp47Match[2] ? `-${bcp47Match[2].toUpperCase()}` : '';
    return `${base}${region}`;
  }

  return 'en-US';
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended' && hasUserInteracted) {
      audioCtx.resume().catch(() => {});
    }
  } catch {
    return null;
  }
  return audioCtx;
}

function performSpeech(text: string, bcp47Lang: string, isAutoPlay: boolean): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = bcp47Lang;
    utterance.rate = 0.92;

    const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    if (voices.length > 0) {
      const normalized = bcp47Lang.toLowerCase();
      const baseLang = normalized.split('-')[0];
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === normalized) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ??
        voices.find((v) => v.lang.toLowerCase() === baseLang);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
    }

    utterance.onerror = (ev: SpeechSynthesisErrorEvent) => {
      if (
        isAutoPlay &&
        (ev?.error === 'not-allowed' || ev?.error === 'audio-busy')
      ) {
        pendingAutoPlay = { text: trimmed, lang: bcp47Lang };
      }
    };

    synth.speak(utterance);
  } catch {
    // Speech synthesis unavailable or blocked; keep silent without console errors
  }
}

export function registerAudioInteractionUnlock(): void {
  if (typeof window === 'undefined' || interactionListenersAttached) return;
  interactionListenersAttached = true;

  const handleFirstInteraction = () => {
    hasUserInteracted = true;
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (pendingAutoPlay) {
      const queued = pendingAutoPlay;
      pendingAutoPlay = null;
      performSpeech(queued.text, queued.lang, false);
    }
  };

  window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
  window.addEventListener('keydown', handleFirstInteraction, { passive: true });
}

export function playTone(
  type: 'correct' | 'wrong' | 'flip' | 'complete' | 'pop',
  enabled: boolean
): void {
  if (!enabled) return;
  registerAudioInteractionUnlock();
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'suspended') return;

  try {
    const now = ctx.currentTime;

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      gainVal: number,
      wave: OscillatorType = 'sine'
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + startOffset + duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (type === 'correct') {
      scheduleNote(587.33, 0, 0.14, 0.08, 'triangle');
      scheduleNote(880.0, 0.07, 0.18, 0.07, 'triangle');
    } else if (type === 'wrong') {
      scheduleNote(220.0, 0, 0.16, 0.06, 'sine');
      scheduleNote(185.0, 0.08, 0.18, 0.05, 'sine');
    } else if (type === 'flip') {
      scheduleNote(440.0, 0, 0.07, 0.03, 'sine');
    } else if (type === 'pop') {
      scheduleNote(520.0, 0, 0.045, 0.028, 'triangle');
    } else if (type === 'complete') {
      scheduleNote(523.25, 0, 0.18, 0.07, 'triangle');
      scheduleNote(659.25, 0.09, 0.18, 0.07, 'triangle');
      scheduleNote(783.99, 0.18, 0.28, 0.08, 'triangle');
    }
  } catch {
    // Ignore WebAudio context limitations
  }
}

export function resolveTtsPayload(
  item: { term: string; translation?: string },
  lessonTtsLang: string = 'en-US'
): { text: string; lang: string } {
  return {
    text: item.term.trim(),
    lang: normalizeBcp47Lang(lessonTtsLang),
  };
}

export function speakWord(
  text: string,
  lang: string = 'en-US',
  options: { isAutoPlay?: boolean } = {}
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;

  registerAudioInteractionUnlock();
  const bcp47Lang = normalizeBcp47Lang(lang);
  const isAutoPlay = Boolean(options.isAutoPlay);

  if (!isAutoPlay) {
    hasUserInteracted = true;
    pendingAutoPlay = null;
    performSpeech(trimmed, bcp47Lang, false);
    return;
  }

  // If autoplay is invoked before user gesture, queue it cleanly without triggering browser warnings
  if (!hasUserInteracted) {
    pendingAutoPlay = { text: trimmed, lang: bcp47Lang };
    return;
  }

  pendingAutoPlay = null;
  performSpeech(trimmed, bcp47Lang, true);
}

export function stopSpeech(): void {
  pendingAutoPlay = null;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore errors
  }
}

export function readAutoPlayAudioPref(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(AUTOPLAY_AUDIO_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function writeAutoPlayAudioPref(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTOPLAY_AUDIO_STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // Ignore storage errors
  }
}
