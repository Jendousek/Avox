let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(
  type: 'correct' | 'wrong' | 'flip' | 'complete',
  enabled: boolean
): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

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
  } else if (type === 'complete') {
    scheduleNote(523.25, 0, 0.18, 0.07, 'triangle');
    scheduleNote(659.25, 0.09, 0.18, 0.07, 'triangle');
    scheduleNote(783.99, 0.18, 0.28, 0.08, 'triangle');
  }
}

export function resolveTtsPayload(
  item: { term: string; translation?: string },
  lessonTtsLang: string = 'en-US'
): { text: string; lang: string } {
  return {
    text: item.term.trim(),
    lang: lessonTtsLang.trim() || 'en-US',
  };
}

export function speakWord(text: string, lang: string = 'en-US'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = lang;
    utterance.rate = 0.92;

    const voices = synth.getVoices();
    if (voices.length > 0) {
      const normalized = lang.toLowerCase();
      const baseLang = normalized.split('-')[0];
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === normalized) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ??
        voices.find((v) => v.lang.toLowerCase() === baseLang);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
    }

    synth.speak(utterance);
  } catch {
    // Speech synthesis unavailable in headless or restricted contexts
  }
}
