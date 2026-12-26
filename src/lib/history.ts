export interface TranslationHistoryItem {
  id: string;
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  detectedSourceLang: string;
  targetLang: string;
  createdAt: number;
}

const STORAGE_KEY = 'linguaconnect_history_v1';
const MAX_HISTORY_ITEMS = 30;

export function loadHistory(): TranslationHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TranslationHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as TranslationHistoryItem).id === 'string' &&
        typeof (item as TranslationHistoryItem).sourceText === 'string' &&
        typeof (item as TranslationHistoryItem).translatedText === 'string' &&
        typeof (item as TranslationHistoryItem).targetLang === 'string' &&
        typeof (item as TranslationHistoryItem).createdAt === 'number',
    );
  } catch {
    return [];
  }
}

export function saveHistory(items: TranslationHistoryItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly.
  }
}

export function prependHistoryItem(
  current: TranslationHistoryItem[],
  entry: Omit<TranslationHistoryItem, 'id' | 'createdAt'>,
): TranslationHistoryItem[] {
  const newItem: TranslationHistoryItem = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };

  const deduped = current.filter(
    (item) =>
      !(
        item.sourceText === newItem.sourceText &&
        item.translatedText === newItem.translatedText &&
        item.targetLang === newItem.targetLang
      ),
  );

  return [newItem, ...deduped].slice(0, MAX_HISTORY_ITEMS);
}

export function formatRelativeTime(timestamp: number): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 45) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
