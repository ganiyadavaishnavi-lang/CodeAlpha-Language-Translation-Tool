export function SetupGuide() {
  return (
    <section id="setup" className="mt-14 scroll-mt-24 pt-10 border-t border-slate-300/70">
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          Local Setup &amp; Server Configuration
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          LinguaConnect keeps all translation credentials strictly on the Node.js backend. When{' '}
          <code className="font-mono text-[13px] text-slate-800 bg-white/80 px-1.5 py-0.5 rounded">
            GOOGLE_TRANSLATE_API_KEY
          </code>{' '}
          is set in your server environment, requests route directly to the Google Cloud Translation
          API v2. Otherwise, the server automatically translates with the configured Gemini backend.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">01. Install dependencies</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Run <code className="font-mono text-[13px] text-slate-800">npm install</code> and copy{' '}
            <code className="font-mono text-[13px] text-slate-800">.env.example</code> to{' '}
            <code className="font-mono text-[13px] text-slate-800">.env</code> in the project root.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-900">02. Configure Cloud Translation</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Enable the Cloud Translation API in Google Cloud Console, create a restricted API key,
            and set{' '}
            <code className="font-mono text-[13px] text-slate-800">GOOGLE_TRANSLATE_API_KEY</code>{' '}
            in <code className="font-mono text-[13px] text-slate-800">.env</code>.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-900">03. Start the server</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Run <code className="font-mono text-[13px] text-slate-800">npm run dev</code> and open{' '}
            <code className="font-mono text-[13px] text-slate-800">http://localhost:3000</code>.
            Keep <code className="font-mono text-[13px] text-slate-800">.env</code> out of version
            control.
          </p>
        </div>
      </div>
    </section>
  );
}
