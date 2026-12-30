-- Módulo 51 (D191): dados do SacWeb (sistema da Uniforte) na Bússola.
-- A aba do SacWeb, logada pelo usuário, emite os relatórios, lê o Excel na própria aba e manda só as
-- linhas dos nossos corretores para a página /configuracoes/sac, que grava aqui com a sessão de quem
-- está logado. Depois, sac_sincronizar() liga clientes e apólices, cria/atualiza apólices (o SAC
-- manda nos dados), registra endossos e cancelamentos. Comissão de gestor fica em tabela própria.

-- 1) Quem é quem no SAC ----------------------------------------------------------------------------
create table public.sac_produtores (
  codigo text primary key check (codigo ~ '^[A-Z][0-9]{1,5}$'),
  papel text not null check (papel in ('corretor', 'gestor')),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  nomes text[] not null default '{}',
  criado_em timestamptz not null default now()
);
comment on table public.sac_produtores is
  'Códigos do SacWeb (P = produção/corretor, E = gestor) ligados aos usuários da Bússola, com os nomes como aparecem nos relatórios.';
alter table public.sac_produtores enable row level security;
create policy sac_produtores_ler on public.sac_produtores for select to authenticated using (seguranca.usuario_ativo());
create policy sac_produtores_admin on public.sac_produtores for all to authenticated
  using (seguranca.eh_admin()) with check (seguranca.eh_admin());

insert into public.sac_produtores (codigo, papel, usuario_id, nomes)
select v.codigo, v.papel, p.id, v.nomes
  from (values
    ('P40', 'corretor', 'francisco@uniforteseguros.com.br',
       array['FRANCISCO GOMES', 'FRANCISCO DE ASSIS DE SOUZA GOMES']),
    ('P8', 'corretor', 'marco.tulio@uniforteseguros.com.br',
       array['MARCO TULIO FERREIRA', 'MARCO TULIO GOMES FERREIRA', 'MARCO TULIO GOMES', 'MARCO TULIO']),
    ('P365', 'corretor', 'guilherme@uniforteseguros.com.br', array['GUILHERME GOMES', 'GUILHERME GOMES FERREIRA']),
    ('P174', 'corretor', 'guilherme@uniforteseguros.com.br', array['GUILHERME GOMES', 'GUILHERME GOMES FERREIRA']),
    ('E2', 'gestor', 'francisco@uniforteseguros.com.br', array['FRANCISCO GOMES'])
  ) v(codigo, papel, email, nomes)
  join public.perfis p on lower(p.email) = v.email
on conflict (codigo) do nothing;

-- 2) Execuções (cada atualização) -----------------------------------------------------------------
create table public.sac_execucoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid default auth.uid() references public.perfis (id) on delete set null,
  iniciada_em timestamptz not null default now(),
  concluida_em timestamptz,
  periodo_inicio date,
  periodo_fim date,
  situacao text not null default 'rodando' check (situacao in ('rodando', 'concluida', 'erro')),
  resumo jsonb not null default '{}',
  erro text check (length(erro) <= 2000)
);
alter table public.sac_execucoes enable row level security;
create policy sac_execucoes_ler on public.sac_execucoes for select to authenticated using (seguranca.usuario_ativo());
create policy sac_execucoes_criar on public.sac_execucoes for insert to authenticated
  with check (seguranca.usuario_ativo() and usuario_id = auth.uid());
create policy sac_execucoes_atualizar on public.sac_execucoes for update to authenticated
  using (usuario_id = auth.uid() or seguranca.eh_admin()) with check (usuario_id = auth.uid() or seguranca.eh_admin());

-- 3) Dados vindos do SAC --------------------------------------------------------------------------
-- Cotações (relatório 382)
create table public.sac_cotacoes (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  cliente_id uuid references public.clientes (id) on delete set null,
  documento text,
  nome text,
  cadastro date,
  inicio date,
  item_segurado text,
  produto text,
  seguradora text,
  situacao text,
  motivo_nao_fecha text,
  numero text,
  premio_bruto numeric(14, 2),
  premio_liquido numeric(14, 2),
  corretores text[] not null default '{}',
  usuarios uuid[] not null default '{}',
  atualizado_em timestamptz not null default now()
);
create index sac_cotacoes_cliente on public.sac_cotacoes (cliente_id);
create index sac_cotacoes_documento on public.sac_cotacoes (documento);

-- Propostas (relatório 343)
create table public.sac_propostas (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  cliente_id uuid references public.clientes (id) on delete set null,
  documento text,
  nome text,
  cadastro date,
  numero_proposta text,
  numero_cia text,
  produto text,
  premio_liquido numeric(14, 2),
  corretores text[] not null default '{}',
  usuarios uuid[] not null default '{}',
  atualizado_em timestamptz not null default now()
);
create index sac_propostas_cliente on public.sac_propostas (cliente_id);

-- Apólices ativas com contatos e divisão (relatório 124)
create table public.sac_apolices (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  apolice_id uuid references public.apolices (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  documento text,
  nome text,
  seguradora text,
  numero_apolice text,
  inicio date,
  fim date,
  percentual_comissao numeric(6, 2),
  produto text,
  placa text,
  premio_liquido numeric(14, 2),
  premio_bruto numeric(14, 2),
  corretores jsonb not null default '[]',
  usuarios uuid[] not null default '{}',
  contato jsonb not null default '{}',
  atualizado_em timestamptz not null default now()
);
create index sac_apolices_apolice on public.sac_apolices (apolice_id);

-- Apólices, renovações, endossos e faturas cadastrados (relatório 429)
create table public.sac_documentos (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  apolice_id uuid references public.apolices (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  documento text,
  nome text,
  seguradora text,
  produto text,
  tipo text,
  numero_apolice text,
  numero_endosso text,
  fatura text,
  vigencia_apolice date,
  inicio date,
  fim date,
  premio_liquido numeric(14, 2),
  premio_total numeric(14, 2),
  percentual_comissao numeric(6, 2),
  valor_comissao numeric(14, 2),
  comissao_recebida numeric(14, 2),
  corretores jsonb not null default '[]',
  usuarios uuid[] not null default '{}',
  gestor text,
  comissao_gestor numeric(14, 2),
  atualizado_em timestamptz not null default now()
);
create index sac_documentos_apolice on public.sac_documentos (apolice_id);
create index sac_documentos_numero on public.sac_documentos (numero_apolice);

-- Cancelamentos (relatório 320)
create table public.sac_cancelamentos (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  apolice_id uuid references public.apolices (id) on delete set null,
  nome text,
  seguradora text,
  numero_apolice text,
  produto text,
  ramo text,
  descricao text,
  inicio date,
  data_cancelamento date,
  motivo text,
  corretores text[] not null default '{}',
  usuarios uuid[] not null default '{}',
  premio_quitado numeric(14, 2),
  premio_restituido numeric(14, 2),
  atualizado_em timestamptz not null default now()
);

-- Comissões dos corretores, por parcela (relatório 96)
create table public.sac_comissoes (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  apolice_id uuid references public.apolices (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  codigo_sac text,
  segurado text,
  numero_apolice text,
  endosso_fatura text,
  seguradora text,
  produto text,
  deposito date,
  parcela int,
  comissao_recebida numeric(14, 2),
  percentual_repasse numeric(8, 2),
  repasse_devido numeric(14, 2),
  percentual_admin numeric(8, 2),
  valor_admin numeric(14, 2),
  valor_liquido numeric(14, 2),
  percentual_corretor numeric(8, 2),
  premio_liquido numeric(14, 2),
  incidencia text,
  atualizado_em timestamptz not null default now()
);
create index sac_comissoes_usuario_deposito on public.sac_comissoes (usuario_id, deposito);
create index sac_comissoes_apolice on public.sac_comissoes (apolice_id);
create index sac_comissoes_cliente on public.sac_comissoes (cliente_id);

-- Comissões de gestor (relatório 111): separadas das de corretor
create table public.sac_comissoes_gestor (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  apolice_id uuid references public.apolices (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  codigo_sac text,
  segurado text,
  numero_apolice text,
  endosso_fatura text,
  seguradora text,
  produto text,
  deposito date,
  parcela int,
  comissao_recebida numeric(14, 2),
  percentual_repasse numeric(8, 2),
  repasse_devido numeric(14, 2),
  percentual_admin numeric(8, 2),
  valor_admin numeric(14, 2),
  valor_liquido numeric(14, 2),
  premio_liquido numeric(14, 2),
  corretores text[] not null default '{}',
  atualizado_em timestamptz not null default now()
);
create index sac_comissoes_gestor_usuario_deposito on public.sac_comissoes_gestor (usuario_id, deposito);

-- RLS: todos os usuários ativos leem (decisão de 02/12/2026); a gravação é só pelas funções abaixo.
do $$
declare t text;
begin
  foreach t in array array['sac_cotacoes', 'sac_propostas', 'sac_apolices', 'sac_documentos', 'sac_cancelamentos',
                           'sac_comissoes', 'sac_comissoes_gestor'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (seguranca.usuario_ativo())',
                   t || '_ler', t);
  end loop;
end $$;

-- Marcas de origem para não duplicar
alter table public.endossos add column if not exists sac_chave text unique;
alter table public.apolices add column if not exists sac_atualizado_em timestamptz;

-- 4) Funções --------------------------------------------------------------------------------------
-- "A0000001035431667288" → "1035431667288" (mesma regra de normalizarNumeroSac no TypeScript).
create or replace function seguranca.numero_sac(p text)
returns text
language sql
immutable
set search_path to ''
as $$
  select nullif(ltrim(regexp_replace(regexp_replace(upper(coalesce(p, '')), '[^0-9A-Z]', '', 'g'), '^A(?=[0-9])', ''), '0'), '')
$$;
revoke all on function seguranca.numero_sac(text) from public, anon;
grant execute on function seguranca.numero_sac(text) to authenticated;

create index if not exists apolices_numero_sac on public.apolices (seguranca.numero_sac(numero_apolice));

-- Grava um lote (upsert pela chave). Só usuários ativos; tabela escolhida por lista fechada.
create or replace function public.sac_gravar(p_tipo text, p_linhas jsonb)
returns int
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_tabela text;
  v_cols text;
  v_set text;
  v_n int;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário sem acesso.' using errcode = '42501';
  end if;
  v_tabela := case p_tipo
    when 'cotacoes' then 'sac_cotacoes' when 'propostas' then 'sac_propostas'
    when 'apolices' then 'sac_apolices' when 'documentos' then 'sac_documentos'
    when 'cancelamentos' then 'sac_cancelamentos' when 'comissoes' then 'sac_comissoes'
    when 'comissoes_gestor' then 'sac_comissoes_gestor' end;
  if v_tabela is null then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 5000 then
    raise exception 'Lote inválido (até 5.000 linhas).' using errcode = '22023';
  end if;
  select string_agg(format('%I', column_name), ', ' order by ordinal_position),
         string_agg(format('%I = excluded.%I', column_name, column_name), ', ' order by ordinal_position)
           filter (where column_name <> 'chave')
    into v_cols, v_set
    from information_schema.columns
   where table_schema = 'public' and table_name = v_tabela
     and column_name not in ('id', 'atualizado_em', 'apolice_id', 'cliente_id');
  execute format(
    'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1)
       on conflict (chave) do update set %3$s, atualizado_em = now()',
    v_tabela, v_cols, v_set) using p_linhas;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.sac_gravar(text, jsonb) from public, anon;
grant execute on function public.sac_gravar(text, jsonb) to authenticated;

-- Liga clientes e apólices, cria/atualiza apólices, endossos e cancelamentos.
create or replace function public.sac_sincronizar()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  r record;
  v_seg uuid;
  v_ramo uuid;
  v_cli uuid;
  v_ap uuid;
  v_corr jsonb;
  v_soma numeric;
  v_parceiro uuid;
  v_novas int := 0;
  v_atualizadas int := 0;
  v_clientes int := 0;
  v_endossos int := 0;
  v_cancel int := 0;
  v_pend_seg text[] := '{}';
  v_pend_ramo text[] := '{}';
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário sem acesso.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'importacao', true);
  select id into v_parceiro from public.parceiros order by (nome ilike '%uniforte%') desc, nome limit 1;

  -- Clientes: pelo CPF/CNPJ
  update public.sac_cotacoes s set cliente_id = c.id from public.clientes c where s.cliente_id is null and c.documento = s.documento;
  update public.sac_propostas s set cliente_id = c.id from public.clientes c where s.cliente_id is null and c.documento = s.documento;

  -- Apólices (e endossos/faturas) pela numeração normalizada
  for r in select distinct seguranca.numero_sac(numero_apolice) as num from public.sac_documentos where apolice_id is null
           union select distinct seguranca.numero_sac(numero_apolice) from public.sac_apolices where apolice_id is null loop
    continue when r.num is null;
    select a.id into v_ap from public.apolices a where seguranca.numero_sac(a.numero_apolice) = r.num
     order by a.cancelada_em nulls first, a.fim_vigencia desc limit 1;
    continue when v_ap is null;
    update public.sac_documentos set apolice_id = v_ap where apolice_id is null and seguranca.numero_sac(numero_apolice) = r.num;
    update public.sac_apolices set apolice_id = v_ap where apolice_id is null and seguranca.numero_sac(numero_apolice) = r.num;
  end loop;

  -- Cria ou atualiza apólices: ativas (124) primeiro, depois o histórico de apólices/renovações (429).
  for r in
    select 'A' as fonte, a.id as sac_id, a.apolice_id, a.documento, a.nome, a.seguradora, a.produto, a.numero_apolice,
           a.inicio, a.fim, a.percentual_comissao, a.premio_liquido, a.corretores, a.contato
      from public.sac_apolices a
     where cardinality(a.usuarios) > 0 and a.numero_apolice is not null and a.inicio is not null and a.fim is not null
    union all
    select 'D', d.id, d.apolice_id, d.documento, d.nome, d.seguradora, d.produto, d.numero_apolice,
           d.inicio, d.fim, d.percentual_comissao, d.premio_liquido, d.corretores, '{}'::jsonb
      from public.sac_documentos d
     where d.tipo in ('NOVO', 'RENOVAÇÃO', 'RENOVACAO') and cardinality(d.usuarios) > 0
       and d.numero_apolice is not null and d.inicio is not null and d.fim is not null
       and not exists (select 1 from public.sac_apolices a
                        where seguranca.numero_sac(a.numero_apolice) = seguranca.numero_sac(d.numero_apolice))
  loop
    -- Divisão: só os nossos corretores; o resto da comissão fica com a Uniforte (parceiro).
    select coalesce(jsonb_agg(jsonb_build_object('corretor_id', x.u, 'percentual', x.p)), '[]'), coalesce(sum(x.p), 0)
      into v_corr, v_soma
      from (select (e ->> 'usuario_id')::uuid as u, round(sum((e ->> 'percentual')::numeric), 2) as p
              from jsonb_array_elements(r.corretores) e
             where e ->> 'usuario_id' is not null and coalesce((e ->> 'percentual')::numeric, 0) > 0
             group by 1) x;
    continue when jsonb_array_length(v_corr) = 0 or v_soma > 100;

    v_ap := r.apolice_id;
    if v_ap is null then
      select a.id into v_ap from public.apolices a where seguranca.numero_sac(a.numero_apolice) = seguranca.numero_sac(r.numero_apolice) limit 1;
    end if;

    if v_ap is null then
      -- Seguradora: de-para da importação ou o primeiro nome igual.
      select destino_id into v_seg from public.importacao_de_para where tipo = 'seguradora' and upper(origem) = upper(trim(r.seguradora)) and acao = 'mapear';
      if v_seg is null then
        select s.id into v_seg from public.seguradoras s
         where split_part(upper(trim(regexp_replace(s.nome, '\s+', ' ', 'g'))), ' ', 1)
               = split_part(upper(trim(regexp_replace(r.seguradora, '\s+', ' ', 'g'))), ' ', 1)
         order by length(s.nome) limit 1;
      end if;
      -- Ramo: regra pelo produto do SAC, ou o ramo mais usado nas apólices já ligadas com esse produto.
      select rr.ramo_id into v_ramo from public.sac_ramos_regras rr where upper(r.produto) ~ rr.padrao order by rr.prioridade limit 1;
      if v_ramo is null then
        select a.ramo_id into v_ramo from public.sac_documentos d join public.apolices a on a.id = d.apolice_id
         where upper(d.produto) = upper(r.produto) group by a.ramo_id order by count(*) desc limit 1;
      end if;
      if v_seg is null then v_pend_seg := array_append(v_pend_seg, r.seguradora); continue; end if;
      if v_ramo is null then v_pend_ramo := array_append(v_pend_ramo, r.produto); continue; end if;

      -- Cliente: pelo CPF/CNPJ; se não existir, cria.
      v_cli := null;
      if r.documento is not null then
        select id into v_cli from public.clientes where documento = r.documento;
      end if;
      if v_cli is null then
        continue when r.documento is null or r.documento !~ '^[0-9A-Z]{11}$|^[0-9A-Z]{14}$' or length(trim(coalesce(r.nome, ''))) < 2;
        insert into public.clientes (tipo, nome, documento, status, corretor_responsavel_id, email, telefone, cep,
                                     logradouro, numero, complemento, bairro, cidade, uf, observacoes)
        values (case when length(r.documento) = 11 then 'pf' else 'pj' end, left(trim(r.nome), 200), r.documento, 'ativo',
                (v_corr -> 0 ->> 'corretor_id')::uuid,
                nullif(r.contato ->> 'email', ''), nullif(r.contato ->> 'telefone', ''),
                case when (r.contato ->> 'cep') ~ '^[0-9]{5}-[0-9]{3}$' then r.contato ->> 'cep' end,
                nullif(r.contato ->> 'logradouro', ''), nullif(r.contato ->> 'numero', ''),
                nullif(r.contato ->> 'complemento', ''), nullif(r.contato ->> 'bairro', ''),
                nullif(r.contato ->> 'cidade', ''),
                case when (r.contato ->> 'uf') ~ '^[A-Z]{2}$' then r.contato ->> 'uf' end,
                'Cadastrado a partir do SacWeb.')
        returning id into v_cli;
        v_clientes := v_clientes + 1;
      end if;

      insert into public.apolices (cliente_id, seguradora_id, ramo_id, parceiro_id, numero_apolice, tipo, inicio_vigencia,
                                   fim_vigencia, premio_liquido, percentual_comissao, percentual_parceiro, qtd_parcelas,
                                   observacoes, sac_atualizado_em)
      values (v_cli, v_seg, v_ramo, v_parceiro, trim(r.numero_apolice), 'individual', r.inicio, greatest(r.fim, r.inicio),
              greatest(coalesce(r.premio_liquido, 0), 0), least(greatest(coalesce(r.percentual_comissao, 0), 0), 100),
              round(100 - v_soma, 2), 1, left(format('Importada do SacWeb. Produto: %s.', r.produto), 3000), now())
      returning id into v_ap;
      v_novas := v_novas + 1;
    else
      update public.apolices set
        inicio_vigencia = r.inicio,
        fim_vigencia = greatest(r.fim, r.inicio),
        premio_liquido = case when coalesce(r.premio_liquido, 0) > 0 then r.premio_liquido else premio_liquido end,
        percentual_comissao = case when coalesce(r.percentual_comissao, 0) > 0 then least(r.percentual_comissao, 100) else percentual_comissao end,
        percentual_parceiro = round(100 - v_soma, 2),
        parceiro_id = coalesce(parceiro_id, v_parceiro),
        sac_atualizado_em = now()
      where id = v_ap;
      delete from public.apolice_corretores ac
       where ac.apolice_id = v_ap and not exists (select 1 from jsonb_array_elements(v_corr) c where (c ->> 'corretor_id')::uuid = ac.corretor_id);
      v_atualizadas := v_atualizadas + 1;
    end if;

    insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
    select v_ap, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(v_corr) c
    on conflict (apolice_id, corretor_id) do update set percentual = excluded.percentual;

    if r.fonte = 'A' then
      update public.sac_apolices set apolice_id = v_ap where id = r.sac_id;
    end if;
    update public.sac_documentos set apolice_id = v_ap
     where apolice_id is null and seguranca.numero_sac(numero_apolice) = seguranca.numero_sac(r.numero_apolice);
  end loop;

  -- Clientes das apólices ligadas
  update public.sac_documentos d set cliente_id = a.cliente_id from public.apolices a where d.apolice_id = a.id and d.cliente_id is distinct from a.cliente_id;
  update public.sac_apolices s set cliente_id = a.cliente_id from public.apolices a where s.apolice_id = a.id and s.cliente_id is distinct from a.cliente_id;

  -- Comissões: apólice pelo número (a mais recente com aquele número) e cliente dela
  update public.sac_comissoes k set apolice_id = x.id, cliente_id = x.cliente_id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id, cliente_id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;
  update public.sac_comissoes_gestor k set apolice_id = x.id, cliente_id = x.cliente_id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id, cliente_id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;
  update public.sac_cancelamentos k set apolice_id = x.id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;

  -- Endossos (429): um por documento do SAC
  insert into public.endossos (apolice_id, numero_endosso, tipo, status, inicio_efeito, descricao, premio_endosso,
                               percentual_comissao, sac_chave)
  select d.apolice_id, nullif(ltrim(d.numero_endosso, '0'), ''), 'outro', 'emitido', d.inicio,
         left(format('Endosso do SacWeb (%s).', d.produto), 1000), coalesce(d.premio_liquido, 0),
         case when d.percentual_comissao between 0 and 100 then d.percentual_comissao end, d.chave
    from public.sac_documentos d
   where d.tipo = 'ENDOSSO' and d.apolice_id is not null
  on conflict (sac_chave) do nothing;
  get diagnostics v_endossos = row_count;

  -- Cancelamentos (320)
  update public.apolices a set cancelada_em = c.data_cancelamento
    from public.sac_cancelamentos c
   where c.apolice_id = a.id and c.data_cancelamento is not null and a.cancelada_em is null;
  get diagnostics v_cancel = row_count;

  return jsonb_build_object(
    'apolices_novas', v_novas, 'apolices_atualizadas', v_atualizadas, 'clientes_novos', v_clientes,
    'endossos', v_endossos, 'cancelamentos', v_cancel,
    'sem_seguradora', (select coalesce(jsonb_agg(distinct x), '[]') from unnest(v_pend_seg) x),
    'sem_ramo', (select coalesce(jsonb_agg(distinct x), '[]') from unnest(v_pend_ramo) x));
end;
$$;
revoke all on function public.sac_sincronizar() from public, anon;
grant execute on function public.sac_sincronizar() to authenticated;

-- Regras produto do SAC → ramo da Bússola (primeira que casar, pela prioridade).
create table public.sac_ramos_regras (
  id uuid primary key default gen_random_uuid(),
  padrao text not null,
  ramo_id uuid not null references public.ramos (id) on delete cascade,
  prioridade int not null default 100
);
alter table public.sac_ramos_regras enable row level security;
create policy sac_ramos_regras_ler on public.sac_ramos_regras for select to authenticated using (seguranca.usuario_ativo());
create policy sac_ramos_regras_admin on public.sac_ramos_regras for all to authenticated
  using (seguranca.eh_admin()) with check (seguranca.eh_admin());

insert into public.sac_ramos_regras (padrao, ramo_id, prioridade)
select v.padrao, r.id, v.prioridade
  from (values
    ('RCTR-C|RCT RODOVIARIO', 'RCTR-C', 10), ('RCF-DC', 'RCF-DC', 10), ('RC-DC|DESVIO DE CARGA', 'RC-DC', 11),
    ('RC-V|RC VEICULO', 'RC-V', 10), ('RCTA-C', 'RCTA-C', 10), ('ADUANEIR', 'Garantia aduaneira', 10),
    ('FROTA', 'Frota', 20), ('CAMINH', 'Caminhão', 20), ('AUTOMOVEL|AUTO ', 'Auto', 30),
    ('CONDOMIN', 'Condomínio', 20), ('RESIDENC', 'Residencial', 20), ('EMPRESA', 'Empresarial', 25),
    ('VIDA EM GRUPO|VIDA GRUPO', 'Vida em grupo', 20), ('ACIDENTES PESSOAIS', 'Acidentes pessoais', 20),
    ('PRESTAMISTA', 'Prestamista', 20), ('PREVID', 'Previdência', 20), ('ODONTO', 'Odonto', 20),
    ('SAUDE', 'Saúde', 25), ('VIAGEM', 'Viagem', 20), ('FIANCA|FIANÇA', 'Fiança locatícia', 20),
    ('GARANTIA', 'Seguro garantia', 30), ('AMBIENTAL', 'RC ambiental', 20),
    ('PROFISSIONAL', 'RC profissional', 20), ('RESPONSABILIDADE CIVIL|RC GERAL', 'RC geral', 40),
    ('INTERNACIONAL|IMPORTA|EXPORTA', 'Transporte internacional', 30), ('TRANSPORTE', 'Transporte nacional', 40),
    ('RISCOS|EQUIPAMENTO', 'Riscos diversos', 40), ('VIDA', 'Vida individual', 50)
  ) v(padrao, ramo, prioridade)
  join public.ramos r on r.nome = v.ramo;

-- 5) Metas: comissão recebida (do SAC) ------------------------------------------------------------
create or replace function public.valor_indicador(p_indicador text, p_usuario uuid, p_inicio date, p_fim date)
returns numeric
language sql
stable
set search_path to ''
as $$
  select round(coalesce(case p_indicador
    when 'premio_novo' then (
      select sum(a.premio_liquido * case when p_usuario is null then 1 else
               coalesce((select ac.percentual from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario), 0)
               / nullif((select sum(x.percentual) from public.apolice_corretores x where x.apolice_id = a.id), 0) end)
        from public.apolices a
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or exists (select 1 from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario)))
    when 'apolices_novas' then (
      select count(distinct a.id) from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or ac.corretor_id = p_usuario))
    when 'renovacoes' then (
      select count(distinct a.id) from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.apolice_anterior_id is not null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or ac.corretor_id = p_usuario))
    when 'comissao_recebida' then (
      select sum(k.valor_liquido) from public.sac_comissoes k
       where k.deposito between p_inicio and p_fim and (p_usuario is null or k.usuario_id = p_usuario))
  end, 0), 2);
$$;
revoke all on function public.valor_indicador(text, uuid, date, date) from public, anon;
grant execute on function public.valor_indicador(text, uuid, date, date) to authenticated;

alter table public.metas drop constraint if exists metas_indicador_check;
alter table public.metas add constraint metas_indicador_check
  check (indicador in ('premio_novo', 'apolices_novas', 'renovacoes', 'comissao_recebida', 'manual'));

-- 6) Lembrete diário (08:05, segunda a sábado) -----------------------------------------------------
create or replace function public.rotina_sac_lembrete()
returns int
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v int := 0;
  u uuid;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  if exists (select 1 from public.sac_execucoes
              where situacao = 'concluida' and (concluida_em at time zone 'America/Sao_Paulo')::date = v_hoje) then
    return 0;
  end if;
  for u in select id from public.perfis where ativo and papel = 'admin' loop
    if seguranca.notificar(u, 'sistema', 'Atualize os dados do SAC',
         'Entre no SacWeb e clique no favorito "Atualizar do SAC" para trazer cotações, apólices e comissões.',
         '/configuracoes/sac', format('sac:lembrete:%s', v_hoje), null, now()) is not null then
      v := v + 1;
    end if;
  end loop;
  return v;
end;
$$;
revoke all on function public.rotina_sac_lembrete() from public, anon;

select cron.schedule('bussola-sac-lembrete', '5 11 * * 1-6', $$select public.rotina_sac_lembrete()$$);
