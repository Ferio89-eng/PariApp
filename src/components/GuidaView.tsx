import type { ReactNode } from 'react';

function Esempio({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 px-4 py-3 space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
        Esempio
      </p>
      <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-1.5">
        {children}
      </div>
    </div>
  );
}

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
            Quando paghi, anche in più rate, registra il versamento dal Riepilogo e indica data, importo e mese.
          </li>
          <li>In Bilancio controlli conto economico e stato patrimoniale dello stesso mese.</li>
        </ol>
        <Esempio>
          <p>
            Scegli gennaio come mese di competenza. In Movimenti registri le spese di 80,01 € e
            20,00 €, l&apos;entrata di 10,00 € ricevuta dalla prima persona e il contributo di
            15,00 €. In Riepilogo leggi che la seconda persona versa alla prima 37,50 €, compreso
            il riporto di 12,50 € del mese precedente. Quando il pagamento è fatto, registri il
            versamento con la data, supponiamo il 5 febbraio. In Bilancio controlli i
            prospetti di gennaio.
          </p>
        </Esempio>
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
              Un incasso della persona che l&apos;ha ricevuto, per esempio un assegno o un regalo.
              Riduce la spesa da dividere e il netto di quella persona, e aumenta il fondo cassa.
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
        <Esempio>
          <p>
            La spesa di 80,01 € riduce il fondo cassa di 80,01 € ed entra nella divisione a metà.
            L&apos;entrata di 10,00 €, ricevuta dalla prima persona, riduce di 10,00 € la spesa da
            dividere e il netto della prima persona, e aumenta il fondo cassa di 10,00 €. Il
            contributo di 15,00 € aumenta il fondo cassa di 15,00 € e lascia invariata la quota da
            dividere.
          </p>
        </Esempio>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          La data è il giorno in cui è avvenuto il movimento. Il mese di competenza dice a quale
          mese appartiene il calcolo, anche se la data cade in un altro mese.
        </p>
        <Esempio>
          <p>
            Una spesa pagata il 2 febbraio, con mese di competenza gennaio, entra nel calcolo di
            gennaio e non in quello di febbraio.
          </p>
        </Esempio>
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
          <Esempio>
            <p>
              Spese = 80,01 € + 20,00 € = 100,01 €. Entrate = 10,00 €. Spesa netta da dividere =
              100,01 € − 10,00 € = 90,01 €.
            </p>
          </Esempio>
          <p>
            L&apos;entrata è un incasso della persona che l&apos;ha ricevuto e si sottrae dalle
            spese: riduce la spesa netta da dividere e il netto di quella persona. Il contributo è
            un versamento di appianamento verso il fondo: aumenta il fondo cassa e lascia
            invariata la spesa da dividere. I contributi restano fuori dalla divisione della spesa
            netta, che si divide tra le due persone. La prima persona è quella il cui nome viene
            prima in ordine alfabetico. La quota della prima persona si arrotonda al centesimo; la
            quota della seconda è ciò che resta, così le due quote sommate coincidono sempre con
            la spesa netta e non si perde né si crea un centesimo.
          </p>
          <Esempio>
            <p>
              Il contributo di 15,00 € non entra nei 90,01 €. La metà di 90,01 € è 45,005 €, che
              si arrotonda a 45,01 €: questa è la quota della prima persona. La quota della seconda
              è 90,01 € − 45,01 € = 45,00 €. Le due quote sommate fanno di nuovo 90,01 €.
            </p>
          </Esempio>
          <p>
            Per ciascuna persona si calcola quanto ha messo di suo: spese pagate meno entrate
            incassate. I contributi non entrano in questo netto.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Netto della persona = spese pagate − entrate incassate
          </p>
          <Esempio>
            <p>
              Netto della prima persona = 80,01 € − 10,00 € = 70,01 €. Netto della seconda = 20,00
              € − 0,00 € = 20,00 €. Il contributo di 15,00 € non aumenta il netto della seconda
              persona.
            </p>
          </Esempio>
          <p>
            Il saldo del mese è la differenza tra quel netto (spese proprie meno entrate proprie) e
            la quota dovuta. Chi ha un saldo
            positivo ha anticipato più della propria quota; chi ha un saldo negativo deve
            recuperare. I due saldi sono uguali e opposti: uno deve versare all&apos;altro
            esattamente quell&apos;importo.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Saldo del mese = netto − quota
          </p>
          <Esempio>
            <p>
              Saldo della prima persona = 70,01 € − 45,01 € = 25,00 €. Saldo della seconda = 20,00
              € − 45,00 € = −25,00 €. La seconda persona deve versare 25,00 € alla prima.
            </p>
          </Esempio>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Riporto e versamento
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            Il conguaglio parte da una data di avvio, il primo giorno di un mese. I mesi
            precedenti restano visibili nei movimenti, nel conto economico, nel fondo cassa e
            nella riserva, ma non hanno conguaglio, riporto, credito né debito. Nel Riepilogo
            compare la riga «Mese precedente all&apos;avvio del conguaglio».
          </p>
          <Esempio>
            <p>
              Se l&apos;avvio è il 1° settembre, luglio e agosto non producono riporto. Il
              conguaglio di settembre parte dal solo saldo di settembre.
            </p>
          </Esempio>
          <p>
            Il residuo di un mese è la somma dei saldi dall&apos;avvio fino a quel mese, meno i
            versamenti imputati fino a quel mese. Il riporto del mese è il residuo del mese
            precedente, calcolato a oggi. Il conguaglio da versare è il saldo del mese più il
            riporto, meno i versamenti già imputati a quel mese. Nel Riepilogo il verso si legge
            con una frase, per esempio «Marina versa a Gabriele 140,61 €».
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Conguaglio da versare = saldo del mese + riporto − versamenti del mese
          </p>
          <Esempio>
            <p>
              Ottobre ha saldo −3,09 €: Gabriele deve versare a Marina 3,09 €. Novembre ha saldo
              +143,70 € e riporto −3,09 €. Conguaglio da versare = 143,70 € + (−3,09 €) = 140,61 €.
              Marina versa a Gabriele 140,61 €.
            </p>
          </Esempio>
          <p>
            Un versamento può essere parziale. Il Riepilogo mostra quanto è stato versato, quanto
            era dovuto e quanto resta. Il mese è in pari quando il residuo è zero. Il mese di
            imputazione proposto è il più vecchio con residuo diverso da zero il cui debitore è
            chi versa. Si può cambiare a mano. L&apos;importo non può superare il residuo di quel
            mese, e deve versare chi in quel mese è debitore.
          </p>
          <Esempio>
            <p>
              A novembre restano 140,61 € da Marina a Gabriele. Marina versa 100,00 €: restano
              40,61 €. Poi versa 40,61 € e il mese è in pari. Un versamento di 40,62 € viene
              rifiutato, e anche un versamento di Gabriele verso Marina, perché il verso è
              sbagliato. Se elimini un versamento, il residuo torna quello di prima.
            </p>
          </Esempio>
          <p>
            Il versamento è un passaggio di denaro tra le due persone. Non modifica il fondo
            cassa, la riserva, i ricavi, i costi né l&apos;utile di nessun mese.
          </p>
          <Esempio>
            <p>
              Anche dopo un versamento di 100,00 €, il fondo cassa di novembre resta quello
              calcolato da riserva, entrate, contributi e spese.
            </p>
          </Esempio>
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Fondo cassa e riserva
        </h2>
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            La riserva iniziale è il denaro del fondo all&apos;inizio del mese. Si fissa una sola
            volta, quando il mese si apre. Nel primo mese si imposta a mano. Nei mesi successivi è
            il fondo cassa di chiusura del mese precedente, anche se il residuo di quel mese non è
            ancora a zero.
          </p>
          <Esempio>
            <p>
              Nel primo mese imposti a mano una riserva iniziale di 200,00 €. Se a fine mese il
              fondo cassa è 124,99 €, il mese dopo si apre con riserva iniziale 124,99 €.
            </p>
          </Esempio>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Fondo cassa = riserva iniziale + somma delle entrate personali + contributi verso il fondo − somma delle spese personali
          </p>
          <Esempio>
            <p>
              Fondo cassa = 200,00 € + 10,00 € + 15,00 € − 100,01 € = 124,99 €.
            </p>
          </Esempio>
          <p>
            La riserva di un mese già aperto resta quella salvata, anche se poi cambiano i
            movimenti del mese prima. Se il valore salvato non coincide più con il fondo cassa del
            mese precedente, il Riepilogo lo segnala. Ricalcola riserva aggiorna quel valore solo
            dopo una conferma. Modifica permette di correggere la riserva a mano.
          </p>
          <Esempio>
            <p>
              Febbraio è già aperto con riserva salvata di 100,00 €. Poi il fondo cassa di gennaio
              diventa 124,99 €. Il Riepilogo segnala la differenza. Ricalcola riserva porta la
              riserva di febbraio a 124,99 €. Con Modifica puoi invece impostare, per esempio,
              110,00 €.
            </p>
          </Esempio>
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
          <Esempio>
            <p>Ricavi = 10,00 € + 15,00 € = 25,00 €.</p>
          </Esempio>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Costi = spese
          </p>
          <Esempio>
            <p>Costi = 100,01 €.</p>
          </Esempio>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Utile netto = ricavi − costi
          </p>
          <Esempio>
            <p>
              Utile netto = 25,00 € − 100,01 € = −75,01 €. Il mese ha prodotto una perdita di 75,01
              €.
            </p>
          </Esempio>
          <p>
            Lo stato patrimoniale mette a confronto ciò che il fondo ha e ciò che deve, più la
            riserva e l&apos;utile.
          </p>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Attività = fondo cassa + credito verso l&apos;altro membro
          </p>
          <Esempio>
            <p>
              Il credito verso l&apos;altro membro è 37,50 €, lo stesso importo del conguaglio.
              Attività = 124,99 € + 37,50 € = 162,49 €.
            </p>
          </Esempio>
          <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            Passività e netto = debito verso l&apos;altro membro + riserva iniziale + utile netto
          </p>
          <Esempio>
            <p>
              Il debito verso l&apos;altro membro è 37,50 €. Passività e netto = 37,50 € + 200,00 €
              + (−75,01 €) = 162,49 €.
            </p>
          </Esempio>
          <p>
            Credito e debito dello stato patrimoniale sono il residuo a fine mese: contano solo i
            versamenti con data entro l&apos;ultimo giorno del mese e con mese di imputazione fino
            a quel mese. Così un bilancio passato mostra la situazione di quel momento e non
            cambia se il versamento avviene dopo. Il Riepilogo invece mostra il residuo di oggi.
            Il credito è verso chi deve versare, il debito è verso chi deve ricevere, con lo
            stesso importo. Se il residuo a fine mese è zero, le due righe non compaiono.
          </p>
          <Esempio>
            <p>
              A novembre il residuo è 140,61 €. Se i versamenti sono datati gennaio, lo stato
              patrimoniale di novembre mostra ancora credito e debito di 140,61 €. Se invece
              100,00 € risultano versati il 20 novembre, credito e debito di novembre scendono a
              40,61 €. Il fondo cassa resta lo stesso.
            </p>
          </Esempio>
          <p>
            Il fondo cassa è, per definizione, la riserva
            iniziale più l&apos;utile, quindi attività e passività più netto coincidono sempre.
            Il controllo utile è un altro: la riserva salvata di ogni mese va confrontata con il
            fondo cassa di chiusura del mese precedente. Se i due valori differiscono, il
            Riepilogo lo segnala.
          </p>
          <Esempio>
            <p>
              Credito e debito sono entrambi 37,50 €. Se la riserva salvata di febbraio è 100,00 €
              e il fondo cassa di gennaio è 124,99 €, il Riepilogo segnala la differenza.
            </p>
          </Esempio>
        </div>
      </section>
    </div>
  );
}
