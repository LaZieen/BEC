import type { TtsAccent } from '@/types';

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  accent: TtsAccent
): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;

  const targetLower = accent.toLowerCase();
  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === targetLower);
  if (exactMatches.length > 0) {
    return (
      exactMatches.find((v) => v.localService) ??
      exactMatches.find((v) => v.default) ??
      exactMatches[0]
    );
  }

  const normalizedPrefix = targetLower.replace('-', '_');
  const altMatches = voices.filter(
    (v) => v.lang.toLowerCase().replace('-', '_') === normalizedPrefix
  );
  if (altMatches.length > 0) {
    return altMatches.find((v) => v.localService) ?? altMatches[0];
  }

  const langPrefix = targetLower.split('-')[0];
  const englishMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  return englishMatches.find((v) => v.localService) ?? englishMatches[0];
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export function speakText(
  text: string,
  accent: TtsAccent = 'en-GB',
  rate: number = 1.0
): void {
  if (!isTtsSupported()) return;

  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return;

  try {
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = accent;
    utterance.rate = Number.isFinite(rate) ? Math.min(2, Math.max(0.5, rate)) : 1.0;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = selectBestVoice(voices, accent);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Fail gracefully if speechSynthesis is blocked by browser policy
  }
}
