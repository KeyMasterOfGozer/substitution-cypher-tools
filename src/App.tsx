export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto max-w-4xl px-4 py-8">
        <header className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight">Substitution Cipher Tools</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Solve substitution ciphers by hand. Everything runs locally in your browser; your text is never sent
            anywhere.
          </p>
        </header>
        <section
          aria-label="Cipher workspace"
          className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400"
        >
          The cipher workspace is coming in the next milestone.
        </section>
      </main>
    </div>
  );
}
