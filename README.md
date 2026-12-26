# LinguaConnect – Smart Language Translator

A modern, full-stack language translation web application built with React, Tailwind CSS, and Node.js (Express). Supports instant translation across **11 languages** (English, Telugu, Hindi, Tamil, Kannada, Malayalam, Spanish, French, German, Japanese, and Chinese), automatic source-language detection, language swapping, copy actions, browser text-to-speech, and local translation history.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4
- **Backend (`server.ts`)**: Node.js + Express serving `/api/translate` and `/api/health`
- **Security**: All API keys remain strictly on the server in environment variables—never bundled into or sent to the browser.

The backend supports two live translation engines:

1. **Google Cloud Translation API v2** (used automatically when `GOOGLE_TRANSLATE_API_KEY` is set).
2. **Server-side Gemini API** (used automatically via `GEMINI_API_KEY` when `GOOGLE_TRANSLATE_API_KEY` is not set).

## Local Installation

```bash
npm install
cp .env.example .env
```

## Obtaining & Configuring a Google Cloud Translation API Key

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project and ensure billing is enabled.
3. Navigate to **APIs & Services → Library**, search for **Cloud Translation API**, and click **Enable**.
4. Navigate to **APIs & Services → Credentials**, click **Create Credentials → API key**.
5. *(Recommended)* Restrict the key under **API restrictions** to **Cloud Translation API**.
6. Add the key to your local `.env` file (never commit `.env`):

```env
GOOGLE_TRANSLATE_API_KEY="your-google-cloud-translation-api-key"
```

Alternatively, if you prefer to run with Gemini API on the server, set `GEMINI_API_KEY` in `.env`.

## Running Locally

Development server (Express API + Vite frontend on port `3000`):

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

Production build:

```bash
npm run build
NODE_ENV=production npm start
```
