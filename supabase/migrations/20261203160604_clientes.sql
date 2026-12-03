-- Módulo 4 — Clientes: cadastro PF/PJ, contatos, bens, vínculos (sócios, holdings, parentes) e anotações.
-- Visibilidade (D04): todo usuário ativo vê e edita, pelas funções seguranca.pode_ver_cliente() e
-- seguranca.pode_editar_cliente(). Excluir cliente e transferir carteira: só o admin.

-- =====================================================================================
-- Clientes
-- =====================================================================================
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('pf', 'pj')),
  nome text not null check (length(trim(nome)) between 2 and 200),
  nome_fantasia text,
  -- CPF (11 dígitos) ou CNPJ (14 caracteres, alfanumérico), só letras e números; opcional
  -- (parentes e prospects podem não ter), único quando preenchido.
  documento text check (documento ~ '^[0-9A-Z]{11}$|^[0-9A-Z]{14}$'),
  data_nascimento date,
  profissao text,
  cnae text,
  rntrc text,
  estado_civil text check (estado_civil in ('solteiro', 'casado', 'uniao_estavel', 'divorciado', 'separado', 'viuvo')),
  cnh_numero text,
  cnh_categoria text,
  cnh_validade date,
  inscricao_estadual text,
  renda_mensal numeric(14, 2) check (renda_mensal >= 0),
  faturamento_anual numeric(16, 2) check (faturamento_anual >= 0),
  cliente_desde date,
  email text,
  telefone text,
  whatsapp text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  origem text check (origem in ('indicacao', 'site', 'prospeccao', 'parceiro', 'outro')),
  indicado_por text,
  corretor_responsavel_id uuid references public.perfis (id) on delete set null,
  status text not null default 'ativo' check (status in ('prospect', 'ativo', 'inativo')),
  observacoes text,
  consentimento_lgpd_em date,
  consentimento_lgpd_canal text,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index clientes_documento_unico on public.clientes (documento) where documento is not null;
create index clientes_nome_idx on public.clientes (lower(nome));
create index clientes_responsavel_idx on public.clientes (corretor_responsavel_id);
create index clientes_status_idx on public.clientes (status);
comment on table public.clientes is 'Clientes PF e PJ (inclui prospects e pessoas ligadas, como sócios e parentes).';

-- =====================================================================================
-- Contatos (principalmente de empresas)
-- =====================================================================================
create table public.contatos_cliente (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  cargo text,
  email text,
  telefone text,
  principal boolean not null default false,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index contatos_cliente_cliente_idx on public.contatos_cliente (cliente_id);

-- =====================================================================================
-- Bens (veículos, imóveis, cargas, equipamentos)
-- =====================================================================================
create table public.bens (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  tipo text not null check (tipo in ('veiculo', 'imovel', 'carga', 'equipamento', 'outro')),
  descricao text not null check (length(trim(descricao)) between 2 and 200),
  -- Veículo: placa sem traço (busca), e o resto em "dados" (chassi, marca, modelo, anos, uso, renavam).
  placa text check (placa ~ '^[A-Z]{3}[0-9][0-9A-Z][0-9]{2}$'),
  dados jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index bens_cliente_idx on public.bens (cliente_id);
create index bens_placa_idx on public.bens (placa) where placa is not null;

-- =====================================================================================
-- Vínculos entre clientes (rede societária e familiar)
-- origem → destino, lido como "origem <tipo> destino":
--   socio: origem é sócia de destino (com % de participação)   administrador: origem administra destino
--   pai_mae: origem é pai/mãe de destino                        procurador: origem é procurador(a) de destino
--   conjuge, irmao, parente, grupo_economico, outro: sem direção
-- =====================================================================================
create table public.vinculos_cliente (
  id uuid primary key default gen_random_uuid(),
  cliente_origem_id uuid not null references public.clientes (id) on delete cascade,
  cliente_destino_id uuid not null references public.clientes (id) on delete cascade,
  tipo text not null
    check (tipo in ('socio', 'administrador', 'pai_mae', 'procurador', 'conjuge', 'irmao', 'parente', 'grupo_economico', 'outro')),
  participacao numeric(5, 2) check (participacao > 0 and participacao <= 100),
  descricao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (cliente_origem_id <> cliente_destino_id),
  unique (cliente_origem_id, cliente_destino_id, tipo)
);
create index vinculos_destino_idx on public.vinculos_cliente (cliente_destino_id);

-- =====================================================================================
-- Anotações manuais (linha do tempo da ficha)
-- =====================================================================================
create table public.anotacoes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  autor_id uuid references public.perfis (id) on delete set null default auth.uid(),
  texto text not null check (length(trim(texto)) between 1 and 5000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index anotacoes_cliente_idx on public.anotacoes (cliente_id, criado_em desc);

-- =====================================================================================
-- RLS
-- =====================================================================================
alter table public.clientes enable row level security;
create policy "clientes: quem pode ver lê" on public.clientes
  for select to authenticated using ((select seguranca.pode_ver_cliente(id)));
create policy "clientes: usuários ativos cadastram" on public.clientes
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "clientes: quem pode editar altera" on public.clientes
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(id))) with check ((select seguranca.pode_editar_cliente(id)));
create policy "clientes: admin exclui" on public.clientes
  for delete to authenticated using ((select seguranca.eh_admin()));

do $$
declare
  t text;
begin
  foreach t in array array['contatos_cliente', 'bens']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: quem vê o cliente lê" on public.%1$I for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente insere" on public.%1$I for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente altera" on public.%1$I for update to authenticated using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)))', t);
    execute format(
      'create policy "%1$s: quem edita o cliente exclui" on public.%1$I for delete to authenticated using ((select seguranca.pode_editar_cliente(cliente_id)))', t);
  end loop;
end $$;

-- Anotações: quem vê o cliente lê e escreve; só o autor (ou o admin) altera ou apaga a sua.
alter table public.anotacoes enable row level security;
create policy "anotacoes: quem vê o cliente lê" on public.anotacoes for select to authenticated
  using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "anotacoes: quem edita o cliente insere" on public.anotacoes for insert to authenticated
  with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "anotacoes: autor ou admin altera" on public.anotacoes for update to authenticated
  using (autor_id = (select auth.uid()) or (select seguranca.eh_admin()))
  with check (autor_id = (select auth.uid()) or (select seguranca.eh_admin()));
create policy "anotacoes: autor ou admin exclui" on public.anotacoes for delete to authenticated
  using (autor_id = (select auth.uid()) or (select seguranca.eh_admin()));

alter table public.vinculos_cliente enable row level security;
create policy "vinculos: quem vê os dois lê" on public.vinculos_cliente for select to authenticated
  using ((select seguranca.pode_ver_cliente(cliente_origem_id)) and (select seguranca.pode_ver_cliente(cliente_destino_id)));
create policy "vinculos: quem edita insere" on public.vinculos_cliente for insert to authenticated
  with check ((select seguranca.pode_editar_cliente(cliente_origem_id)) or (select seguranca.pode_editar_cliente(cliente_destino_id)));
create policy "vinculos: quem edita altera" on public.vinculos_cliente for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_origem_id)) or (select seguranca.pode_editar_cliente(cliente_destino_id)))
  with check ((select seguranca.pode_editar_cliente(cliente_origem_id)) or (select seguranca.pode_editar_cliente(cliente_destino_id)));
create policy "vinculos: quem edita exclui" on public.vinculos_cliente for delete to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_origem_id)) or (select seguranca.pode_editar_cliente(cliente_destino_id)));

-- Auditoria e atualizado_em
do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'contatos_cliente', 'bens', 'vinculos_cliente', 'anotacoes']
  loop
    execute format(
      'create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format(
      'create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;

-- Só o admin troca o corretor responsável (transferência de carteira). Quem cadastra pode escolher.
create or replace function seguranca.proteger_responsavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.corretor_responsavel_id is distinct from old.corretor_responsavel_id
     and not (select seguranca.eh_admin()) then
    raise exception 'Só o administrador transfere a carteira.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function seguranca.proteger_responsavel() from public, anon;
create trigger clientes_proteger_responsavel before update on public.clientes
  for each row execute function seguranca.proteger_responsavel();

-- =====================================================================================
-- Funções
-- =====================================================================================

-- Aviso de duplicidade: diz se o documento já existe e quem atende, SEM devolver dados do cliente
-- a quem não pode vê-lo (hoje todos podem; a regra fica pronta para o dia em que restringir).
create or replace function public.cliente_por_documento(p_documento text)
returns table (cliente_id uuid, nome text, responsavel text, pode_ver boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when seguranca.pode_ver_cliente(c.id) then c.id end,
    case when seguranca.pode_ver_cliente(c.id) then c.nome end,
    p.nome,
    seguranca.pode_ver_cliente(c.id)
  from public.clientes c
  left join public.perfis p on p.id = c.corretor_responsavel_id
  where seguranca.usuario_ativo()
    and c.documento = upper(regexp_replace(coalesce(p_documento, ''), '[^0-9A-Za-z]', '', 'g'))
  limit 1;
$$;
revoke all on function public.cliente_por_documento(text) from public, anon;
grant execute on function public.cliente_por_documento(text) to authenticated;

-- Busca da lista: nome, nome fantasia, CPF/CNPJ, telefone, WhatsApp, e-mail e placa dos veículos.
-- SECURITY INVOKER: o RLS decide o que aparece.
create or replace function public.buscar_clientes(
  p_termo text default null,
  p_status text default null,
  p_responsavel uuid default null,
  p_origem text default null,
  p_limite int default 50,
  p_deslocamento int default 0
)
returns table (
  id uuid, tipo text, nome text, nome_fantasia text, documento text, telefone text, whatsapp text,
  email text, cidade text, uf text, status text, origem text, corretor_responsavel_id uuid,
  responsavel text, total bigint
)
language sql
stable
set search_path = ''
as $$
  with termo as (
    select
      nullif(lower(trim(coalesce(p_termo, ''))), '') as t,
      nullif(upper(regexp_replace(coalesce(p_termo, ''), '[^0-9A-Za-z]', '', 'g')), '') as alfa,
      nullif(regexp_replace(coalesce(p_termo, ''), '\D', '', 'g'), '') as digitos
  ),
  filtrados as (
    select c.*
    from public.clientes c, termo
    where (p_status is null or c.status = p_status)
      and (p_responsavel is null or c.corretor_responsavel_id = p_responsavel)
      and (p_origem is null or c.origem = p_origem)
      and (
        termo.t is null
        or lower(c.nome) like '%' || termo.t || '%'
        or lower(coalesce(c.nome_fantasia, '')) like '%' || termo.t || '%'
        or lower(coalesce(c.email, '')) like '%' || termo.t || '%'
        or (length(termo.alfa) >= 3 and c.documento like '%' || termo.alfa || '%')
        or (length(termo.digitos) >= 4 and (
              regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g') like '%' || termo.digitos || '%'
           or regexp_replace(coalesce(c.whatsapp, ''), '\D', '', 'g') like '%' || termo.digitos || '%'))
        or (length(termo.alfa) >= 3 and exists (
              select 1 from public.bens b where b.cliente_id = c.id and b.placa like '%' || termo.alfa || '%'))
      )
  )
  select f.id, f.tipo, f.nome, f.nome_fantasia, f.documento, f.telefone, f.whatsapp, f.email, f.cidade, f.uf,
         f.status, f.origem, f.corretor_responsavel_id, p.nome, count(*) over ()
  from filtrados f
  left join public.perfis p on p.id = f.corretor_responsavel_id
  order by lower(f.nome)
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;
revoke all on function public.buscar_clientes(text, text, uuid, text, int, int) from public, anon;
grant execute on function public.buscar_clientes(text, text, uuid, text, int, int) to authenticated;

-- Rede de vínculos a partir de um cliente (até 4 níveis), para mostrar a cadeia completa:
-- Fulano Transportes ← sócia: Ciclano Holding ← sócio: João Antônio ← filho de: Francisco Meireles.
create or replace function public.rede_vinculos(p_cliente_id uuid, p_profundidade int default 4)
returns table (
  vinculo_id uuid, nivel int, de_id uuid, para_id uuid, para_nome text, para_tipo text,
  tipo text, sentido text, participacao numeric, descricao text
)
language sql
stable
set search_path = ''
as $$
  with recursive arestas as (
    select v.id, v.cliente_origem_id as de, v.cliente_destino_id as para, v.tipo, 'saida'::text as sentido,
           v.participacao, v.descricao
    from public.vinculos_cliente v
    union all
    select v.id, v.cliente_destino_id, v.cliente_origem_id, v.tipo, 'entrada', v.participacao, v.descricao
    from public.vinculos_cliente v
  ),
  rede as (
    select a.id, 1 as nivel, a.de, a.para, a.tipo, a.sentido, a.participacao, a.descricao,
           array[p_cliente_id, a.para] as caminho
    from arestas a where a.de = p_cliente_id
    union all
    select a.id, r.nivel + 1, a.de, a.para, a.tipo, a.sentido, a.participacao, a.descricao, r.caminho || a.para
    from rede r join arestas a on a.de = r.para
    where r.nivel < least(greatest(p_profundidade, 1), 6) and not a.para = any (r.caminho)
  ),
  primeira as (
    -- cada pessoa aparece uma vez, no menor nível em que foi alcançada
    select distinct on (r.para) r.* from rede r order by r.para, r.nivel
  )
  select p.id, p.nivel, p.de, p.para, c.nome, c.tipo, p.tipo, p.sentido, p.participacao, p.descricao
  from primeira p join public.clientes c on c.id = p.para
  order by p.nivel, lower(c.nome);
$$;
revoke all on function public.rede_vinculos(uuid, int) from public, anon;
grant execute on function public.rede_vinculos(uuid, int) to authenticated;

-- Histórico da ficha: o que mudou, quando e por quem, a partir da auditoria, SEM os valores
-- (LGPD: só os nomes dos campos alterados). A auditoria em si continua só para o admin.
create or replace function public.historico_cliente(p_cliente_id uuid)
returns table (criado_em timestamptz, acao text, tabela text, autor text, campos text[])
language sql
stable
security definer
set search_path = ''
as $$
  select a.criado_em, a.acao, a.tabela, p.nome,
    case when a.acao = 'update' then array(
      select k from jsonb_object_keys(a.dados_depois) k
      where k not in ('atualizado_em') and (a.dados_antes -> k) is distinct from (a.dados_depois -> k)
      order by k)
    end
  from public.auditoria a
  left join public.perfis p on p.id = a.usuario_id
  where seguranca.pode_ver_cliente(p_cliente_id)
    and (
      (a.tabela = 'clientes' and a.registro_id = p_cliente_id::text)
      or (a.tabela in ('contatos_cliente', 'bens', 'anotacoes')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;
revoke all on function public.historico_cliente(uuid) from public, anon;
grant execute on function public.historico_cliente(uuid) to authenticated;

-- Transferência de carteira (só admin): passa os clientes de um corretor (ou os escolhidos) para outro.
create or replace function public.transferir_carteira(p_para uuid, p_de uuid default null, p_clientes uuid[] default null)
returns int
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  if not (select seguranca.eh_admin()) then
    raise exception 'Só o administrador transfere a carteira.' using errcode = '42501';
  end if;
  if p_de is null and p_clientes is null then
    raise exception 'Informe de quem ou quais clientes.' using errcode = '22023';
  end if;
  update public.clientes c set corretor_responsavel_id = p_para
   where (p_de is null or c.corretor_responsavel_id = p_de)
     and (p_clientes is null or c.id = any (p_clientes))
     and c.corretor_responsavel_id is distinct from p_para;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.transferir_carteira(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.transferir_carteira(uuid, uuid, uuid[]) to authenticated;
