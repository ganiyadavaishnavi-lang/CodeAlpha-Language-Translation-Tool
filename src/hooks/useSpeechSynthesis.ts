import { useCallback, useEffect, useRef, useState } from 'react';
import { getSpeechLang } from '../lib/languages';

interface SpeechState {
  speakingId: string | null;
  speechNotice: string | null;
  isSupported: boolean;
  speak: (id: string, text: string, langCode: string) => void;
  stop: () => void;
  clearNotice: () => void;
}

export function useSpeechSynthesis(): SpeechState {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (!isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors in restricted environments.
    }
    activeUtteranceRef.current = null;
    setSpeakingId(null);
  }, [isSupported]);

  const clearNotice = useCallback(() => setSpeechNotice(null), []);

  useEffect(() => {
    return () => {
      if (isSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, [isSupported]);

  const speak = useCallback(
    (id: string, text: string, langCode: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      if (!isSupported) {
        setSpeechNotice('Text-to-speech is not supported in this browser.');
        return;
      }

      if (speakingId === id) {
        stop();
        return;
      }

      setSpeechNotice(null);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore.
      }

      const targetLocale = getSpeechLang(langCode);
      const baseLang = targetLocale.split('-')[0].toLowerCase();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = targetLocale;
      utterance.rate = 0.96;

      const voices = window.speechSynthesis.getVoices();
      const exactMatch = voices.find(
        (v) => v.lang.toLowerCase() === targetLocale.toLowerCase(),
      );
      const prefixMatch = voices.find(
        (v) => v.lang.toLowerCase().startsWith(baseLang),
      );
      if (exactMatch) {
        utterance.voice = exactMatch;
      } else if (prefixMatch) {
        utterance.voice = prefixMatch;
      }

      utterance.onstart = () => {
        setSpeakingId(id);
      };

      utterance.onend = () => {
        setSpeakingId((prev) => (prev === id ? null : prev));
        activeUtteranceRef.current = null;
      };

      utterance.onerror = (event) => {
        setSpeakingId((prev) => (prev === id ? null : prev));
        activeUtteranceRef.current = null;
        if (event.error !== 'interrupted' && event.error !== 'canceled') {
          setSpeechNotice(
            `Unable to play audio for ${targetLocale}. Your browser may not have a matching voice installed.`,
          );
        }
      };

      activeUtteranceRef.current = utterance;
      setSpeakingId(id);

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeakingId(null);
        setSpeechNotice('Unable to start speech playback in this browser.');
      }
    },
    [isSupported, speakingId, stop],
  );

  return { speakingId, speechNotice, isSupported, speak, stop, clearNotice };
}
