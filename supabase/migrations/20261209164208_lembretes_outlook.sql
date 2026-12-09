-- Lembretes das reuniões no app (correção de 09/12/2026, D146).
-- 1) O lembrete marcado no Outlook ("15 minutos antes") passa a vir para a Bússola.
-- 2) A verificação dos lembretes roda todo minuto (só chama o envio quando há lembrete vencendo).

create or replace function public.outlook_aplicar_evento(p_usuario uuid, p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.compromissos;
  v_mod timestamptz := (p ->> 'modificado_em')::timestamptz;
begin
  select * into c from public.compromissos where dono_id = p_usuario and id_externo = p ->> 'id_externo';
  if coalesce((p ->> 'removido')::boolean, false) then
    if c.id is not null and not c.cancelado then
      update public.compromissos set cancelado = true, outlook_sincronizado_em = now() where id = c.id;
      return 'cancelado';
    end if;
    return 'ignorado';
  end if;
  if c.id is not null then
    if c.outlook_sincronizado_em is not null and c.atualizado_em > c.outlook_sincronizado_em then
      return 'local_pendente';
    end if;
    if v_mod is not null and c.outlook_modificado_em is not null and v_mod <= c.outlook_modificado_em then
      return 'sem_mudanca';
    end if;
    update public.compromissos
       set titulo = p ->> 'titulo', descricao = p ->> 'descricao', local = p ->> 'local', link = p ->> 'link',
           inicio = (p ->> 'inicio')::timestamptz, fim = (p ->> 'fim')::timestamptz,
           dia_inteiro = (p ->> 'dia_inteiro')::boolean,
           privado = (p ->> 'privado')::boolean or tipo = 'pessoal',
           cliente_id = case when (p ->> 'privado')::boolean then null else cliente_id end,
           oportunidade_id = case when (p ->> 'privado')::boolean then null else oportunidade_id end,
           cancelado = (p ->> 'cancelado')::boolean,
           lembrete_minutos = case when p ? 'lembrete_minutos' then (p ->> 'lembrete_minutos')::int else lembrete_minutos end,
           outlook_modificado_em = v_mod, outlook_sincronizado_em = now()
     where id = c.id;
    return 'atualizado';
  end if;
  if coalesce((p ->> 'cancelado')::boolean, false) then
    return 'ignorado';
  end if;
  insert into public.compromissos (dono_id, criado_por, titulo, descricao, tipo, privado, inicio, fim, dia_inteiro,
                                   local, link, id_externo, origem, outlook_modificado_em, outlook_sincronizado_em,
                                   lembrete_minutos)
  values (p_usuario, p_usuario, p ->> 'titulo', p ->> 'descricao', coalesce(p ->> 'tipo', 'evento'),
          (p ->> 'privado')::boolean, (p ->> 'inicio')::timestamptz, (p ->> 'fim')::timestamptz,
          (p ->> 'dia_inteiro')::boolean, p ->> 'local', p ->> 'link', p ->> 'id_externo', 'outlook', v_mod, now(),
          (p ->> 'lembrete_minutos')::int);
  return 'criado';
end;
$$;

select cron.unschedule('bussola-lembretes-agenda');
select cron.schedule('bussola-lembretes-agenda', '* * * * *', $$select public.rotina_lembretes_agenda()$$);
