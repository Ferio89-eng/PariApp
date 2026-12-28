export function GuidaView() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Guida
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
          Pari serve a due persone per registrare le spese condivise del mese, capire chi deve
          versare quanto all&apos;altra e leggere il bilancio del fondo. Qui trovi i principi e i
          calcoli che portano a quel risultato.
        </p>
      </header>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Come si usa
        </h2>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <li>Scegli il mese di competenza in alto.</li>
          <li>
            In Movimenti registra ogni voce: spesa, entrata o contributo, con data, importo e
            persona.
          </li>
          <li>
            In Riepilogo leggi il conguaglio: chi deve versare, quanto, e se c&apos;è un riporto dal
            mese prima.
          </li>
          <li>
            Quando il conguaglio è stato pagato, usa Segna come versato e indica la data.
          </li>
          <li>In Bilancio controlli conto economico e stato patrimoniale dello stesso mese.</li>
        </ol>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          I tre tipi di movimento
        </h2>
        <dl className="space-y-3 text-sm leading-relaxed">
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">Spesa</dt>
            <dd className="text-slate-700 dark:text-slate-300">
              Un costo pagato da una delle due persone. Riduce il fondo cassa e si divide a metà.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">Entrata</dt>
            <dd className="text-slate-700 dark:text-slate-300">
              Un incasso del fondo, per esempio un assegno o un regalo. Aumenta il fondo cassa e
              riduce la spesa da dividere.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">Contributo</dt>
            <dd className="text-slate-700 dark:text-slate-300">
              Un versamento di appianamento verso il fondo. Entra solo nel fondo cassa e non cambia
              la quota da dividere.
            </dd>
          </div>
        </dl>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          La data è il giorno in cui è avvenuto il movimento. Il mese di competenza dice a quale
          mese appartiene il calcolo, anche se la data cade in un altro mese.
        </p>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Come si arriva al conguaglio
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            Prima si sommano le spese del mese e si sottraggono le entrate. Il risultato è la spesa
            netta da dividere.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Spesa netta da dividere = spese − entrate
          </p>
          <p>
            I contributi restano fuori da questa divisione. Poi la spesa netta si divide tra le due
            persone. La quota della prima persona si arrotonda al centesimo; la quota della seconda
            è ciò che resta, così le due quote sommate coincidono sempre con la spesa netta e non
            si perde né si crea un centesimo.
          </p>
          <p>
            Per ciascuna persona si calcola quanto ha messo di suo: spese pagate meno entrate
            incassate. I contributi non entrano in questo netto.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Netto della persona = spese pagate − entrate incassate
          </p>
          <p>
            Il saldo del mese è la differenza tra quel netto e la quota dovuta. Chi ha un saldo
            positivo ha anticipato più della propria quota; chi ha un saldo negativo deve
            recuperare. I due saldi sono uguali e opposti: uno deve versare all&apos;altro
            esattamente quell&apos;importo.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Saldo del mese = netto − quota
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Riporto e versamento
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            Se il mese precedente non è stato segnato come versato, il suo conguaglio si riporta
            nel mese corrente. Il conguaglio da pagare è quindi il saldo del mese più il riporto.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Conguaglio da versare = saldo del mese + riporto
          </p>
          <p>
            Se il mese precedente risulta versato, il riporto è zero e resta solo il saldo del mese
            corrente. Se il conguaglio è zero, le due persone sono in pari.
          </p>
          <p>
            Segna come versato registra la data del pagamento. Da quel momento il conguaglio di
            quel mese non si riporta più al mese dopo, e la riserva iniziale del mese successivo
            diventa il fondo cassa del mese appena chiuso.
          </p>
          <p>
            Annulla versamento toglie quella data e ripristina la riserva che il mese successivo
            aveva prima del versamento. Se il mese successivo è già stato versato, l&apos;annullo
            si ferma: prima va annullato il versamento del mese successivo.
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Fondo cassa e riserva
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            La riserva iniziale è il denaro del fondo all&apos;inizio del mese. Nel primo mese si
            imposta a mano. Nei mesi successivi, all&apos;apertura, parte dal fondo cassa del mese
            precedente.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Fondo cassa = riserva iniziale + entrate + contributi − spese
          </p>
          <p>
            La riserva di un mese già aperto resta quella salvata, anche se poi cambiano i
            movimenti del mese prima. Se il valore salvato non coincide più con il fondo cassa del
            mese precedente, il Riepilogo lo segnala. Ricalcola riserva aggiorna quel valore solo
            dopo una conferma. Modifica permette di correggere la riserva a mano.
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Come si legge il bilancio
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>Il conto economico dice se il mese ha prodotto un utile o una perdita.</p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Ricavi = entrate + contributi
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Costi = spese
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Utile netto = ricavi − costi
          </p>
          <p>
            Lo stato patrimoniale mette a confronto ciò che il fondo ha e ciò che deve, più la
            riserva e l&apos;utile.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Attività = fondo cassa + credito verso l&apos;altro membro
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Passività e netto = debito verso l&apos;altro membro + riserva iniziale + utile netto
          </p>
          <p>
            Il credito e il debito hanno lo stesso importo del conguaglio: sono i due lati dello
            stesso saldo tra le due persone. Se attività e passività più netto coincidono, il
            bilancio è in pareggio.
          </p>
        </div>
      </section>
    </div>
  );
}
