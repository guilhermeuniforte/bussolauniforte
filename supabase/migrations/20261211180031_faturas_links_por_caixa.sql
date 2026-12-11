-- =====================================================================================
-- Módulo 25.3.2 — Link do e-mail por caixa (D159)
-- O link do Outlook só abre na caixa de quem recebeu. O mesmo e-mail chega na caixa de várias
-- pessoas: guarda um link por caixa e a tela abre a cópia de quem está olhando.
-- =====================================================================================

alter table public.faturas_fila add column links jsonb not null default '{}'::jsonb;
alter table public.faturas add column email_links jsonb not null default '{}'::jsonb;
comment on column public.faturas.email_links is 'Link do e-mail no Outlook de cada caixa: {"<usuario_id>": "<link>"}.';

-- Enfileirar: o mesmo e-mail vindo de outra caixa acrescenta o link dela (não duplica o item).
create or replace function public.fatura_fila_enfileirar(p_usuario uuid, p jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo boolean;
  v_link text := left(p ->> 'email_link', 2000);
  v_links jsonb := case when v_link is null then '{}'::jsonb else jsonb_build_object(p_usuario::text, v_link) end;
begin
  insert into public.faturas_fila (chave, usuario_id, mensagem_id, pasta, assunto, remetente, remetente_nome,
                                   enviado_em, email_link, links)
  values (left(p ->> 'chave', 500), p_usuario, p ->> 'mensagem_id', p ->> 'pasta', left(coalesce(p ->> 'assunto', ''), 300),
          lower(left(coalesce(p ->> 'remetente', ''), 300)), left(p ->> 'remetente_nome', 200),
          (p ->> 'enviado_em')::timestamptz, v_link, v_links)
  on conflict (chave) do update
     set links = public.faturas_fila.links || excluded.links
  returning (xmax = 0) into v_novo;
  -- Fatura já marcada por este e-mail: passa a ter o link desta caixa também.
  if not v_novo and v_link is not null then
    update public.faturas f
       set email_links = f.email_links || v_links
     where f.origem = 'email' and f.email_assunto = left(coalesce(p ->> 'assunto', ''), 300)
       and date_trunc('second', f.enviada_em) = date_trunc('second', (p ->> 'enviado_em')::timestamptz)
       and not f.email_links ? p_usuario::text;
  end if;
  return v_novo;
end;
$$;
revoke all on function public.fatura_fila_enfileirar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fatura_fila_enfileirar(uuid, jsonb) to service_role;

-- fatura_registrar: guarda os links de todas as caixas (p.email_links).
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
  -- Sem a lista de caixas, o link é o da caixa de quem leu (p_usuario).
  v_links jsonb := case when jsonb_typeof(p -> 'email_links') = 'object' and p -> 'email_links' <> '{}'::jsonb
                        then p -> 'email_links'
                        when nullif(p ->> 'email_link', '') is not null
                        then jsonb_build_object(p_usuario::text, left(p ->> 'email_link', 2000))
                        else '{}'::jsonb end;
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
                                email_assunto, email_link, email_links, documento_id, valor, vencimento_boleto)
    values (v_ap, v_comp, 'enviada', v_quando, v_por,
            case when v_por is null then left(coalesce(nullif(p ->> 'remetente_nome', ''), p ->> 'remetente'), 200) end,
            'email', left(p ->> 'assunto', 300), left(p ->> 'email_link', 2000), v_links, v_doc, v_valor, v_venc)
    returning * into f;
    v_res := 'marcada';
  elsif f.origem = 'email' and f.situacao = 'enviada' then
    update public.faturas
       set email_link = coalesce(email_link, left(p ->> 'email_link', 2000)),
           email_links = email_links || v_links,
           documento_id = coalesce(documento_id, v_doc),
           valor = coalesce(valor, v_valor),
           vencimento_boleto = coalesce(vencimento_boleto, v_venc)
     where id = f.id
     returning * into f;
    v_res := 'completada';
  else
    return 'ja_existia';
  end if;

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

-- Nomes das caixas que têm o e-mail (para dizer onde está quando não está na sua).
create or replace function seguranca.nomes_das_caixas(p_links jsonb)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select string_agg(p.nome, ', ' order by p.nome)
    from jsonb_object_keys(coalesce(p_links, '{}'::jsonb)) k
    join public.perfis p on p.id::text = k
$$;
revoke all on function seguranca.nomes_das_caixas(jsonb) from public, anon;
grant execute on function seguranca.nomes_das_caixas(jsonb) to authenticated;

-- Lista da tela: email_link agora é o da caixa de quem está olhando; email_caixas diz onde está.
drop function if exists public.faturas_do_mes(date);
create or replace function public.faturas_do_mes(p_competencia date)
returns table (
  apolice_id uuid, cliente_id uuid, cliente_nome text, numero_apolice text, seguradora text, ramo text,
  corretores text, vencimento date, situacao text, enviada_em timestamptz, enviada_por text, origem text,
  email_assunto text, observacoes text, email_link text, email_caixas text, valor numeric, vencimento_boleto date,
  versao_id uuid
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
         f.observacoes,
         -- Sem saber de que caixa é o link antigo, não mostra (abriria "mensagem movida ou excluída").
         f.email_links ->> (select auth.uid())::text,
         seguranca.nomes_das_caixas(f.email_links),
         coalesce(f.valor, av.premio_total), coalesce(f.vencimento_boleto, av.vencimento),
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

drop function if exists public.faturas_nao_identificadas(date);
create or replace function public.faturas_nao_identificadas(p_mes date)
returns table (id uuid, assunto text, remetente text, remetente_nome text, enviado_em timestamptz,
               email_link text, email_caixas text, situacao text, ultimo_erro text)
language sql
stable
set search_path = ''
as $$
  select f.id, f.assunto, f.remetente, f.remetente_nome, f.enviado_em,
         f.links ->> (select auth.uid())::text, seguranca.nomes_das_caixas(f.links), f.situacao, f.ultimo_erro
    from public.faturas_fila f
   where (select seguranca.usuario_ativo())
     and f.enviado_em >= date_trunc('month', p_mes::timestamp) at time zone 'America/Sao_Paulo'
     and f.enviado_em < (date_trunc('month', p_mes::timestamp) + interval '1 month') at time zone 'America/Sao_Paulo'
     and (f.situacao = 'sem_apolice' or (f.situacao = 'erro' and f.tentativas >= 5))
   order by f.enviado_em desc
$$;
revoke all on function public.faturas_nao_identificadas(date) from public, anon;
grant execute on function public.faturas_nao_identificadas(date) to authenticated;

-- O que já está na fila e nas faturas: o link conhecido é o da caixa que leu.
update public.faturas_fila set links = jsonb_build_object(usuario_id::text, email_link)
 where email_link is not null and links = '{}'::jsonb;
update public.faturas f set email_links = q.links
  from public.faturas_fila q
 where f.origem = 'email' and f.email_links = '{}'::jsonb and q.links <> '{}'::jsonb
   and f.email_assunto = q.assunto and date_trunc('second', f.enviada_em) = date_trunc('second', q.enviado_em);
