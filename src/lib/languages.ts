export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  speechLang: string;
}

export const AUTO_DETECT_CODE = 'auto';

export const MAX_TEXT_LENGTH = 5000;

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', speechLang: 'en-US' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLang: 'te-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLang: 'hi-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLang: 'ta-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLang: 'kn-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLang: 'ml-IN' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLang: 'es-ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', speechLang: 'fr-FR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', speechLang: 'de-DE' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', speechLang: 'ja-JP' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', speechLang: 'zh-CN' },
];

export const LANGUAGE_BY_CODE: Readonly<Record<string, LanguageOption>> =
  SUPPORTED_LANGUAGES.reduce<Record<string, LanguageOption>>((acc, lang) => {
    acc[lang.code] = lang;
    return acc;
  }, {});

export function normalizeLanguageCode(code?: string | null): string {
  if (!code) return '';
  const lower = code.trim().toLowerCase();
  if (lower === 'auto') return 'auto';
  if (lower.startsWith('zh')) return 'zh';
  const base = lower.split('-')[0];
  return base;
}

export function getLanguageName(code?: string | null): string {
  if (!code) return 'Unknown';
  const normalized = normalizeLanguageCode(code);
  if (normalized === 'auto') return 'Auto Detect';
  return LANGUAGE_BY_CODE[normalized]?.name ?? normalized.toUpperCase();
}

export function getSpeechLang(code?: string | null): string {
  const normalized = normalizeLanguageCode(code);
  return LANGUAGE_BY_CODE[normalized]?.speechLang ?? (code || 'en-US');
}
