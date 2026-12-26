import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_TEXT_LENGTH = 5000;
const isProduction = process.env.NODE_ENV === 'production';

interface LanguageEntry {
  code: string;
  name: string;
}

const SUPPORTED_LANGUAGES: readonly LanguageEntry[] = [
  { code: 'en', name: 'English' },
  { code: 'te', name: 'Telugu' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ta', name: 'Tamil' },
  { code: 'kn', name: 'Kannada' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
];

const VALID_LANGUAGE_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
const LANGUAGE_NAME_MAP = new Map(SUPPORTED_LANGUAGES.map((l) => [l.code, l.name]));

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'MY_GOOGLE_TRANSLATE_API_KEY',
  'YOUR_API_KEY',
  'REPLACE_ME',
]);

function getCleanEnvKey(name: string): string {
  const value = process.env[name]?.trim() ?? '';
  if (!value || PLACEHOLDER_KEYS.has(value)) {
    return '';
  }
  return value;
}

function getActiveProvider(): 'google-cloud' | 'gemini' | 'none' {
  if (getCleanEnvKey('GOOGLE_TRANSLATE_API_KEY')) {
    return 'google-cloud';
  }
  if (getCleanEnvKey('GEMINI_API_KEY')) {
    return 'gemini';
  }
  return 'none';
}

function normalizeCode(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith('zh')) return 'zh';
  return lower.split('-')[0];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage: string;
  provider: 'google-cloud' | 'gemini';
}

async function translateWithGoogleCloud(
  text: string,
  sourceLang: string,
  targetLang: string,
  apiKey: string,
): Promise<TranslationResult> {
  const endpoint = 'https://translation.googleapis.com/language/translate/v2';
  const payload: Record<string, unknown> = {
    q: text,
    target: targetLang === 'zh' ? 'zh-CN' : targetLang,
    format: 'text',
  };
  if (sourceLang !== 'auto') {
    payload.source = sourceLang === 'zh' ? 'zh-CN' : sourceLang;
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });

      const body = (await response.json().catch(() => null)) as
        | {
            data?: {
              translations?: Array<{
                translatedText?: string;
                detectedSourceLanguage?: string;
              }>;
            };
            error?: { code?: number; message?: string; status?: string };
          }
        | null;

      if (!response.ok) {
        const message = body?.error?.message || `Translation API returned status ${response.status}.`;
        const err = new Error(message) as Error & { statusCode?: number };
        if (response.status === 429) {
          err.statusCode = 429;
          throw err;
        }
        if (response.status >= 400 && response.status < 500) {
          err.statusCode = response.status === 403 || response.status === 401 ? 502 : 400;
          throw err;
        }
        err.statusCode = 502;
        lastError = err;
        if (attempt === 0) {
          await sleep(400);
          continue;
        }
        throw err;
      }

      const first = body?.data?.translations?.[0];
      if (!first || typeof first.translatedText !== 'string') {
        const err = new Error('Unexpected response format from Google Cloud Translation API.') as Error & {
          statusCode?: number;
        };
        err.statusCode = 502;
        throw err;
      }

      const detectedRaw = first.detectedSourceLanguage || sourceLang;
      return {
        translatedText: first.translatedText,
        detectedSourceLanguage: normalizeCode(detectedRaw),
        provider: 'google-cloud',
      };
    } catch (error) {
      const typed = error as Error & { statusCode?: number };
      if (typed.statusCode && typed.statusCode < 500) {
        throw typed;
      }
      lastError = typed;
      if (attempt === 0) {
        await sleep(400);
        continue;
      }
      throw typed;
    }
  }

  throw lastError ?? new Error('Unable to reach Google Cloud Translation API.');
}

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGeminiClient;
}

async function translateWithGemini(
  text: string,
  sourceLang: string,
  targetLang: string,
  apiKey: string,
): Promise<TranslationResult> {
  const ai = getGeminiClient(apiKey);
  const targetName = LANGUAGE_NAME_MAP.get(targetLang) ?? targetLang;
  const sourceInstruction =
    sourceLang === 'auto'
      ? 'Automatically detect the source language and return its ISO 639-1 two-letter code (use "zh" for Chinese).'
      : `The source language is ${LANGUAGE_NAME_MAP.get(sourceLang) ?? sourceLang} (${sourceLang}).`;

  const systemInstruction = [
    'You are a precise, natural language translator.',
    sourceInstruction,
    `Translate the user-provided text accurately into ${targetName} (${targetLang}).`,
    'Preserve formatting, line breaks, punctuation, names, numbers, and tone.',
    'Do not add explanations, notes, quotes around the result, or commentary.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join(' ');

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: text,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translatedText: {
                type: 'string',
                description: 'The exact translated text with original line breaks preserved.',
              },
              detectedSourceLanguage: {
                type: 'string',
                description: 'Two-letter ISO 639-1 code of the source language (use "zh" for Chinese).',
              },
            },
            required: ['translatedText', 'detectedSourceLanguage'],
          },
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        const err = new Error('The translation service returned an empty response.') as Error & {
          statusCode?: number;
        };
        err.statusCode = 502;
        throw err;
      }

      const parsed = JSON.parse(rawOutput) as {
        translatedText?: unknown;
        detectedSourceLanguage?: unknown;
      };

      if (typeof parsed.translatedText !== 'string') {
        const err = new Error('The translation service returned an invalid response.') as Error & {
          statusCode?: number;
        };
        err.statusCode = 502;
        throw err;
      }

      const detected =
        typeof parsed.detectedSourceLanguage === 'string' && parsed.detectedSourceLanguage.trim()
          ? normalizeCode(parsed.detectedSourceLanguage)
          : sourceLang === 'auto'
            ? ''
            : sourceLang;

      return {
        translatedText: parsed.translatedText,
        detectedSourceLanguage: detected,
        provider: 'gemini',
      };
    } catch (error) {
      const typed = error as Error & { status?: number; statusCode?: number };
      const code = typed.status ?? typed.statusCode;
      if (code === 429) {
        const rateErr = new Error('Translation rate limit reached. Please wait a moment and try again.') as Error & {
          statusCode?: number;
        };
        rateErr.statusCode = 429;
        throw rateErr;
      }
      if (code === 400 || code === 401 || code === 403) {
        const authErr = new Error(
          'Translation API authentication failed. Please check the server API key configuration.',
        ) as Error & { statusCode?: number };
        authErr.statusCode = 502;
        throw authErr;
      }
      lastError = typed;
      if (attempt === 0) {
        await sleep(450);
        continue;
      }
      throw typed;
    }
  }

  throw lastError ?? new Error('Unable to complete the translation request.');
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const provider = getActiveProvider();
    res.json({
      status: 'ok',
      provider,
      supportedLanguages: SUPPORTED_LANGUAGES,
    });
  });

  app.post('/api/translate', async (req: Request, res: Response) => {
    const body = req.body as {
      text?: unknown;
      sourceLang?: unknown;
      targetLang?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const rawText = typeof body.text === 'string' ? body.text : '';
    const text = rawText.trim();
    const sourceLang = typeof body.sourceLang === 'string' ? normalizeCode(body.sourceLang) : 'auto';
    const targetLang = typeof body.targetLang === 'string' ? normalizeCode(body.targetLang) : '';

    if (!text) {
      res.status(400).json({ error: 'Please enter some text to translate.' });
      return;
    }

    if (rawText.length > MAX_TEXT_LENGTH) {
      res.status(400).json({
        error: `Text exceeds the maximum limit of ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
      });
      return;
    }

    if (sourceLang !== 'auto' && !VALID_LANGUAGE_CODES.has(sourceLang)) {
      res.status(400).json({ error: 'Selected source language is not supported.' });
      return;
    }

    if (!targetLang || !VALID_LANGUAGE_CODES.has(targetLang)) {
      res.status(400).json({ error: 'Please select a valid target language.' });
      return;
    }

    if (sourceLang !== 'auto' && sourceLang === targetLang) {
      const activeProvider = getActiveProvider();
      res.json({
        translatedText: rawText,
        detectedSourceLanguage: sourceLang,
        provider: activeProvider === 'none' ? 'passthrough' : activeProvider,
      });
      return;
    }

    const googleKey = getCleanEnvKey('GOOGLE_TRANSLATE_API_KEY');
    const geminiKey = getCleanEnvKey('GEMINI_API_KEY');

    if (!googleKey && !geminiKey) {
      res.status(503).json({
        error:
          'No translation API key is configured on the server. Set GOOGLE_TRANSLATE_API_KEY or GEMINI_API_KEY in your environment.',
      });
      return;
    }

    try {
      const result = googleKey
        ? await translateWithGoogleCloud(rawText, sourceLang, targetLang, googleKey)
        : await translateWithGemini(rawText, sourceLang, targetLang, geminiKey);

      res.json(result);
    } catch (error) {
      const typed = error as Error & { statusCode?: number };
      const statusCode =
        typed.statusCode && typed.statusCode >= 400 && typed.statusCode < 600
          ? typed.statusCode
          : 502;
      const message =
        statusCode === 502 && !typed.statusCode
          ? 'Translation service is temporarily unavailable. Please try again.'
          : typed.message || 'Translation failed. Please try again.';

      console.error('[translate] error:', statusCode, typed.message);
      res.status(statusCode).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/.*/, (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    const provider = getActiveProvider();
    console.log(`LinguaConnect server running on http://localhost:${PORT} (provider: ${provider})`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start LinguaConnect server:', err);
  process.exit(1);
});
