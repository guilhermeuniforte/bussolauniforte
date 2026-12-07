-- Módulo 11 — Sinistros: tipos e checklist de documentos (editáveis), processo com etapas,
-- andamentos, documentos e valores (prejuízo, franquia, indenização). LGPD: abrir a ficha fica
-- registrado (registrar_acesso); RLS segue o cliente.

-- =====================================================================================
-- Tipos de sinistro e checklist padrão (editáveis em Sinistros → Tipos e checklist)
-- =====================================================================================
create table public.tipos_sinistro (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  ramos uuid[] not null default '{}',
  ordem int not null default 100,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index tipos_sinistro_nome on public.tipos_sinistro (lower(nome));
comment on column public.tipos_sinistro.ramos is 'Ramos em que o tipo é sugerido ao abrir o sinistro.';

create table public.checklist_sinistro_modelo (
  id uuid primary key default gen_random_uuid(),
  tipo_sinistro_id uuid not null references public.tipos_sinistro (id) on delete cascade,
  documento text not null check (length(trim(documento)) between 2 and 160),
  obrigatorio boolean not null default true,
  ordem int not null default 100,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index checklist_sinistro_modelo_tipo_idx on public.checklist_sinistro_modelo (tipo_sinistro_id, ordem);

-- Lista padrão (montada a partir do que as seguradoras costumam pedir; ajustável pelos usuários).
do $$
declare
  v_tipo uuid;
  t record;
  d text;
  i int;
begin
  for t in
    select * from (values
      (10, 'Auto / caminhão — colisão', array['Auto', 'Caminhão', 'Frota'],
       array['Aviso de sinistro preenchido e assinado', 'Boletim de ocorrência', 'CNH do condutor', 'CRLV do veículo',
             'Fotos do veículo e do local', 'Orçamento da oficina', 'Dados do terceiro envolvido (se houver)',
             'Disco/relatório do tacógrafo (caminhão)', 'Comprovante de endereço do segurado']),
      (20, 'Auto / caminhão — roubo ou furto', array['Auto', 'Caminhão', 'Frota'],
       array['Aviso de sinistro preenchido e assinado', 'Boletim de ocorrência', 'CNH do condutor', 'CRLV do veículo',
             'Todas as chaves do veículo', 'ATPV-e/recibo de transferência assinado para a seguradora',
             'Comprovantes de IPVA, licenciamento e multas quitados', 'Baixa de alienação/quitação do financiamento (se houver)',
             'Relatório do rastreador (se houver)', 'Comprovante de endereço do segurado', 'Dados bancários para a indenização']),
      (30, 'Transporte de carga', array['RCTR-C', 'RCF-DC', 'RC-V', 'Transporte nacional', 'Transporte internacional'],
       array['Aviso de sinistro preenchido e assinado', 'Boletim de ocorrência (roubo) ou registro do acidente', 'CT-e',
             'MDF-e', 'Nota fiscal da carga', 'Averbação da viagem', 'Fotos da carga e do veículo', 'CNH do motorista',
             'CRLV do cavalo e da carreta', 'Relatório do gerenciamento de risco/rastreamento', 'RNTRC (ANTT) do transportador',
             'Carta de reclamação do embarcador/destinatário', 'Ressalva no canhoto ou laudo de vistoria da carga']),
      (40, 'Residencial', array['Residencial'],
       array['Aviso de sinistro preenchido e assinado', 'Boletim de ocorrência (roubo/furto)', 'Fotos dos danos',
             'Dois orçamentos de reparo', 'Notas fiscais dos bens danificados', 'Laudo técnico (danos elétricos)',
             'Comprovante de endereço', 'Documento de identidade do segurado']),
      (50, 'Empresarial', array['Empresarial'],
       array['Aviso de sinistro preenchido e assinado', 'Boletim de ocorrência', 'Fotos dos danos', 'Orçamentos de reparo',
             'Notas fiscais ou inventário dos bens', 'Laudo do Corpo de Bombeiros (incêndio)', 'Laudo técnico',
             'Balanço e livros contábeis (lucros cessantes)', 'Cartão CNPJ', 'Contrato social']),
      (60, 'Vida — morte', array['Vida', 'Vida em grupo', 'Acidentes pessoais'],
       array['Aviso de sinistro preenchido e assinado', 'Certidão de óbito', 'RG e CPF do segurado',
             'RG e CPF dos beneficiários', 'Certidão de casamento ou declaração de união estável',
             'Boletim de ocorrência e laudo do IML (morte acidental)', 'Dados bancários dos beneficiários']),
      (70, 'Vida — invalidez ou doença', array['Vida', 'Vida em grupo', 'Acidentes pessoais'],
       array['Aviso de sinistro preenchido e assinado', 'Relatório médico', 'Exames e laudos', 'RG e CPF do segurado',
             'Boletim de ocorrência (acidente)', 'Dados bancários do segurado']),
      (80, 'Responsabilidade civil', array['RC', 'RC geral', 'RC profissional'],
       array['Aviso de sinistro preenchido e assinado', 'Notificação ou reclamação do terceiro', 'Boletim de ocorrência (se houver)',
             'Fotos dos danos', 'Orçamentos dos danos do terceiro', 'Documentos do terceiro', 'Cópia do processo judicial (se houver)']),
      (90, 'Garantia', array['Garantia', 'Garantia aduaneira'],
       array['Notificação de expectativa de sinistro', 'Contrato garantido', 'Comprovação do inadimplemento',
             'Notificações enviadas ao tomador', 'Planilha de prejuízos']),
      (100, 'Viagem', array['Viagem'],
       array['Aviso de sinistro preenchido e assinado', 'Comprovantes de despesas médicas', 'Relatório médico',
             'Passagens/bilhetes', 'Registro de irregularidade de bagagem (RIB/PIR)']),
      (999, 'Outros', array[]::text[],
       array['Aviso de sinistro preenchido e assinado', 'Documento de identidade do segurado', 'Fotos',
             'Comprovantes do prejuízo'])
    ) as x(ordem, nome, ramos, docs)
  loop
    insert into public.tipos_sinistro (nome, ordem, ramos)
    values (t.nome, t.ordem, array(select id from public.ramos where nome = any (t.ramos)))
    returning id into v_tipo;
    i := 0;
    foreach d in array t.docs loop
      i := i + 10;
      insert into public.checklist_sinistro_modelo (tipo_sinistro_id, documento, obrigatorio, ordem)
      values (v_tipo, d, d not like '%(%se houver%)%' and d not like '%(roubo%' and d not like '%(caminhão)%'
                         and d not like '%(danos elétricos)%' and d not like '%(incêndio)%' and d not like '%(lucros cessantes)%'
                         and d not like '%(morte acidental)%' and d not like '%(acidente)%', i);
    end loop;
  end loop;
end $$;

-- =====================================================================================
-- Sinistros
-- =====================================================================================
create table public.sinistros (
  id uuid primary key default gen_random_uuid(),
  apolice_id uuid not null references public.apolices (id) on delete restrict,
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  item_id uuid references public.itens_apolice (id) on delete set null,
  tipo_sinistro_id uuid references public.tipos_sinistro (id) on delete set null,
  responsavel_id uuid not null references public.perfis (id) on delete restrict,
  numero_sinistro text check (length(numero_sinistro) <= 60),
  etapa text not null default 'comunicado' check (etapa in (
    'comunicado', 'aberto', 'documentacao', 'regulacao', 'aprovado', 'indenizado', 'negado', 'encerrado')),
  data_ocorrencia date not null,
  hora_ocorrencia time,
  local_ocorrencia text check (length(local_ocorrencia) <= 300),
  descricao text check (length(descricao) <= 5000),
  terceiros text check (length(terceiros) <= 2000),
  data_aviso_seguradora date,
  regulador text check (length(regulador) <= 200),
  oficina text check (length(oficina) <= 200),
  valor_prejuizo numeric(14, 2) check (valor_prejuizo >= 0),
  valor_franquia numeric(14, 2) check (valor_franquia >= 0),
  valor_indenizado numeric(14, 2) check (valor_indenizado >= 0),
  data_pagamento date,
  motivo_negativa text check (length(motivo_negativa) <= 1000),
  concluido_em timestamptz,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (etapa <> 'negado' or motivo_negativa is not null)
);
create index sinistros_cliente_idx on public.sinistros (cliente_id);
create index sinistros_apolice_idx on public.sinistros (apolice_id);
create index sinistros_etapa_idx on public.sinistros (etapa);
create index sinistros_responsavel_idx on public.sinistros (responsavel_id);
comment on table public.sinistros is 'Processos de sinistro. Dados pessoais/sensíveis: acesso registrado ao abrir a ficha (LGPD).';
comment on column public.sinistros.valor_indenizado is 'Dinheiro da seguradora para o cliente — nunca entra como receita da corretora.';

create table public.sinistro_checklist (
  id uuid primary key default gen_random_uuid(),
  sinistro_id uuid not null references public.sinistros (id) on delete cascade,
  documento text not null check (length(trim(documento)) between 2 and 160),
  obrigatorio boolean not null default true,
  status text not null default 'pendente' check (status in ('pendente', 'recebido', 'enviado', 'dispensado')),
  documento_id uuid references public.documentos (id) on delete set null,
  ordem int not null default 100,
  atualizado_por uuid references public.perfis (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index sinistro_checklist_sinistro_idx on public.sinistro_checklist (sinistro_id, ordem);
comment on column public.sinistro_checklist.status is 'pendente → recebido (do cliente) → enviado (à seguradora); dispensado quando não se aplica.';

create table public.sinistro_andamentos (
  id uuid primary key default gen_random_uuid(),
  sinistro_id uuid not null references public.sinistros (id) on delete cascade,
  texto text not null check (length(trim(texto)) between 1 and 3000),
  etapa text,
  usuario_id uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now()
);
create index sinistro_andamentos_sinistro_idx on public.sinistro_andamentos (sinistro_id, criado_em desc);

alter table public.documentos
  add constraint documentos_sinistro_fk foreign key (sinistro_id) references public.sinistros (id) on delete set null;
create index documentos_sinistro_idx on public.documentos (sinistro_id) where sinistro_id is not null;

-- =====================================================================================
-- Regras
-- =====================================================================================
create or replace function seguranca.ajustar_sinistro()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.apolice_id is distinct from old.apolice_id then
    select cliente_id into new.cliente_id from public.apolices where id = new.apolice_id;
  end if;
  if new.item_id is not null
     and not exists (select 1 from public.itens_apolice where id = new.item_id and apolice_id = new.apolice_id) then
    new.item_id := null;
  end if;
  if new.etapa in ('indenizado', 'negado', 'encerrado') then
    if tg_op = 'INSERT' or old.etapa is distinct from new.etapa then
      new.concluido_em := now();
    end if;
  else
    new.concluido_em := null;
  end if;
  if new.etapa = 'indenizado' and new.data_pagamento is null then
    new.data_pagamento := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  if new.etapa <> 'comunicado' and new.data_aviso_seguradora is null
     and (tg_op = 'INSERT' or old.etapa = 'comunicado') then
    new.data_aviso_seguradora := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  if new.etapa <> 'negado' then
    new.motivo_negativa := null;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ajustar_sinistro() from public, anon;
create trigger sinistros_ajustar before insert or update on public.sinistros
  for each row execute function seguranca.ajustar_sinistro();

-- Ao abrir: copia o checklist do tipo. Mudou de etapa: registra no andamento.
create or replace function seguranca.apos_sinistro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.sinistro_checklist (sinistro_id, documento, obrigatorio, ordem)
    select new.id, m.documento, m.obrigatorio, m.ordem
      from public.checklist_sinistro_modelo m
     where m.tipo_sinistro_id = new.tipo_sinistro_id and m.ativo;
    insert into public.sinistro_andamentos (sinistro_id, texto, etapa)
    values (new.id, 'Sinistro registrado.', new.etapa);
  elsif old.etapa is distinct from new.etapa then
    insert into public.sinistro_andamentos (sinistro_id, texto, etapa)
    values (new.id, case when new.etapa = 'negado' then 'Negado: ' || new.motivo_negativa else 'Etapa alterada.' end, new.etapa);
  elsif old.tipo_sinistro_id is distinct from new.tipo_sinistro_id
        and not exists (select 1 from public.sinistro_checklist where sinistro_id = new.id and status <> 'pendente') then
    -- Trocou o tipo antes de receber qualquer documento: refaz o checklist.
    delete from public.sinistro_checklist where sinistro_id = new.id;
    insert into public.sinistro_checklist (sinistro_id, documento, obrigatorio, ordem)
    select new.id, m.documento, m.obrigatorio, m.ordem
      from public.checklist_sinistro_modelo m
     where m.tipo_sinistro_id = new.tipo_sinistro_id and m.ativo;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.apos_sinistro() from public, anon;
create trigger sinistros_apos after insert or update on public.sinistros
  for each row execute function seguranca.apos_sinistro();

create or replace function seguranca.marcar_autor_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_por := auth.uid();
  new.atualizado_em := now();
  return new;
end;
$$;
revoke all on function seguranca.marcar_autor_checklist() from public, anon;
create trigger sinistro_checklist_autor before update on public.sinistro_checklist
  for each row execute function seguranca.marcar_autor_checklist();

-- =====================================================================================
-- RLS
-- =====================================================================================
create or replace function seguranca.cliente_do_sinistro(p_sinistro uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cliente_id from public.sinistros where id = p_sinistro;
$$;
revoke all on function seguranca.cliente_do_sinistro(uuid) from public, anon;
grant execute on function seguranca.cliente_do_sinistro(uuid) to authenticated;

alter table public.tipos_sinistro enable row level security;
create policy "tipos_sinistro: usuários ativos leem" on public.tipos_sinistro
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "tipos_sinistro: usuários ativos inserem" on public.tipos_sinistro
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "tipos_sinistro: usuários ativos alteram" on public.tipos_sinistro
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "tipos_sinistro: admin exclui" on public.tipos_sinistro
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.checklist_sinistro_modelo enable row level security;
create policy "checklist_sinistro_modelo: usuários ativos leem" on public.checklist_sinistro_modelo
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "checklist_sinistro_modelo: usuários ativos inserem" on public.checklist_sinistro_modelo
  for insert to authenticated with check ((select seguranca.usuario_ativo()));
create policy "checklist_sinistro_modelo: usuários ativos alteram" on public.checklist_sinistro_modelo
  for update to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create policy "checklist_sinistro_modelo: usuários ativos excluem" on public.checklist_sinistro_modelo
  for delete to authenticated using ((select seguranca.usuario_ativo()));

alter table public.sinistros enable row level security;
create policy "sinistros: quem vê o cliente lê" on public.sinistros
  for select to authenticated using ((select seguranca.pode_ver_cliente(cliente_id)));
create policy "sinistros: quem edita o cliente insere" on public.sinistros
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "sinistros: quem edita o cliente altera" on public.sinistros
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(cliente_id)))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_da_apolice(apolice_id))));
create policy "sinistros: admin exclui" on public.sinistros
  for delete to authenticated using ((select seguranca.eh_admin()));

alter table public.sinistro_checklist enable row level security;
create policy "sinistro_checklist: quem vê o cliente lê" on public.sinistro_checklist
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_do_sinistro(sinistro_id))));
create policy "sinistro_checklist: quem edita o cliente insere" on public.sinistro_checklist
  for insert to authenticated with check ((select seguranca.pode_editar_cliente(seguranca.cliente_do_sinistro(sinistro_id))));
create policy "sinistro_checklist: quem edita o cliente altera" on public.sinistro_checklist
  for update to authenticated
  using ((select seguranca.pode_editar_cliente(seguranca.cliente_do_sinistro(sinistro_id))))
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_do_sinistro(sinistro_id))));
create policy "sinistro_checklist: quem edita o cliente exclui" on public.sinistro_checklist
  for delete to authenticated using ((select seguranca.pode_editar_cliente(seguranca.cliente_do_sinistro(sinistro_id))));

alter table public.sinistro_andamentos enable row level security;
create policy "sinistro_andamentos: quem vê o cliente lê" on public.sinistro_andamentos
  for select to authenticated using ((select seguranca.pode_ver_cliente(seguranca.cliente_do_sinistro(sinistro_id))));
create policy "sinistro_andamentos: quem edita o cliente registra" on public.sinistro_andamentos
  for insert to authenticated
  with check ((select seguranca.pode_editar_cliente(seguranca.cliente_do_sinistro(sinistro_id))) and usuario_id = (select auth.uid()));

do $$
declare
  t text;
begin
  foreach t in array array['tipos_sinistro', 'checklist_sinistro_modelo', 'sinistros'] loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function seguranca.registrar_auditoria()', t);
    execute format('create trigger %1$s_atualizado_em before update on public.%1$I for each row execute function seguranca.tocar_atualizado_em()', t);
  end loop;
end $$;
create trigger sinistro_checklist_auditoria after insert or update or delete on public.sinistro_checklist
  for each row execute function seguranca.registrar_auditoria();
create trigger sinistro_andamentos_auditoria after insert or update or delete on public.sinistro_andamentos
  for each row execute function seguranca.registrar_auditoria();

-- Último movimento do processo (edição, andamento ou checklist), para achar sinistro parado.
create or replace function seguranca.ultimo_movimento_sinistro(p_sinistro uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select atualizado_em from public.sinistros where id = p_sinistro),
    (select max(criado_em) from public.sinistro_andamentos where sinistro_id = p_sinistro),
    (select max(atualizado_em) from public.sinistro_checklist where sinistro_id = p_sinistro));
$$;
revoke all on function seguranca.ultimo_movimento_sinistro(uuid) from public, anon;
grant execute on function seguranca.ultimo_movimento_sinistro(uuid) to authenticated;

-- =====================================================================================
-- Consultas
-- =====================================================================================
create or replace function public.buscar_sinistros(
  p_etapa text default null,      -- uma etapa, 'abertos' ou 'concluidos'
  p_responsavel uuid default null,
  p_seguradora uuid default null,
  p_cliente uuid default null,
  p_apolice uuid default null,
  p_termo text default null
)
returns table (
  id uuid, cliente_id uuid, cliente_nome text, apolice_id uuid, numero_apolice text, seguradora text, ramo text,
  tipo text, etapa text, numero_sinistro text, data_ocorrencia date, responsavel_id uuid, responsavel text,
  docs_pendentes int, docs_total int, dias_parado int, valor_prejuizo numeric, valor_indenizado numeric,
  item text, criado_em timestamptz, concluido_em timestamptz
)
language sql
stable
set search_path = ''
as $$
  select s.id, c.id, c.nome, a.id, coalesce(a.numero_apolice, a.numero_proposta), sg.nome, r.nome, t.nome, s.etapa,
         s.numero_sinistro, s.data_ocorrencia, p.id, p.nome,
         (select count(*)::int from public.sinistro_checklist k where k.sinistro_id = s.id and k.status = 'pendente' and k.obrigatorio),
         (select count(*)::int from public.sinistro_checklist k where k.sinistro_id = s.id and k.status <> 'dispensado'),
         ((now() at time zone 'America/Sao_Paulo')::date - (seguranca.ultimo_movimento_sinistro(s.id) at time zone 'America/Sao_Paulo')::date),
         s.valor_prejuizo, s.valor_indenizado, i.descricao, s.criado_em, s.concluido_em
    from public.sinistros s
    join public.clientes c on c.id = s.cliente_id
    join public.apolices a on a.id = s.apolice_id
    join public.seguradoras sg on sg.id = a.seguradora_id
    join public.ramos r on r.id = a.ramo_id
    join public.perfis p on p.id = s.responsavel_id
    left join public.tipos_sinistro t on t.id = s.tipo_sinistro_id
    left join public.itens_apolice i on i.id = s.item_id
   where (p_etapa is null or s.etapa = p_etapa
          or (p_etapa = 'abertos' and s.etapa not in ('indenizado', 'negado', 'encerrado'))
          or (p_etapa = 'concluidos' and s.etapa in ('indenizado', 'negado', 'encerrado')))
     and (p_responsavel is null or s.responsavel_id = p_responsavel)
     and (p_seguradora is null or a.seguradora_id = p_seguradora)
     and (p_cliente is null or s.cliente_id = p_cliente)
     and (p_apolice is null or s.apolice_id = p_apolice)
     and (nullif(trim(coalesce(p_termo, '')), '') is null
          or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
          or lower(coalesce(s.numero_sinistro, '')) like '%' || lower(trim(p_termo)) || '%'
          or lower(coalesce(a.numero_apolice, '')) like '%' || lower(trim(p_termo)) || '%')
   order by (s.etapa in ('indenizado', 'negado', 'encerrado')), s.data_ocorrencia desc
   limit 1000;
$$;
revoke all on function public.buscar_sinistros(text, uuid, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.buscar_sinistros(text, uuid, uuid, uuid, uuid, text) to authenticated;

create or replace function public.indicadores_sinistros(p_ano int)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'abertos', (select count(*) from public.sinistros where etapa not in ('indenizado', 'negado', 'encerrado')),
    'parados', (select count(*) from public.sinistros where etapa not in ('indenizado', 'negado', 'encerrado')
                 and seguranca.ultimo_movimento_sinistro(id) < now() - interval '7 days'),
    'docs_pendentes', (select count(*) from public.sinistro_checklist k join public.sinistros s on s.id = k.sinistro_id
                        where s.etapa not in ('indenizado', 'negado', 'encerrado') and k.status = 'pendente' and k.obrigatorio),
    'abertos_ano', (select count(*) from public.sinistros where extract(year from data_ocorrencia) = p_ano),
    'indenizados_ano', (select count(*) from public.sinistros where etapa = 'indenizado' and extract(year from data_pagamento) = p_ano),
    'valor_indenizado_ano', (select coalesce(sum(valor_indenizado), 0) from public.sinistros
                              where etapa = 'indenizado' and extract(year from data_pagamento) = p_ano),
    'negados_ano', (select count(*) from public.sinistros where etapa = 'negado' and extract(year from concluido_em) = p_ano),
    'dias_medio', (select round(avg(extract(epoch from concluido_em - criado_em) / 86400)::numeric, 1)
                     from public.sinistros where etapa = 'indenizado' and extract(year from data_pagamento) = p_ano));
$$;
revoke all on function public.indicadores_sinistros(int) from public, anon;
grant execute on function public.indicadores_sinistros(int) to authenticated;

-- Rotina diária (06:10): sinistro sem andamento há 7 dias ou mais avisa o responsável (uma vez por semana).
create or replace function public.rotina_sinistros(p_hoje date default null)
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
  insert into public.rotinas_execucoes (rotina, detalhes) values ('sinistros', jsonb_build_object('dia', v_hoje))
  returning id into v_exec;
  for r in
    select s.id, s.responsavel_id, c.nome as cliente,
           v_hoje - (seguranca.ultimo_movimento_sinistro(s.id) at time zone 'America/Sao_Paulo')::date as dias
      from public.sinistros s join public.clientes c on c.id = s.cliente_id
     where s.etapa not in ('indenizado', 'negado', 'encerrado')
       and (seguranca.ultimo_movimento_sinistro(s.id) at time zone 'America/Sao_Paulo')::date <= v_hoje - 7
  loop
    if seguranca.notificar(r.responsavel_id, 'sinistro', format('Sinistro parado há %s dias', r.dias),
         format('%s — sem andamento desde %s.', r.cliente, to_char(v_hoje - r.dias, 'DD/MM/YYYY')),
         '/sinistros/' || r.id, format('sinistro:parado:%s:%s', r.id, to_char(v_hoje, 'IYYY-IW')), 'sinistro:parado', v_push) is not null then
      v_avisos := v_avisos + 1;
    end if;
  end loop;
  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = detalhes || jsonb_build_object('avisos', v_avisos)
   where id = v_exec;
  return jsonb_build_object('dia', v_hoje, 'avisos', v_avisos);
end;
$$;
revoke all on function public.rotina_sinistros(date) from public, anon;
grant execute on function public.rotina_sinistros(date) to authenticated;

-- Histórico do cliente passa a mostrar sinistros.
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
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices', 'oportunidades',
                       'operacoes_financeiras', 'tarefas', 'compromissos', 'sinistros')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela in ('renovacoes', 'parcelas', 'comissoes') and a.usuario_id is not null
          and seguranca.cliente_da_apolice((coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id')::uuid) = p_cliente_id)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

select cron.schedule('bussola-sinistros-diaria', '10 9 * * *', $$select public.rotina_sinistros()$$);
