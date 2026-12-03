-- Módulo 5 — Central de documentos: tipos (editáveis pelo admin), documentos com versões,
-- bucket privado no Storage, links temporários e lixeira de 30 dias.
-- Acesso segue o cliente: pode_ver_cliente() / pode_editar_cliente(). Exclusão definitiva: só admin.

-- =====================================================================================
-- Tipos de documento
-- =====================================================================================
create table public.tipos_documento (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  tem_validade boolean not null default false,
  ordem int not null default 100,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index tipos_documento_nome_unico on public.tipos_documento (lower(nome));

alter table public.tipos_documento enable row level security;
create policy "tipos_documento: usuários ativos leem" on public.tipos_documento
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "tipos_documento: admin insere" on public.tipos_documento
  for insert to authenticated with check ((select seguranca.eh_admin()));
create policy "tipos_documento: admin altera" on public.tipos_documento
  for update to authenticated using ((select seguranca.eh_admin())) with check ((select seguranca.eh_admin()));
create policy "tipos_documento: admin exclui" on public.tipos_documento
  for delete to authenticated using ((select seguranca.eh_admin()));
create trigger tipos_documento_auditoria after insert or update or delete on public.tipos_documento
  for each row execute function seguranca.registrar_auditoria();
create trigger tipos_documento_atualizado_em before update on public.tipos_documento
  for each row execute function seguranca.tocar_atualizado_em();

insert into public.tipos_documento (nome, tem_validade, ordem) values
  ('Apólice', true, 10),
  ('Proposta', false, 20),
  ('Endosso', false, 30),
  ('Boleto', true, 40),
  ('CNH', true, 50),
  ('CRLV', true, 60),
  ('RG / CPF', false, 70),
  ('Contrato social', false, 80),
  ('Comprovante de endereço', false, 90),
  ('Laudo / vistoria', false, 100),
  ('Aviso de sinistro', false, 110),
  ('Cotação', true, 120),
  ('Carta de nomeação', false, 130),
  ('Procuração', true, 140),
  ('Nota fiscal', false, 150),
  ('Cartão CNPJ', false, 160),
  ('Contrato de transporte / ANTT', true, 170),
  ('Comprovante de pagamento', false, 180),
  ('Relatório de averbações', false, 190),
  ('Outro', false, 999);

-- =====================================================================================
-- Documentos e versões
-- =====================================================================================
create table public.documentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  -- Ligações com módulos futuros (as chaves estrangeiras entram quando as tabelas existirem).
  apolice_id uuid,
  endosso_id uuid,
  sinistro_id uuid,
  cotacao_id uuid,
  tipo_id uuid not null references public.tipos_documento (id) on delete restrict,
  nome text not null check (length(trim(nome)) between 1 and 200),
  descricao text,
  validade date,
  versao_atual int not null default 1,
  enviado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  excluido_em timestamptz,
  excluido_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index documentos_cliente_idx on public.documentos (cliente_id);
create index documentos_tipo_idx on public.documentos (tipo_id);
create index documentos_validade_idx on public.documentos (validade) where validade is not null and excluido_em is null;
create index documentos_lixeira_idx on public.documentos (excluido_em) where excluido_em is not null;

create table public.documento_versoes (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos (id) on delete cascade,
  versao int not null check (versao >= 1),
  caminho text not null unique,
  nome_arquivo text not null,
  tamanho bigint not null check (tamanho > 0 and tamanho <= 20971520),
  mime text not null,
  hash_sha256 text not null check (hash_sha256 ~ '^[0-9a-f]{64}$'),
  enviado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (documento_id, versao)
);
create index documento_versoes_hash_idx on public.documento_versoes (hash_sha256);

alter table public.documentos enable row level security;
create policy "documentos: quem vê o cliente lê" on public.documentos
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "documentos: quem edita o cliente insere" on public.documentos
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "documentos: quem edita o cliente altera" on public.documentos
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id))) with check ((select seguranca.pode_editar_cliente(cliente_id)));
create policy "documentos: admin exclui de vez" on public.documentos
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.documento_versoes enable row level security;
create policy "documento_versoes: quem vê o cliente lê" on public.documento_versoes
  for select to authenticated using (exists (
    select 1 from public.documentos d where d.id = documento_id and (select seguranca.pode_ver_cliente(d.cliente_id))));
create policy "documento_versoes: quem edita o cliente insere" on public.documento_versoes
  for insert to authenticated with check (exists (
    select 1 from public.documentos d where d.id = documento_id and (select seguranca.pode_editar_cliente(d.cliente_id))));
create policy "documento_versoes: admin exclui de vez" on public.documento_versoes
  for delete to authenticated using ((select seguranca.eh_admin()));

create trigger documentos_auditoria after insert or update or delete on public.documentos
  for each row execute function seguranca.registrar_auditoria();
create trigger documentos_atualizado_em before update on public.documentos
  for each row execute function seguranca.tocar_atualizado_em();
create trigger documento_versoes_auditoria after insert or update or delete on public.documento_versoes
  for each row execute function seguranca.registrar_auditoria();

-- Lixeira: quem edita o cliente exclui e restaura; "excluido_por" é sempre quem fez.
create or replace function seguranca.marcar_exclusao_documento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.excluido_em is distinct from old.excluido_em then
    new.excluido_por := case when new.excluido_em is null then null else (select auth.uid()) end;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.marcar_exclusao_documento() from public, anon;
create trigger documentos_marcar_exclusao before update on public.documentos
  for each row execute function seguranca.marcar_exclusao_documento();

-- Registra uma versão já enviada ao Storage (documento novo ou nova versão), tudo junto.
-- SECURITY INVOKER: o RLS de quem chama decide.
create or replace function public.registrar_documento(
  p_documento_id uuid,
  p_cliente_id uuid,
  p_tipo_id uuid,
  p_nome text,
  p_validade date,
  p_caminho text,
  p_nome_arquivo text,
  p_tamanho bigint,
  p_mime text,
  p_hash text,
  p_nova_versao boolean
)
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_versao int;
begin
  if p_nova_versao then
    update public.documentos
       set versao_atual = versao_atual + 1,
           validade = coalesce(p_validade, validade),
           excluido_em = null
     where id = p_documento_id and cliente_id = p_cliente_id
     returning versao_atual into v_versao;
    if v_versao is null then
      raise exception 'Documento não encontrado.' using errcode = '42501';
    end if;
  else
    insert into public.documentos (id, cliente_id, tipo_id, nome, validade)
    values (p_documento_id, p_cliente_id, p_tipo_id, p_nome, p_validade);
    v_versao := 1;
  end if;

  insert into public.documento_versoes (documento_id, versao, caminho, nome_arquivo, tamanho, mime, hash_sha256)
  values (p_documento_id, v_versao, p_caminho, p_nome_arquivo, p_tamanho, p_mime, lower(p_hash));
  return v_versao;
end;
$$;
revoke all on function public.registrar_documento(uuid, uuid, uuid, text, date, text, text, bigint, text, text, boolean) from public, anon;
grant execute on function public.registrar_documento(uuid, uuid, uuid, text, date, text, text, bigint, text, text, boolean) to authenticated;

-- Arquivo repetido: devolve o documento que já tem esse mesmo conteúdo (só dos clientes visíveis).
create or replace function public.documento_por_hash(p_hash text)
returns table (documento_id uuid, cliente_id uuid, cliente_nome text, nome text, versao int, na_lixeira boolean)
language sql
stable
set search_path = ''
as $$
  select d.id, d.cliente_id, c.nome, d.nome, v.versao, d.excluido_em is not null
  from public.documento_versoes v
  join public.documentos d on d.id = v.documento_id
  join public.clientes c on c.id = d.cliente_id
  where v.hash_sha256 = lower(p_hash)
  order by v.criado_em
  limit 1;
$$;
revoke all on function public.documento_por_hash(text) from public, anon;
grant execute on function public.documento_por_hash(text) to authenticated;

-- Acessos registrados na auditoria: passa a aceitar abrir arquivo e gerar link para o cliente.
create or replace function public.registrar_acesso(
  acao text,
  tabela text default null,
  registro_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if acao not in ('login', 'logout', 'visualizacao_sensivel', 'abrir_documento', 'link_documento') then
    raise exception 'Ação de acesso inválida: %', acao;
  end if;
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário inativo ou sem sessão.';
  end if;
  insert into public.auditoria (usuario_id, acao, tabela, registro_id, origem)
  values ((select auth.uid()), acao, tabela, registro_id, seguranca.origem_atual());
end;
$$;

-- Histórico do cliente passa a mostrar documentos.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

-- =====================================================================================
-- Storage: bucket privado e políticas pelo cliente do caminho clientes/<cliente_id>/<doc>/<arquivo>
-- =====================================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documentos', 'documentos', false, 20971520,
  array[
    'application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword', 'application/vnd.ms-excel'
  ]
)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Cliente dono do arquivo, lido do caminho (null se o caminho não seguir o padrão).
create or replace function seguranca.cliente_do_caminho(caminho text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(caminho, '/', 1) = 'clientes'
     and split_part(caminho, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(caminho, '/', 2)::uuid
  end;
$$;
grant execute on function seguranca.cliente_do_caminho(text) to authenticated;

create policy "documentos: quem vê o cliente baixa" on storage.objects
  for select to authenticated
  using (bucket_id = 'documentos' and seguranca.cliente_do_caminho(name) is not null
         and (select seguranca.pode_ver_cliente(seguranca.cliente_do_caminho(name))));
create policy "documentos: quem edita o cliente envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documentos' and seguranca.cliente_do_caminho(name) is not null
              and (select seguranca.pode_editar_cliente(seguranca.cliente_do_caminho(name))));
create policy "documentos: admin apaga arquivo" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documentos' and (select seguranca.eh_admin()));
