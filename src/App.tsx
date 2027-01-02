import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BookOpen,
  ListOrdered,
  LogOut,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react';
import { isSupabaseConfigured } from './config.js';
import { supabase } from './lib/supabase';
import {
  AppError,
  createMovimento,
  deleteMovimento,
  eliminaVersamento,
  fetchFondi,
  fetchMembri,
  fetchMovimentiMese,
  fetchSituazioneMese,
  impostaRiservaIniziale,
  registraVersamento,
  signOut,
  translateError,
  updateMovimento,
} from './lib/api';
import { currentMonthIso, formatMonthLabel } from './lib/format';
import type {
  ActiveTab,
  Fondo,
  Membro,
  Movimento,
  MovimentoInput,
  SituazioneMese,
  VersamentoInput,
} from './types/finance';
import { LoginView } from './components/LoginView';
import { MonthSelector } from './components/MonthSelector';
import { MigrationNotice } from './components/MigrationNotice';
import { RiepilogoView } from './components/RiepilogoView';
import { MovimentiView } from './components/MovimentiView';
import { BilancioView } from './components/BilancioView';
import { GuidaView } from './components/GuidaView';
import { MovimentoSheet } from './components/MovimentoSheet';
import { ThemeToggle } from './components/ThemeToggle';

export default function App() {
  const configured = isSupabaseConfigured();

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [fondi, setFondi] = useState<Fondo[]>([]);
  const [activeFondoId, setActiveFondoId] = useState<string>('');
  const [membri, setMembri] = useState<Membro[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonthIso());
  const [activeTab, setActiveTab] = useState<ActiveTab>('riepilogo');

  const [movimenti, setMovimenti] = useState<Movimento[]>([]);
  const [situazione, setSituazione] = useState<SituazioneMese | null>(null);
  const [loadingFondi, setLoadingFondi] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [pageError, setPageError] = useState<string | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingMovimento, setEditingMovimento] = useState<Movimento | null>(null);
  const [savingMovimento, setSavingMovimento] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const loadSeq = useRef(0);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Ascolta lo stato sessione persistente di Supabase
  useEffect(() => {
    if (!configured) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setAuthLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setFondi([]);
        setActiveFondoId('');
        setMembri([]);
        setMovimenti([]);
        setSituazione(null);
        setMigrationError(null);
        setPageError(null);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [configured]);

  // Carica fondi dell'utente autenticato
  const loadFondi = useCallback(async () => {
    if (!session) return;
    setLoadingFondi(true);
    setPageError(null);
    try {
      const list = await fetchFondi();
      setFondi(list);
      setActiveFondoId((prev) => {
        if (prev && list.some((f) => f.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (err) {
      setPageError(translateError(err, 'Impossibile caricare i fondi.').message);
    } finally {
      setLoadingFondi(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      void loadFondi();
    }
  }, [session, loadFondi]);

  // Carica membri, movimenti e situazione calcolata dal DB
  const loadMonthData = useCallback(async () => {
    if (!session || !activeFondoId) return;
    const seq = ++loadSeq.current;
    const fondoId = activeFondoId;
    const mese = selectedMonth;
    setLoadingData(true);
    setPageError(null);
    setMigrationError(null);

    try {
      const [membriList, movimentiList] = await Promise.all([
        fetchMembri(fondoId),
        fetchMovimentiMese(fondoId, mese),
      ]);
      if (seq !== loadSeq.current) return;
      setMembri(membriList);
      setMovimenti(movimentiList);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setPageError(translateError(err, 'Errore nel caricamento dei dati del mese.').message);
      setLoadingData(false);
      return;
    }

    try {
      const sit = await fetchSituazioneMese(fondoId, mese);
      if (seq !== loadSeq.current) return;
      setSituazione(sit);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      const appErr = err instanceof AppError ? err : translateError(err, 'Errore nel calcolo del mese.');
      setSituazione(null);
      if (appErr.isMigrationMissing) {
        setMigrationError(appErr.message);
      } else {
        setPageError(appErr.message);
      }
    } finally {
      if (seq === loadSeq.current) {
        setLoadingData(false);
      }
    }
  }, [session, activeFondoId, selectedMonth]);

  useEffect(() => {
    if (session && activeFondoId) {
      setMovimenti([]);
      setSituazione(null);
      void loadMonthData();
    }
  }, [session, activeFondoId, selectedMonth, loadMonthData]);

  const activeFondo = useMemo(
    () => fondi.find((f) => f.id === activeFondoId) ?? null,
    [fondi, activeFondoId]
  );

  const currentMember = useMemo(
    () => membri.find((m) => m.user_id === session?.user?.id) ?? null,
    [membri, session]
  );

  const situazioneDelMese = useMemo(() => {
    if (!situazione) return null;
    return situazione.mese.slice(0, 10) === selectedMonth ? situazione : null;
  }, [situazione, selectedMonth]);

  const canEditMonth = Boolean(activeFondoId && membri.length > 0 && !loadingData);

  async function handleSaveMovimento(payload: MovimentoInput, editingId: string | null) {
    setSavingMovimento(true);
    try {
      if (editingId) {
        await updateMovimento(editingId, {
          data: payload.data,
          mese: payload.mese,
          descrizione: payload.descrizione,
          causale: payload.causale,
          tipo: payload.tipo,
          importo: payload.importo,
          persona: payload.persona,
        });
        showToast('Movimento aggiornato.');
      } else {
        await createMovimento(payload);
        if (payload.mese !== selectedMonth) {
          showToast(`Salvato in ${formatMonthLabel(payload.mese)}.`);
        } else {
          showToast('Movimento aggiunto.');
        }
      }
      await loadMonthData();
    } finally {
      setSavingMovimento(false);
    }
  }

  async function handleDeleteMovimento(movimento: Movimento) {
    setBusyDeleteId(movimento.id);
    try {
      await deleteMovimento(movimento.id);
      showToast('Movimento eliminato.');
      await loadMonthData();
    } catch (err) {
      showToast(translateError(err, 'Impossibile eliminare il movimento.').message, 'err');
    } finally {
      setBusyDeleteId(null);
    }
  }

  async function handleRegistraVersamento(input: Omit<VersamentoInput, 'fondo_id'>) {
    if (!activeFondoId) return;
    setBusyAction(true);
    try {
      await registraVersamento({ ...input, fondo_id: activeFondoId });
      const updated = await fetchSituazioneMese(activeFondoId, selectedMonth);
      setSituazione(updated);
      showToast('Versamento registrato.');
    } catch (err) {
      const appErr = translateError(err, 'Impossibile registrare il versamento.');
      showToast(appErr.message, 'err');
      throw appErr;
    } finally {
      setBusyAction(false);
    }
  }

  async function handleEliminaVersamento(id: string) {
    if (!activeFondoId) return;
    setBusyAction(true);
    try {
      await eliminaVersamento(id);
      const updated = await fetchSituazioneMese(activeFondoId, selectedMonth);
      setSituazione(updated);
      showToast('Versamento eliminato. Il residuo è stato ripristinato.');
    } catch (err) {
      const appErr = translateError(err, 'Impossibile eliminare il versamento.');
      showToast(appErr.message, 'err');
      throw appErr;
    } finally {
      setBusyAction(false);
    }
  }

  async function handleImpostaRiserva(riserva: number) {
    if (!activeFondoId) return;
    setBusyAction(true);
    try {
      await impostaRiservaIniziale(activeFondoId, selectedMonth, riserva);
      const updated = await fetchSituazioneMese(activeFondoId, selectedMonth);
      setSituazione(updated);
      showToast('Riserva iniziale aggiornata.');
    } catch (err) {
      showToast(translateError(err, 'Impossibile aggiornare la riserva.').message, 'err');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLogout() {
    try {
      await signOut();
    } catch (err) {
      showToast(translateError(err, 'Errore durante l\'uscita.').message, 'err');
    }
  }

  function openNewMovimento() {
    if (!canEditMonth) return;
    setEditingMovimento(null);
    setSheetOpen(true);
  }

  function openEditMovimento(m: Movimento) {
    if (!canEditMonth) return;
    setEditingMovimento(m);
    setSheetOpen(true);
  }

  if (!configured) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Configurazione Supabase mancante
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Inserisci l&apos;URL del progetto e la chiave publishable (anon) in{' '}
            <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
              src/config.js
            </code>{' '}
            oppure configura le variabili <code className="font-mono text-xs">VITE_SUPABASE_URL</code> e{' '}
            <code className="font-mono text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
          </p>
        </div>
      </main>
    );
  }

  if (authLoading) {
    return (
      <main className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">Caricamento in corso…</p>
      </main>
    );
  }

  if (!session) {
    return <LoginView onSuccess={() => void loadFondi()} />;
  }

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top Bar Contract: 3 zone su desktop, compatta su mobile */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 h-12 lg:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: solo wordmark */}
          <a
            href="#riepilogo"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('riepilogo');
            }}
            className="font-display text-lg lg:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
          >
            Pari
          </a>

          {/* Zone 2: link desktop */}
          <nav
            aria-label="Navigazione principale"
            className="hidden lg:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'riepilogo', label: 'Riepilogo' },
                { id: 'movimenti', label: 'Movimenti' },
                { id: 'bilancio', label: 'Bilancio' },
                { id: 'guida', label: 'Guida' },
              ] as Array<{ id: ActiveTab; label: string }>
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-t ${
                    active
                      ? 'border-teal-700 dark:border-teal-400 text-slate-900 dark:text-white font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 azione primaria su desktop, uscita compatta su mobile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openNewMovimento}
              disabled={!canEditMonth}
              className="hidden lg:inline-flex min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 text-sm font-semibold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nuovo movimento</span>
            </button>

            <div className="lg:hidden">
              <ThemeToggle compact />
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Esci dall'account"
              className="lg:hidden min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Esci</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenuto principale */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-12 space-y-6">
        {/* Toolbar contestuale: mese, fondo attivo e utente/esci desktop */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            activeTab === 'guida' && fondi.length <= 1 ? 'max-lg:hidden' : ''
          }`}
        >
          {activeTab !== 'guida' && (
            <MonthSelector selectedMonth={selectedMonth} onChange={setSelectedMonth} />
          )}

          <div
            className={`flex flex-wrap items-center gap-3 text-sm sm:ml-auto ${
              fondi.length > 1 ? '' : 'max-lg:hidden'
            }`}
          >
            {fondi.length > 1 ? (
              <div className="flex items-center gap-2">
                <label htmlFor="fondo-select" className="text-xs text-slate-500 dark:text-slate-400">
                  Fondo
                </label>
                <select
                  id="fondo-select"
                  value={activeFondoId}
                  onChange={(e) => setActiveFondoId(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  {fondi.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              activeFondo && (
                <p className="hidden lg:block text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  <span>{activeFondo.nome}</span>
                  {currentMember && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {currentMember.nome}
                      </span>
                    </>
                  )}
                </p>
              )
            )}

            <div className="hidden lg:block">
              <ThemeToggle compact />
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden lg:inline-flex min-h-[38px] px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 items-center gap-1.5 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Esci</span>
            </button>
          </div>
        </div>

        {/* Avviso errore generico */}
        {pageError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
          >
            {pageError}
          </div>
        )}

        {/* Nessun fondo associato */}
        {!loadingFondi && fondi.length === 0 && !pageError && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Nessun fondo disponibile
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Il tuo account non risulta associato ad alcun fondo in{' '}
              <code className="font-mono text-xs">membri</code>. Verifica i dati su Supabase.
            </p>
          </div>
        )}

        {/* Avviso migrazioni mancanti */}
        {migrationError && activeTab !== 'movimenti' && activeTab !== 'guida' && (
          <MigrationNotice message={migrationError} onRetry={() => void loadMonthData()} />
        )}

        {/* Stato di caricamento pulito */}
        {(loadingFondi || loadingData) && !situazione && movimenti.length === 0 && fondi.length > 0 && (
          <div className="space-y-4" aria-busy="true" aria-label="Caricamento dati">
            <div className="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          </div>
        )}

        {/* Viste attive */}
        {activeFondoId && !loadingFondi && (
          <>
            {activeTab === 'riepilogo' && situazioneDelMese && (
              <RiepilogoView
                situazione={situazioneDelMese}
                membri={membri}
                onRegistraVersamento={handleRegistraVersamento}
                onEliminaVersamento={handleEliminaVersamento}
                onImpostaRiserva={handleImpostaRiserva}
                onOpenNewMovimento={openNewMovimento}
                onGoToMovimenti={() => setActiveTab('movimenti')}
                busyAction={busyAction}
              />
            )}

            {activeTab === 'movimenti' && !loadingData && (
              <MovimentiView
                movimenti={movimenti}
                membri={membri}
                fondoNome={activeFondo?.nome ?? 'fondo'}
                selectedMonth={selectedMonth}
                onAdd={openNewMovimento}
                onEdit={openEditMovimento}
                onDelete={handleDeleteMovimento}
                busyDeleteId={busyDeleteId}
              />
            )}

            {activeTab === 'bilancio' && situazioneDelMese && (
              <BilancioView situazione={situazioneDelMese} />
            )}

            {activeTab === 'bilancio' && !situazioneDelMese && !loadingData && !migrationError && !pageError && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
                Nessun dato di bilancio disponibile per questo mese.
              </div>
            )}

            {activeTab === 'guida' && <GuidaView />}
          </>
        )}
      </main>

      {/* Bottom Tab Bar mobile (compatta, thumb-friendly) */}
      <nav
        aria-label="Navigazione inferiore"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('riepilogo')}
            aria-current={activeTab === 'riepilogo' ? 'page' : undefined}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
              activeTab === 'riepilogo'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Wallet className="w-5 h-5" aria-hidden="true" />
            <span>Riepilogo</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('movimenti')}
            aria-current={activeTab === 'movimenti' ? 'page' : undefined}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
              activeTab === 'movimenti'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ListOrdered className="w-5 h-5" aria-hidden="true" />
            <span>Movimenti</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bilancio')}
            aria-current={activeTab === 'bilancio' ? 'page' : undefined}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
              activeTab === 'bilancio'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Scale className="w-5 h-5" aria-hidden="true" />
            <span>Bilancio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guida')}
            aria-current={activeTab === 'guida' ? 'page' : undefined}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${
              activeTab === 'guida'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-5 h-5" aria-hidden="true" />
            <span>Guida</span>
          </button>

          <button
            type="button"
            onClick={openNewMovimento}
            disabled={!canEditMonth}
            className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400 disabled:opacity-40 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>Voce</span>
          </button>
        </div>
      </nav>

      {/* Modale / Bottom Sheet inserimento o modifica */}
      <MovimentoSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingMovimento(null);
        }}
        fondoId={activeFondoId}
        selectedMonth={selectedMonth}
        membri={membri}
        currentUserId={session.user.id}
        editingMovimento={editingMovimento}
        onSubmit={handleSaveMovimento}
        saving={savingMovimento}
      />

      {/* Toast notifica breve */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate ${
            toast.tone === 'err'
              ? 'bg-rose-800 text-white'
              : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
