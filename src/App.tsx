import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { HistorySection } from './components/HistorySection';
import { SetupGuide } from './components/SetupGuide';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import {
  loadHistory,
  prependHistoryItem,
  saveHistory,
  type TranslationHistoryItem,
} from './lib/history';
import {
  AUTO_DETECT_CODE,
  getLanguageName,
  MAX_TEXT_LENGTH,
  normalizeLanguageCode,
  SUPPORTED_LANGUAGES,
} from './lib/languages';

interface TranslateApiResponse {
  translatedText?: string;
  detectedSourceLanguage?: string;
  provider?: string;
  error?: string;
}

export default function App() {
  const [sourceLang, setSourceLang] = useState<string>(AUTO_DETECT_CODE);
  const [targetLang, setTargetLang] = useState<string>('te');
  const [sourceText, setSourceText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [detectedLang, setDetectedLang] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [swapRotated, setSwapRotated] = useState<boolean>(false);
  const [history, setHistory] = useState<TranslationHistoryItem[]>(() => loadHistory());

  const copyTimeoutRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { speakingId, speechNotice, speak, stop, clearNotice } = useSpeechSynthesis();

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      abortRef.current?.abort();
    };
  }, []);

  const handleCopy = useCallback(async (id: string, text: string) => {
    const value = text;
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const temp = document.createElement('textarea');
      temp.value = value;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }

    setCopiedId(id);
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  }, []);

  const handleTranslate = useCallback(async () => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setErrorMessage('Please enter some text to translate.');
      textareaRef.current?.focus();
      return;
    }

    if (sourceText.length > MAX_TEXT_LENGTH) {
      setErrorMessage(
        `Text exceeds the maximum limit of ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
      );
      return;
    }

    stop();
    clearNotice();
    setErrorMessage(null);
    setIsLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          sourceLang,
          targetLang,
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as TranslateApiResponse;

      if (!response.ok) {
        throw new Error(data.error || `Translation failed (status ${response.status}).`);
      }

      if (typeof data.translatedText !== 'string') {
        throw new Error('The translation server returned an unexpected response.');
      }

      const detected = normalizeLanguageCode(data.detectedSourceLanguage || sourceLang);
      setTranslatedText(data.translatedText);
      setDetectedLang(detected === 'auto' ? '' : detected);

      setHistory((prev) =>
        prependHistoryItem(prev, {
          sourceText: sourceText.trim(),
          translatedText: data.translatedText as string,
          sourceLang,
          detectedSourceLang: detected === 'auto' ? '' : detected,
          targetLang,
        }),
      );
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to complete translation right now. Please try again.';
      setErrorMessage(message);
      setTranslatedText('');
      setDetectedLang('');
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [clearNotice, sourceLang, sourceText, stop, targetLang]);

  const handleSwapLanguages = useCallback(() => {
    const effectiveSource = sourceLang === AUTO_DETECT_CODE ? detectedLang : sourceLang;
    if (!effectiveSource || effectiveSource === targetLang) {
      if (sourceLang === AUTO_DETECT_CODE && !detectedLang) {
        setErrorMessage('Select a source language or translate once before swapping.');
      }
      return;
    }

    const nextSource = targetLang;
    const nextTarget = effectiveSource;
    stop();
    clearNotice();
    setErrorMessage(null);
    setSwapRotated((prev) => !prev);
    setSourceLang(nextSource);
    setTargetLang(nextTarget);

    if (translatedText) {
      const prevSource = sourceText;
      setSourceText(translatedText);
      setTranslatedText(prevSource);
      setDetectedLang(nextSource);
    }
  }, [clearNotice, detectedLang, sourceLang, sourceText, stop, targetLang, translatedText]);

  const handleClearInput = useCallback(() => {
    stop();
    clearNotice();
    setSourceText('');
    setErrorMessage(null);
    textareaRef.current?.focus();
  }, [clearNotice, stop]);

  const handleClearAll = useCallback(() => {
    abortRef.current?.abort();
    stop();
    clearNotice();
    setIsLoading(false);
    setSourceText('');
    setTranslatedText('');
    setDetectedLang('');
    setErrorMessage(null);
    textareaRef.current?.focus();
  }, [clearNotice, stop]);

  const handleRestoreHistory = useCallback(
    (item: TranslationHistoryItem) => {
      stop();
      clearNotice();
      setErrorMessage(null);
      setSourceText(item.sourceText);
      setTranslatedText(item.translatedText);
      setSourceLang(item.sourceLang || AUTO_DETECT_CODE);
      setDetectedLang(item.detectedSourceLang || '');
      setTargetLang(item.targetLang);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearNotice, stop],
  );

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        void handleTranslate();
      }
    },
    [handleTranslate],
  );

  const canSwap =
    (sourceLang !== AUTO_DETECT_CODE || Boolean(detectedLang)) &&
    (sourceLang === AUTO_DETECT_CODE ? detectedLang !== targetLang : sourceLang !== targetLang);

  const charCount = sourceText.length;
  const isOverLimit = charCount > MAX_TEXT_LENGTH;
  const sourceSpeechCode =
    sourceLang !== AUTO_DETECT_CODE ? sourceLang : detectedLang || 'en';
  const detectedLabel =
    sourceLang === AUTO_DETECT_CODE && detectedLang
      ? `Detected: ${getLanguageName(detectedLang)}`
      : null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a
            href="#translator"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 rounded-md"
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="8" fill="#1D4ED8" />
              <path
                d="M7.5 10.5H15.5M11.5 8V10.5M13.5 10.5C12.7 13.5 10.9 15.8 8.2 17.2M9.6 13.2C10.5 14.5 12 15.9 13.7 16.8"
                stroke="white"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15.2 19.5L17.9 12.8L20.6 19.5M16.1 17.6H19.7"
                stroke="#DBEAFE"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display">LinguaConnect</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#translator"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Translator
            </a>
            <a
              href="#history"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              History
            </a>
            <a
              href="#setup"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Local Setup
            </a>
          </nav>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={!sourceText && !translatedText && !errorMessage}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear All
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="translator" className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-12">
        {/* Heading Block */}
        <div className="max-w-2xl mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Break Language Barriers with Smart Translation.
          </h1>
          <p className="mt-2.5 text-base leading-relaxed text-slate-600">
            Translate naturally across English, Telugu, Hindi, Tamil, Kannada, Malayalam, Spanish,
            French, German, Japanese, and Chinese with instant audio playback and history.
          </p>
        </div>

        {/* Language Control Bar */}
        <div className="mb-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <label htmlFor="source-lang" className="sr-only">
              Source language
            </label>
            <select
              id="source-lang"
              value={sourceLang}
              onChange={(e) => {
                setSourceLang(e.target.value);
                setErrorMessage(null);
              }}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-white pl-4 pr-10 py-3 text-sm font-semibold text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 cursor-pointer"
            >
              <option value={AUTO_DETECT_CODE}>Auto Detect</option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} — {lang.nativeName}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={handleSwapLanguages}
            disabled={!canSwap}
            aria-label="Swap source and target languages"
            title={
              canSwap
                ? 'Swap languages'
                : 'Select a source language or translate first to swap'
            }
            className="self-center flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-200 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-45 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeftRight
              className={`h-4 w-4 transition-transform duration-300 ${
                swapRotated ? 'rotate-180' : 'rotate-0'
              }`}
              aria-hidden="true"
            />
          </button>

          <div className="relative flex-1">
            <label htmlFor="target-lang" className="sr-only">
              Target language
            </label>
            <select
              id="target-lang"
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value);
                setErrorMessage(null);
              }}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-white pl-4 pr-10 py-3 text-sm font-semibold text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} — {lang.nativeName}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Translation Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Left Panel: Enter Your Text */}
          <div className="panel-surface rounded-2xl flex flex-col overflow-hidden transition-shadow focus-within:ring-2 focus-within:ring-blue-600/20 focus-within:border-blue-400">
            <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <label
                  htmlFor="source-text"
                  className="text-sm font-semibold text-slate-800 whitespace-nowrap"
                >
                  Enter Your Text
                </label>
                {detectedLabel && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-xs font-medium text-blue-700 truncate">
                      {detectedLabel}
                    </span>
                  </>
                )}
              </div>

              {sourceText && (
                <button
                  type="button"
                  onClick={handleClearInput}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Clear input text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <textarea
              ref={textareaRef}
              id="source-text"
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type or paste your text here..."
              spellCheck="true"
              className="w-full flex-1 min-h-[220px] sm:min-h-[260px] resize-none bg-transparent px-5 py-4 text-[17px] leading-relaxed text-slate-900 outline-none"
            />

            <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-100 bg-slate-50/50">
              <span
                className={`text-xs font-mono tabular-nums ${
                  isOverLimit ? 'text-rose-600 font-medium' : 'text-slate-500'
                }`}
              >
                {charCount.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => speak('source-panel', sourceText, sourceSpeechCode)}
                  disabled={!sourceText.trim()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer ${
                    speakingId === 'source-panel'
                      ? 'bg-blue-100 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                  aria-label={
                    speakingId === 'source-panel'
                      ? 'Stop reading original text'
                      : 'Listen to original text'
                  }
                >
                  {speakingId === 'source-panel' ? (
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{speakingId === 'source-panel' ? 'Stop' : 'Listen'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('source-panel', sourceText)}
                  disabled={!sourceText}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Copy original text"
                >
                  {copiedId === 'source-panel' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Translated Text */}
          <div className="panel-surface rounded-2xl flex flex-col overflow-hidden bg-slate-50/40">
            <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100 bg-white">
              <span className="text-sm font-semibold text-slate-800 whitespace-nowrap">
                Translated Text
              </span>
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                {getLanguageName(targetLang)}
              </span>
            </div>

            <div
              className="flex-1 min-h-[220px] sm:min-h-[260px] px-5 py-4 overflow-y-auto"
              aria-live="polite"
              aria-busy={isLoading}
            >
              {isLoading ? (
                <div className="space-y-3 pt-1" role="status" aria-label="Translating">
                  <div className="skeleton-line h-5 w-11/12 rounded-md" />
                  <div className="skeleton-line h-5 w-4/5 rounded-md" />
                  <div className="skeleton-line h-5 w-3/5 rounded-md" />
                  <p className="pt-2 text-xs font-medium text-slate-500 flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
                    <span>Translating to {getLanguageName(targetLang)}...</span>
                  </p>
                </div>
              ) : translatedText ? (
                <p className="animate-fade-in text-[17px] leading-relaxed text-slate-900 whitespace-pre-wrap break-words select-text">
                  {translatedText}
                </p>
              ) : (
                <p className="text-[17px] leading-relaxed text-slate-400 select-none">
                  Your translation will appear here.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-100 bg-white">
              <span className="text-xs text-slate-500 tabular-nums">
                {translatedText ? `${translatedText.length.toLocaleString()} chars` : 'Ready'}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => speak('target-panel', translatedText, targetLang)}
                  disabled={!translatedText || isLoading}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer ${
                    speakingId === 'target-panel'
                      ? 'bg-blue-100 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                  aria-label={
                    speakingId === 'target-panel'
                      ? 'Stop speaking translation'
                      : 'Listen to translated text'
                  }
                >
                  {speakingId === 'target-panel' ? (
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{speakingId === 'target-panel' ? 'Stop' : 'Listen'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('target-panel', translatedText)}
                  disabled={!translatedText || isLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Copy translation"
                >
                  {copiedId === 'target-panel' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Translation</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Inline Error or Speech Notice */}
        {(errorMessage || speechNotice) && (
          <div
            role="alert"
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 animate-fade-in"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{errorMessage || speechNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                clearNotice();
              }}
              aria-label="Dismiss message"
              className="shrink-0 rounded-md p-0.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Centered Translate Action Row */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleTranslate()}
            disabled={isLoading || !sourceText.trim() || isOverLimit}
            className="inline-flex min-w-[168px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-8 py-3.5 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(29,78,216,0.55)] transition-all duration-150 hover:bg-blue-800 active:translate-y-px disabled:opacity-50 disabled:shadow-none disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Translating...</span>
              </>
            ) : (
              <span>Translate</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={!sourceText && !translatedText && !errorMessage && !isLoading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Clear All</span>
          </button>
        </div>

        <p className="mt-3 text-center text-xs text-slate-500">
          Tip: Press <kbd className="font-mono text-[11px] bg-white/80 border border-slate-200 rounded px-1.5 py-0.5 text-slate-700">Ctrl</kbd> +{' '}
          <kbd className="font-mono text-[11px] bg-white/80 border border-slate-200 rounded px-1.5 py-0.5 text-slate-700">Enter</kbd> to translate quickly.
        </p>

        {/* Translation History */}
        <HistorySection
          items={history}
          speakingId={speakingId}
          copiedId={copiedId}
          onCopy={(id, text) => void handleCopy(id, text)}
          onSpeak={speak}
          onRestore={handleRestoreHistory}
          onDelete={handleDeleteHistory}
          onClearHistory={handleClearHistory}
        />

        {/* Local Setup Guide */}
        <SetupGuide />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white/60">
        <div className="mx-auto flex flex-col sm:flex-row max-w-6xl items-center justify-between gap-2 px-4 py-6 sm:px-6 lg:px-8 text-xs text-slate-500">
          <p className="font-medium text-slate-700">LinguaConnect</p>
          <p className="flex items-center gap-2 text-center">
            <span>Built with AI Technology.</span>
            <span aria-hidden="true">·</span>
            <span>Smart Language Translation Tool.</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
