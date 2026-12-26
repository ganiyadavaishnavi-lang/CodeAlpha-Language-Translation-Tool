import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  History,
  Search,
  Trash2,
  Volume2,
  Square,
} from 'lucide-react';
import { formatRelativeTime, type TranslationHistoryItem } from '../lib/history';
import { getLanguageName } from '../lib/languages';

interface HistorySectionProps {
  items: TranslationHistoryItem[];
  speakingId: string | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onSpeak: (id: string, text: string, langCode: string) => void;
  onRestore: (item: TranslationHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearHistory: () => void;
}

export function HistorySection({
  items,
  speakingId,
  copiedId,
  onCopy,
  onSpeak,
  onRestore,
  onDelete,
  onClearHistory,
}: HistorySectionProps) {
  const [query, setQuery] = useState('');

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter(
      (item) =>
        item.sourceText.toLowerCase().includes(trimmed) ||
        item.translatedText.toLowerCase().includes(trimmed) ||
        getLanguageName(item.detectedSourceLang || item.sourceLang)
          .toLowerCase()
          .includes(trimmed) ||
        getLanguageName(item.targetLang).toLowerCase().includes(trimmed),
    );
  }, [items, query]);

  return (
    <section id="history" className="mt-14 scroll-mt-24">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-4 border-b border-slate-300/70">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Translation History
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Saved locally in your browser.{' '}
            <span className="tabular-nums text-slate-500">
              {items.length} {items.length === 1 ? 'entry' : 'entries'}
            </span>
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search history..."
                aria-label="Search translation history"
                className="w-full sm:w-56 rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-12 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-200/70 text-slate-500">
            <History className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-800">No translations yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Translate a phrase above and it will be saved here for quick reference.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm text-slate-600">
            No history entries match &ldquo;{query.trim()}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-2 text-sm font-medium text-blue-700 hover:text-blue-800 underline underline-offset-4 cursor-pointer"
          >
            Reset search
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200/90">
          {filteredItems.map((item) => {
            const sourceLabel = getLanguageName(item.detectedSourceLang || item.sourceLang);
            const targetLabel = getLanguageName(item.targetLang);
            const origCopyId = `hist-src-${item.id}`;
            const transCopyId = `hist-tgt-${item.id}`;
            const speakId = `hist-spk-${item.id}`;
            const isSpeaking = speakingId === speakId;

            return (
              <li
                key={item.id}
                className="group py-5 transition-colors hover:bg-white/60 -mx-3 px-3 rounded-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <span className="text-slate-700">{sourceLabel}</span>
                    <span aria-hidden="true" className="text-slate-400">
                      →
                    </span>
                    <span className="text-slate-700">{targetLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeTime(item.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRestore(item)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer"
                      title="Load into translator"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Load</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSpeak(speakId, item.translatedText, item.targetLang)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 whitespace-nowrap shrink-0 cursor-pointer ${
                        isSpeaking
                          ? 'bg-blue-100 text-blue-800'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      }`}
                      aria-label={isSpeaking ? 'Stop speaking translation' : 'Listen to translation'}
                    >
                      {isSpeaking ? (
                        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 shrink-0 cursor-pointer"
                      aria-label="Delete history entry"
                      title="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm leading-relaxed text-slate-600 break-words whitespace-pre-wrap">
                      {item.sourceText}
                    </p>
                    <button
                      type="button"
                      onClick={() => onCopy(origCopyId, item.sourceText)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 cursor-pointer"
                      aria-label="Copy original text"
                      title="Copy original text"
                    >
                      {copiedId === origCopyId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only sm:not-sr-only">Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm leading-relaxed font-medium text-slate-900 break-words whitespace-pre-wrap">
                      {item.translatedText}
                    </p>
                    <button
                      type="button"
                      onClick={() => onCopy(transCopyId, item.translatedText)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 cursor-pointer"
                      aria-label="Copy translated text"
                      title="Copy translated text"
                    >
                      {copiedId === transCopyId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only sm:not-sr-only">Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
