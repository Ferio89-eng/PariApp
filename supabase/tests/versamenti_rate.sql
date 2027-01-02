-- Test dei versamenti a rate. Fondo fittizio, cancellato alla fine.
-- Non modifica il fondo reale, i movimenti né le riserve già salvate.
-- Prima persona: Gabriele. Seconda: Marina.

do $$
declare
  v_fondo uuid := 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeee0002';
  v_gabriele uuid := '8fdc9991-82a9-4b75-88b8-f698bd34dfe5';
  v_marina uuid := '80dc3ecf-20b3-41ae-b469-14653c7ab350';
  v_estraneo uuid := '00000000-0000-4000-8000-000000000099';
  v_stato jsonb;
  v_id uuid;
  v_id2 uuid;
  v_delta_lug numeric(10,2);
  v_delta_ago numeric(10,2);
  v_errore text;
  v_visibili integer;
begin
  delete from public.versamenti where fondo_id = v_fondo;
  delete from public.movimenti where fondo_id = v_fondo;
  delete from public.chiusure where fondo_id = v_fondo;
  delete from public.membri where fondo_id = v_fondo;
  delete from public.fondi where id = v_fondo;

  insert into public.fondi (id, nome, conguaglio_dal)
  values (v_fondo, 'Fondo test versamenti', date '2026-09-01');

  insert into public.membri (fondo_id, user_id, nome) values
    (v_fondo, v_marina, 'Marina'),
    (v_fondo, v_gabriele, 'Gabriele');

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_gabriele, 'role', 'authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.sub', v_gabriele::text, true);

  insert into public.chiusure (fondo_id, mese, riserva_iniziale) values
    (v_fondo, '2026-07-01', 0.00),
    (v_fondo, '2026-08-01', 178.94),
    (v_fondo, '2026-09-01', -52.89),
    (v_fondo, '2026-10-01', -181.90),
    (v_fondo, '2026-11-01', -62.43);

  insert into public.movimenti (fondo_id, data, mese, descrizione, tipo, importo, persona) values
    (v_fondo, '2026-07-10', '2026-07-01', 'Spesa luglio Marina', 'spesa', 178.94, v_marina),
    (v_fondo, '2026-08-10', '2026-08-01', 'Spesa agosto Gabriele', 'spesa', 231.82, v_gabriele),
    (v_fondo, '2026-09-10', '2026-09-01', 'Spesa settembre Gabriele', 'spesa', 85.06, v_gabriele),
    (v_fondo, '2026-10-03', '2026-10-01', 'Spesa Gabriele', 'spesa', 115.58, v_gabriele),
    (v_fondo, '2026-10-04', '2026-10-01', 'Spesa Marina', 'spesa', 34.30, v_marina),
    (v_fondo, '2026-10-05', '2026-10-01', 'Entrata Gabriele', 'entrata', 87.45, v_gabriele),
    (v_fondo, '2026-11-03', '2026-11-01', 'Spesa Gabriele', 'spesa', 334.84, v_gabriele),
    (v_fondo, '2026-11-04', '2026-11-01', 'Spesa Marina', 'spesa', 9.99, v_marina),
    (v_fondo, '2026-11-05', '2026-11-01', 'Entrata Gabriele', 'entrata', 87.45, v_gabriele),
    (v_fondo, '2026-11-06', '2026-11-01', 'Entrata Marina', 'entrata', 50.00, v_marina);

  insert into public.versamenti (fondo_id, data, mese, importo, da, a)
  values (v_fondo, '2026-09-18', '2026-09-01', 42.53, v_marina, v_gabriele);

  -- a) saldi e residui dopo la migrazione equivalente
  if public.saldo_mese(v_fondo, '2026-09-01') <> 42.53
     or public.residuo_oggi(v_fondo, '2026-09-01') <> 0 then
    raise exception 'Test a fallito: settembre saldo % residuo %',
      public.saldo_mese(v_fondo, '2026-09-01'), public.residuo_oggi(v_fondo, '2026-09-01');
  end if;

  if public.saldo_mese(v_fondo, '2026-10-01') <> -3.09
     or public.riporto_residuo_mese(v_fondo, '2026-10-01') <> 0
     or public.residuo_oggi(v_fondo, '2026-10-01') <> -3.09 then
    raise exception 'Test a fallito: ottobre';
  end if;

  v_stato := public.get_situazione_mese(v_fondo, '2026-10-01');
  if v_stato->>'debitore_nome' <> 'Gabriele' or v_stato->>'creditore_nome' <> 'Marina' then
    raise exception 'Test a fallito: ottobre deve essere Gabriele verso Marina';
  end if;

  if public.saldo_mese(v_fondo, '2026-11-01') <> 143.70
     or public.riporto_residuo_mese(v_fondo, '2026-11-01') <> -3.09
     or public.residuo_oggi(v_fondo, '2026-11-01') <> 140.61 then
    raise exception 'Test a fallito: novembre saldo % riporto % residuo %',
      public.saldo_mese(v_fondo, '2026-11-01'),
      public.riporto_residuo_mese(v_fondo, '2026-11-01'),
      public.residuo_oggi(v_fondo, '2026-11-01');
  end if;

  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if v_stato->>'debitore_nome' <> 'Marina'
     or v_stato->>'creditore_nome' <> 'Gabriele'
     or (v_stato->>'residuo_importo')::numeric <> 140.61 then
    raise exception 'Test a fallito: novembre deve essere Marina verso Gabriele 140,61';
  end if;

  -- b) luglio e agosto fuori dal conguaglio; riserve invariate; scarto 26,44 senza la data di avvio
  v_stato := public.get_situazione_mese(v_fondo, '2026-07-01');
  if coalesce((v_stato->>'mese_prima_avvio')::boolean, false) is not true
     or (v_stato->>'residuo_importo')::numeric <> 0
     or (v_stato->'stato_patrimoniale'->>'crediti')::numeric <> 0
     or (v_stato->'stato_patrimoniale'->>'debiti')::numeric <> 0 then
    raise exception 'Test b fallito: luglio ha ancora conguaglio o credito';
  end if;

  v_stato := public.get_situazione_mese(v_fondo, '2026-08-01');
  if coalesce((v_stato->>'mese_prima_avvio')::boolean, false) is not true
     or (v_stato->'stato_patrimoniale'->>'crediti')::numeric <> 0 then
    raise exception 'Test b fallito: agosto ha ancora conguaglio o credito';
  end if;

  if (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-08-01') <> 178.94
     or (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-09-01') <> -52.89
     or (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-10-01') <> -181.90
     or (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01') <> -62.43 then
    raise exception 'Test b fallito: riserve modificate';
  end if;

  select delta into v_delta_lug
  from public.v_dettaglio_persona_mese
  where fondo_id = v_fondo and mese = '2026-07-01' and rn = 1;
  select delta into v_delta_ago
  from public.v_dettaglio_persona_mese
  where fondo_id = v_fondo and mese = '2026-08-01' and rn = 1;

  if round(v_delta_lug + v_delta_ago, 2) <> 26.44 then
    raise exception 'Test b fallito: luglio+agosto = %, atteso 26,44', v_delta_lug + v_delta_ago;
  end if;

  if public.riporto_residuo_mese(v_fondo, '2026-11-01') <> -3.09 then
    raise exception 'Test b fallito: il riporto di novembre ignora la data di avvio';
  end if;

  if round(public.riporto_residuo_mese(v_fondo, '2026-11-01') + 26.44, 2) <> 23.35 then
    raise exception 'Test b fallito: senza avvio il riporto di novembre non differisce di 26,44';
  end if;

  -- c) novembre in due rate, rifiuti e ripristino
  perform public.registra_versamento(v_fondo, '2027-01-03', '2026-11-01', 100.00, v_marina, v_gabriele);
  if public.residuo_oggi(v_fondo, '2026-11-01') <> 40.61 then
    raise exception 'Test c fallito: dopo 100,00 restano %', public.residuo_oggi(v_fondo, '2026-11-01');
  end if;

  begin
    perform public.registra_versamento(v_fondo, '2027-01-03', '2026-11-01', 40.62, v_marina, v_gabriele);
    raise exception 'Test c fallito: 40,62 doveva essere rifiutato';
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics v_errore = message_text;
      if v_errore like 'Test c fallito%' then
        raise;
      end if;
  end;

  begin
    perform public.registra_versamento(v_fondo, '2027-01-03', '2026-11-01', 10.00, v_gabriele, v_marina);
    raise exception 'Test c fallito: il verso sbagliato doveva essere rifiutato';
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics v_errore = message_text;
      if v_errore like 'Test c fallito%' then
        raise;
      end if;
  end;

  perform public.registra_versamento(v_fondo, '2027-01-03', '2026-11-01', 40.61, v_marina, v_gabriele);
  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if public.residuo_oggi(v_fondo, '2026-11-01') <> 0
     or coalesce((v_stato->>'in_pari')::boolean, false) is not true then
    raise exception 'Test c fallito: novembre non è in pari';
  end if;

  select id into v_id
  from public.versamenti
  where fondo_id = v_fondo and mese = '2026-11-01' and importo = 40.61;

  perform public.elimina_versamento(v_id);
  if public.residuo_oggi(v_fondo, '2026-11-01') <> 40.61 then
    raise exception 'Test c fallito: eliminare il versamento non ripristina il residuo';
  end if;

  -- d) bilancio di novembre con versamenti datati gennaio
  perform public.registra_versamento(v_fondo, '2027-01-04', '2026-11-01', 40.61, v_marina, v_gabriele);
  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if (v_stato->'stato_patrimoniale'->>'crediti')::numeric <> 140.61
     or (v_stato->'stato_patrimoniale'->>'debiti')::numeric <> 140.61
     or (v_stato->>'fondo_cassa')::numeric <> -269.81
     or (v_stato->'stato_patrimoniale'->>'totale_attivita')::numeric <> -129.20
     or (v_stato->'stato_patrimoniale'->>'totale_passivita_e_netto')::numeric <> -129.20 then
    raise exception 'Test d fallito: bilancio %', v_stato->'stato_patrimoniale';
  end if;

  if round(140.61 - 62.43 - 207.38, 2) <> -129.20 then
    raise exception 'Test d fallito: quadratura attesa';
  end if;

  -- e) versamento datato novembre: bilancio a fine mese, cassa invariata
  delete from public.versamenti where fondo_id = v_fondo and mese = '2026-11-01';
  perform public.registra_versamento(v_fondo, '2026-11-20', '2026-11-01', 100.00, v_marina, v_gabriele);
  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if (v_stato->'stato_patrimoniale'->>'crediti')::numeric <> 40.61
     or (v_stato->'stato_patrimoniale'->>'debiti')::numeric <> 40.61
     or (v_stato->>'fondo_cassa')::numeric <> -269.81
     or (v_stato->'stato_patrimoniale'->>'totale_attivita')::numeric <> -229.20
     or (v_stato->'stato_patrimoniale'->>'totale_passivita_e_netto')::numeric <> -229.20 then
    raise exception 'Test e fallito: bilancio % cassa %',
      v_stato->'stato_patrimoniale', v_stato->>'fondo_cassa';
  end if;

  -- f) dicembre: riserva = fondo cassa di novembre, riporto = residuo di novembre oggi
  -- Riporta novembre a residuo zero con versamenti di gennaio, poi apre dicembre.
  delete from public.versamenti where fondo_id = v_fondo and mese = '2026-11-01';
  perform public.registra_versamento(v_fondo, '2027-01-03', '2026-11-01', 100.00, v_marina, v_gabriele);
  perform public.registra_versamento(v_fondo, '2027-01-04', '2026-11-01', 40.61, v_marina, v_gabriele);

  v_stato := public.apri_mese(v_fondo, '2026-12-01');
  if (v_stato->>'riserva_iniziale')::numeric <> -269.81 then
    raise exception 'Test f fallito: riserva dicembre %', v_stato->>'riserva_iniziale';
  end if;
  if public.residuo_oggi(v_fondo, '2026-11-01') <> 0
     or (v_stato->>'riporto_m1')::numeric <> 0 then
    raise exception 'Test f fallito: riporto dicembre %', v_stato->>'riporto_m1';
  end if;

  -- g) Gabriele salda ottobre: riporto di novembre a zero
  delete from public.versamenti where fondo_id = v_fondo and mese = '2026-11-01';
  perform public.registra_versamento(v_fondo, '2026-10-31', '2026-10-01', 3.09, v_gabriele, v_marina);
  if public.residuo_oggi(v_fondo, '2026-10-01') <> 0 then
    raise exception 'Test g fallito: residuo ottobre %', public.residuo_oggi(v_fondo, '2026-10-01');
  end if;
  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if (v_stato->>'riporto_m1')::numeric <> 0
     or (v_stato->>'residuo_importo')::numeric <> 143.70
     or v_stato->>'debitore_nome' <> 'Marina' then
    raise exception 'Test g fallito: novembre riporto % residuo %',
      v_stato->>'riporto_m1', v_stato->>'residuo_importo';
  end if;

  -- h) un non membro non vede e non inserisce versamenti
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_estraneo, 'role', 'authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.sub', v_estraneo::text, true);

  begin
    execute 'set local role authenticated';
    select count(*) into v_visibili from public.versamenti where fondo_id = v_fondo;
    if v_visibili <> 0 then
      raise exception 'Test h fallito: il non membro vede % versamenti', v_visibili;
    end if;
    begin
      insert into public.versamenti (fondo_id, data, mese, importo, da, a)
      values (v_fondo, '2026-11-21', '2026-11-01', 1.00, v_marina, v_gabriele);
      raise exception 'Test h fallito: il non membro ha inserito un versamento';
    exception
      when insufficient_privilege then
        null;
      when others then
        get stacked diagnostics v_errore = message_text;
        if v_errore like 'Test h fallito%' then
          raise;
        end if;
    end;
    execute 'reset role';
  exception
    when others then
      execute 'reset role';
      raise;
  end;

  delete from public.versamenti where fondo_id = v_fondo;
  delete from public.movimenti where fondo_id = v_fondo;
  delete from public.chiusure where fondo_id = v_fondo;
  delete from public.membri where fondo_id = v_fondo;
  delete from public.fondi where id = v_fondo;
exception
  when others then
    begin
      execute 'reset role';
    exception
      when others then
        null;
    end;
    delete from public.versamenti where fondo_id = v_fondo;
    delete from public.movimenti where fondo_id = v_fondo;
    delete from public.chiusure where fondo_id = v_fondo;
    delete from public.membri where fondo_id = v_fondo;
    delete from public.fondi where id = v_fondo;
    raise;
end $$;

select 'ok' as esito;
