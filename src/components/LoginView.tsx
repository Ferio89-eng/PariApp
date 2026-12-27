import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { signInWithPassword, translateError } from '../lib/api';
import { ThemeToggle } from './ThemeToggle';

interface LoginViewProps {
  onSuccess: () => void;
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Inserisci il tuo indirizzo email.');
      return;
    }
    if (!password) {
      setError('Inserisci la password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithPassword(email, password);
      onSuccess();
    } catch (err) {
      setError(translateError(err, 'Accesso non riuscito. Verifica email e password.').message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-dvh bg-slate-50 dark:bg-slate-950 flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle compact className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
      </div>
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Colonna introduttiva */}
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 dark:text-teal-400">
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Accesso riservato ai membri</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-[1.1]">
            Pari
          </h1>
          <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-md">
            Il registro mensile per le spese condivise: inserisci spese, entrate e contributi,
            verifica il conguaglio senza arrotondamenti errati e consulta conto economico e stato
            patrimoniale.
          </p>
          <dl className="hidden lg:grid grid-cols-1 gap-y-4 pt-4 border-t border-slate-200 dark:border-slate-800 max-w-md text-sm">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Sicurezza</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                Account chiusi con RLS
              </dd>
            </div>
          </dl>
        </div>

        {/* Scheda di accesso */}
        <section
          aria-labelledby="login-heading"
          className="lg:col-span-6 w-full max-w-md lg:max-w-none mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8"
        >
          <h2
            id="login-heading"
            className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Accedi
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Usa l&apos;email e la password del tuo account abilitato.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@esempio.it"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Inserisci la password"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-12 py-2.5 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm px-4 py-3 transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900 cursor-pointer"
            >
              {submitting ? 'Accesso in corso…' : 'Entra'}
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
            Le registrazioni pubbliche sono disattivate: solo gli account già abilitati possono
            accedere.
          </p>
        </section>
      </div>
    </main>
  );
}
