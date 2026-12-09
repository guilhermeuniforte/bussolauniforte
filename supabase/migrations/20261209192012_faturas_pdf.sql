-- =====================================================================================
-- Módulo 25.1 — Faturas lidas do PDF (D152)
-- * A fatura só é marcada pelo e-mail quando o número da apólice de transporte aparece no PDF,
--   no nome do arquivo ou no assunto (acaba a marcação por destinatário, que errou na Kronos).
-- * O valor e o vencimento lidos do boleto viram AVERBAÇÃO na apólice (parcela e comissão saem
--   como numa averbação lançada à mão); averbação do mês que já existe não é alterada.
-- * Guarda o link do e-mail no Outlook e o PDF nos documentos da apólice.
-- =====================================================================================

alter table public.faturas
  add column email_link text check (length(email_link) <= 2000),
  add column documento_id uuid references public.documentos (id) on delete set null,
  add column averbacao_id uuid references public.averbacoes (id) on delete set null,
  add column valor numeric(14, 2) check (valor >= 0),
  add column vencimento_boleto date,
  add column enviada_por_nome text check (length(enviada_por_nome) <= 200);

-- Leitura da caixa de entrada só para faturas (a Central de Relacionamento manda com a equipe em cópia).
alter table public.integracoes_outlook add column faturas_entrada_delta_link text;

-- A regra antiga (por destinatário) sai.
drop function if exists public.fatura_registrar_email(uuid, text[], text[], timestamptz, text);

-- Competência da fatura: a informada no e-mail ("FATURAMENTO 10/2026") ou o mês anterior ao envio.
create or replace function seguranca.competencia_fatura(p_competencia date, p_enviado_em timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select coalesce(date_trunc('month', p_competencia)::date,
                  (date_trunc('month', (p_enviado_em at time zone 'America/Sao_Paulo')) - interval '1 month')::date)
$$;
revoke all on function seguranca.competencia_fatura(date, timestamptz) from public, anon;
grant execute on function seguranca.competencia_fatura(date, timestamptz) to authenticated, service_role;

-- Quais apólices faturáveis aparecem em cada pedaço do e-mail. p_textos: textos já normalizados
-- (maiúsculas, só letras e números): [0] assunto + corpo + nomes dos anexos, [1..] cada PDF.
create or replace function public.fatura_achar_no_email(p_competencia date, p_enviado_em timestamptz, p_textos text[])
returns table (indice int, apolice_id uuid, cliente_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with comp as (select seguranca.competencia_fatura(p_competencia, p_enviado_em) as c),
  numeros as (
    select a.id, a.cliente_id, n.num
      from comp, seguranca.apolices_faturaveis(comp.c) a
      cross join lateral (values (seguranca.normalizar_numero(a.numero_apolice)),
                                 (seguranca.normalizar_numero(a.numero_proposta))) n(num)
     where length(n.num) >= 6
  )
  select distinct t.i - 1, n.id, n.cliente_id
    from unnest(p_textos) with ordinality t(texto, i)
    join numeros n on strpos(t.texto, n.num) > 0
$$;
revoke all on function public.fatura_achar_no_email(date, timestamptz, text[]) from public, anon, authenticated;
grant execute on function public.fatura_achar_no_email(date, timestamptz, text[]) to service_role;

-- Registra a fatura achada. p: apolice_id, competencia, enviado_em, remetente, remetente_nome, assunto,
-- email_link, documento_id, valor, vencimento, premio_liquido, iof. Devolve o que fez: 'marcada', 'completada' ou 'ja_existia'.
create or replace function public.fatura_registrar(p_usuario uuid, p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ap uuid := (p ->> 'apolice_id')::uuid;
  v_quando timestamptz := (p ->> 'enviado_em')::timestamptz;
  v_comp date := seguranca.competencia_fatura(nullif(p ->> 'competencia', '')::date, v_quando);
  v_por uuid := (select x.id from public.perfis x where lower(x.email) = lower(p ->> 'remetente') limit 1);
  v_valor numeric := nullif(p ->> 'valor', '')::numeric;
  v_liq numeric := nullif(p ->> 'premio_liquido', '')::numeric;
  v_iof numeric := nullif(p ->> 'iof', '')::numeric;
  v_venc date := nullif(p ->> 'vencimento', '')::date;
  v_doc uuid := nullif(p ->> 'documento_id', '')::uuid;
  f public.faturas;
  v_averb uuid;
  v_res text;
begin
  if not exists (select 1 from seguranca.apolices_faturaveis(v_comp) a where a.id = v_ap) then
    return 'fora';
  end if;
  perform seguranca.agir_como(p_usuario);

  select * into f from public.faturas where apolice_id = v_ap and competencia = v_comp;
  if f.id is null then
    insert into public.faturas (apolice_id, competencia, situacao, enviada_em, enviada_por, enviada_por_nome, origem,
                                email_assunto, email_link, documento_id, valor, vencimento_boleto)
    values (v_ap, v_comp, 'enviada', v_quando, v_por,
            case when v_por is null then left(coalesce(nullif(p ->> 'remetente_nome', ''), p ->> 'remetente'), 200) end,
            'email', left(p ->> 'assunto', 300), left(p ->> 'email_link', 2000), v_doc, v_valor, v_venc)
    returning * into f;
    v_res := 'marcada';
  elsif f.origem = 'email' and f.situacao = 'enviada' then
    -- Completa o que faltava (outro PDF do mesmo e-mail, ou releitura).
    update public.faturas
       set email_link = coalesce(email_link, left(p ->> 'email_link', 2000)),
           documento_id = coalesce(documento_id, v_doc),
           valor = coalesce(valor, v_valor),
           vencimento_boleto = coalesce(vencimento_boleto, v_venc)
     where id = f.id
     returning * into f;
    v_res := 'completada';
  else
    -- Marcação feita à mão (inclusive "pendente") não é alterada pelo e-mail.
    return 'ja_existia';
  end if;

  -- Valor do boleto vira a averbação do mês (se ainda não houver).
  if v_valor is not null and v_valor > 0 and f.averbacao_id is null then
    if v_liq is null or v_iof is null or abs(v_liq + v_iof - v_valor) > 0.05 then
      v_iof := coalesce(case when v_iof is not null and v_iof < v_valor then v_iof end,
                        round(v_valor - v_valor / 1.0738, 2));
      v_liq := v_valor - v_iof;
    end if;
    insert into public.averbacoes (apolice_id, competencia, premio_liquido, iof, vencimento, observacoes)
    values (v_ap, v_comp, v_liq, v_iof, v_venc,
            left('Lançada pela fatura enviada por e-mail em ' || to_char(v_quando at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
                 || ': ' || coalesce(p ->> 'assunto', ''), 500))
    on conflict (apolice_id, competencia) do nothing
    returning id into v_averb;
    if v_averb is null then
      select id into v_averb from public.averbacoes where apolice_id = v_ap and competencia = v_comp;
    end if;
    update public.faturas set averbacao_id = v_averb where id = f.id;
  end if;
  return v_res;
end;
$$;
revoke all on function public.fatura_registrar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fatura_registrar(uuid, jsonb) to service_role;

-- Lista da tela com o link do e-mail, o valor e o boleto guardado.
drop function if exists public.faturas_do_mes(date);
create or replace function public.faturas_do_mes(p_competencia date)
returns table (
  apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text, ramo text,
  corretores text, vencimento date, situacao text, enviada_em timestamptz, enviada_por text, origem text,
  email_assunto text, observacoes text, email_link text, valor numeric, vencimento_boleto date, versao_id uuid
)
language sql
stable
set search_path = ''
as $$
  select a.id, c.id, c.nome, a.numero_apolice, s.nome, r.nome,
         (select string_agg(co.nome, ', ' order by co.nome)
            from public.cliente_corretores cc join public.corretores co on co.id = cc.corretor_id
           where cc.cliente_id = c.id),
         seguranca.vencimento_fatura(date_trunc('month', p_competencia)::date),
         coalesce(f.situacao, 'pendente'), f.enviada_em, coalesce(p.nome, f.enviada_por_nome), f.origem, f.email_assunto,
         f.observacoes, f.email_link, coalesce(f.valor, av.premio_total), coalesce(f.vencimento_boleto, av.vencimento),
         (select v.id from public.documento_versoes v where v.documento_id = f.documento_id order by v.versao desc limit 1)
    from public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.seguradoras s on s.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    left join public.faturas f on f.apolice_id = a.id and f.competencia = date_trunc('month', p_competencia)::date
    left join public.averbacoes av on av.apolice_id = a.id and av.competencia = date_trunc('month', p_competencia)::date
    left join public.perfis p on p.id = f.enviada_por
   where a.id in (select id from seguranca.apolices_faturaveis(date_trunc('month', p_competencia)::date))
   order by c.nome, r.nome, a.numero_apolice
$$;
revoke all on function public.faturas_do_mes(date) from public, anon;
grant execute on function public.faturas_do_mes(date) to authenticated;
