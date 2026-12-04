-- Avisos do comercial (follow-up e validade de cotação) às 06:10 de Brasília, no sino e no celular.
create or replace function public.rotina_comercial(p_hoje date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v_push timestamptz := ((v_hoje + time '06:10') at time zone 'America/Sao_Paulo');
  v_exec bigint;
  v_avisos int := 0;
  r record;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina, detalhes) values ('comercial', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;

  for r in
    select o.id, o.corretor_id, c.nome as cliente, o.proximo_contato
      from public.oportunidades o join public.clientes c on c.id = o.cliente_id
     where o.etapa not in ('ganha', 'perdida') and o.proximo_contato between v_hoje - 3 and v_hoje
  loop
    if seguranca.notificar(r.corretor_id, 'cotacao',
         case when r.proximo_contato = v_hoje then 'Follow-up de oportunidade hoje' else 'Follow-up de oportunidade atrasado' end,
         format('%s — contato combinado para %s.', r.cliente, to_char(r.proximo_contato, 'DD/MM/YYYY')),
         '/comercial/' || r.id, format('followup:%s:%s', r.id, r.proximo_contato), 'cotacao:followup', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  for r in
    select k.id, k.validade, c.nome as cliente, coalesce(o.corretor_id, rr.corretor_id) as corretor_id,
           coalesce('/comercial/' || o.id, '/renovacoes/' || k.renovacao_id) as link
      from public.cotacoes k
      left join public.oportunidades o on o.id = k.oportunidade_id
      left join public.renovacoes rn on rn.id = k.renovacao_id
      left join public.renovacao_responsaveis rr on rr.renovacao_id = rn.id
      left join public.apolices a on a.id = rn.apolice_id
      join public.clientes c on c.id = coalesce(o.cliente_id, a.cliente_id)
     where k.status in ('recebida', 'escolhida') and k.validade between v_hoje and v_hoje + 3
       and coalesce(o.etapa, '') not in ('ganha', 'perdida')
       and coalesce(rn.etapa, '') not in ('renovada', 'perdida', 'nao_renovar')
  loop
    if r.corretor_id is not null and seguranca.notificar(r.corretor_id, 'cotacao',
         case when r.validade = v_hoje then 'Cotação vence hoje' else format('Cotação vence em %s dia(s)', r.validade - v_hoje) end,
         format('%s — validade da cotação em %s.', r.cliente, to_char(r.validade, 'DD/MM/YYYY')),
         r.link, format('cotacao:%s:validade', r.id), 'cotacao:validade', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = detalhes || jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_comercial(date) from public, anon;
grant execute on function public.rotina_comercial(date) to authenticated;

select cron.schedule('bussola-comercial-diaria', '10 9 * * *', $$select public.rotina_comercial()$$);
