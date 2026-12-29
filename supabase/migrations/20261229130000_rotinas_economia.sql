-- Módulo 49 (D189): menos chamadas das rotinas ao site (a Vercel pausou por excesso de processamento).
-- 1) Faturas: o pg_cron continua a cada 5 minutos, mas só chama o site quando há trabalho:
--    e-mail na fila para ler ou caixa com a varredura do dia pendente. Antes eram 288 chamadas/dia.
-- 2) Outlook: a cada 15 minutos em horário comercial (seg. a sáb., 7h às 20h de Brasília);
--    fora disso, uma vez por hora.

create or replace function seguranca.faturas_tem_trabalho()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
           select 1 from public.faturas_fila
            where situacao in ('pendente', 'erro', 'processando')
              and tentativas < 5
              and proxima_tentativa_em <= now())
      or exists (
           select 1 from public.integracoes_outlook
            where ativo and emails_ativo
              and (faturas_varredura_cursor is not null
                   or faturas_varredura_em is null
                   or faturas_varredura_em < ((now() at time zone 'America/Sao_Paulo')::date + time '00:00') at time zone 'America/Sao_Paulo'))
$$;

revoke all on function seguranca.faturas_tem_trabalho() from public, anon, authenticated;

create or replace function public.rotina_faturas_fila()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  perform seguranca.limpar_faturas_fila();
  -- Rodada manual (administrador) sempre chama; a automática só quando há o que fazer.
  if auth.uid() is null and not seguranca.faturas_tem_trabalho() then
    return false;
  end if;
  return seguranca.chamar_app('/api/rotinas/faturas');
end;
$function$;

-- Horário comercial de Brasília: seg. a sáb., das 7h às 19h59.
create or replace function seguranca.horario_comercial(p_quando timestamptz default now())
returns boolean
language sql
immutable
set search_path to ''
as $$
  select extract(isodow from p_quando at time zone 'America/Sao_Paulo') between 1 and 6
     and extract(hour from p_quando at time zone 'America/Sao_Paulo') between 7 and 19
$$;

create or replace function public.rotina_outlook()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_url text := seguranca.segredo('url_app');
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  if v_url is null or not exists (select 1 from public.integracoes_outlook where ativo) then
    return false;
  end if;
  -- Fora do horário comercial, só a rodada do começo de cada hora.
  if auth.uid() is null and not seguranca.horario_comercial()
     and extract(minute from now()) >= 15 then
    return false;
  end if;
  perform net.http_post(
    url := v_url || '/api/integracoes/outlook/sincronizar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina-segredo', seguranca.segredo('rotina_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
  return true;
end;
$function$;
