-- Módulo 21 — Importação da planilha exportada do sistema da Uniforte.
-- A tela lê a planilha, mostra a conferência e manda os itens já resolvidos (ids de seguradora,
-- ramo, corretores) em blocos para public.importar_itens, que roda com a sessão do usuário (RLS vale).
-- Cada importação é um lote: o que ele criou fica em importacao_registros, para poder desfazer.
-- O arquivo em si não é guardado; só o resumo de cada linha (relatório).

alter table public.auditoria drop constraint if exists auditoria_origem_check;
alter table public.auditoria add constraint auditoria_origem_check
  check (origem in ('web', 'whatsapp', 'ia', 'sistema', 'email', 'importacao'));

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.perfis (id) on delete set null default auth.uid(),
  arquivo text not null check (length(trim(arquivo)) between 1 and 200),
  situacao text not null default 'em_andamento' check (situacao in ('em_andamento', 'concluida', 'falhou', 'desfeita')),
  opcoes jsonb not null default '{}'::jsonb,
  totais jsonb not null default '{}'::jsonb,
  relatorio jsonb not null default '[]'::jsonb, -- [{linha, cliente, numero, situacao, motivo}]
  erro text check (length(erro) <= 1000),
  criado_em timestamptz not null default now(),
  concluida_em timestamptz,
  desfeita_em timestamptz,
  desfeita_por uuid references public.perfis (id) on delete set null
);
create index importacoes_usuario_idx on public.importacoes (usuario_id);
create index importacoes_desfeita_por_idx on public.importacoes (desfeita_por);
create index importacoes_criado_em_idx on public.importacoes (criado_em desc);
comment on table public.importacoes is 'Lotes de importação de planilha (Configurações → Importação). O arquivo não é guardado.';

alter table public.importacoes enable row level security;
create policy "importacoes: usuários ativos leem" on public.importacoes
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "importacoes: usuário abre o próprio lote" on public.importacoes
  for insert to authenticated
  with check ((select seguranca.usuario_ativo()) and usuario_id = (select auth.uid()) and situacao = 'em_andamento');
create policy "importacoes: dono fecha o lote em andamento" on public.importacoes
  for update to authenticated
  using (usuario_id = (select auth.uid()) and situacao = 'em_andamento')
  with check (usuario_id = (select auth.uid()) and situacao in ('em_andamento', 'concluida', 'falhou'));
create trigger importacoes_auditoria after insert or update or delete on public.importacoes
  for each row execute function seguranca.registrar_auditoria();

-- O que cada lote criou (para desfazer). Clientes que já existiam e só tiveram campos vazios
-- preenchidos não entram aqui.
create table public.importacao_registros (
  importacao_id uuid not null references public.importacoes (id) on delete cascade,
  tabela text not null check (tabela in (
    'clientes', 'apolices', 'bens', 'operacoes_financeiras', 'instituicoes_financeiras', 'produtos_financeiros')),
  registro_id uuid not null,
  primary key (importacao_id, tabela, registro_id)
);
alter table public.importacao_registros enable row level security;
create policy "importacao_registros: usuários ativos leem" on public.importacao_registros
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "importacao_registros: dono do lote em andamento grava" on public.importacao_registros
  for insert to authenticated with check (exists (
    select 1 from public.importacoes i
     where i.id = importacao_id and i.usuario_id = (select auth.uid()) and i.situacao = 'em_andamento'));

-- "De-para": como um nome da planilha vira um cadastro da Bússola. Guardado para as próximas planilhas.
create table public.importacao_de_para (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('seguradora', 'ramo', 'corretor', 'instituicao')),
  origem text not null check (length(origem) between 1 and 200), -- nome normalizado (maiúsculas, sem acento)
  acao text not null check (acao in ('mapear', 'parceiro')),     -- parceiro: corretor sem usuário, parte vai para a Uniforte
  destino_id uuid,
  criado_por uuid references public.perfis (id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (tipo, origem),
  check ((acao = 'mapear') = (destino_id is not null)),
  check (acao <> 'parceiro' or tipo = 'corretor')
);
create index importacao_de_para_criado_por_idx on public.importacao_de_para (criado_por);
alter table public.importacao_de_para enable row level security;
create policy "importacao_de_para: usuários ativos leem" on public.importacao_de_para
  for select to authenticated using ((select seguranca.usuario_ativo()));
create policy "importacao_de_para: usuários ativos gravam" on public.importacao_de_para
  for all to authenticated using ((select seguranca.usuario_ativo())) with check ((select seguranca.usuario_ativo()));
create trigger importacao_de_para_auditoria after insert or update or delete on public.importacao_de_para
  for each row execute function seguranca.registrar_auditoria();
create trigger importacao_de_para_atualizado_em before update on public.importacao_de_para
  for each row execute function seguranca.tocar_atualizado_em();

-- De-para inicial (nomes vistos na primeira planilha). Só entra se o destino existir no ambiente.
insert into public.importacao_de_para (tipo, origem, acao, destino_id, criado_por)
select v.tipo, v.origem, 'mapear', d.id, null
  from (values
    ('seguradora', 'UNIMED PATRIMONIAIS', 'UNIMED'),
    ('seguradora', 'ZURICH MINAS BRASIL', 'ZURICH'),
    ('seguradora', 'YELUM LIBERTY', 'YELUM')
  ) v (tipo, origem, destino)
  join public.seguradoras d on upper(d.nome) = v.destino
on conflict do nothing;
insert into public.importacao_de_para (tipo, origem, acao, destino_id, criado_por)
select v.tipo, v.origem, 'mapear', d.id, null
  from (values
    ('ramo', 'AUTOMOVEL', 'auto'),
    ('ramo', 'RC PROFISSIONAL', 'rc profissional'),
    ('ramo', 'RISCOS DIVERSOS', 'riscos diversos'),
    ('ramo', 'PATRIMONIAL', 'residencial')
  ) v (tipo, origem, destino)
  join public.ramos d on lower(d.nome) = v.destino
on conflict do nothing;

-- =====================================================================================
-- Gravação de um bloco de itens (até ~50 linhas por chamada, por causa do tempo limite).
-- Cada item: {linha, tipo: apolice|consorcio, cliente{...}, apolice{...}|consorcio{...},
--             corretores[{corretor_id, percentual}], veiculo{descricao, placa}|null}
-- Opções: {vencidas_pagas: bool} — parcelas vencidas como pagas e comissões de meses passados como recebidas.
-- Devolve [{linha, situacao: importada|pulada, motivo, cliente: novo|existente}].
-- Qualquer erro aborta o bloco inteiro (a tela então desfaz o lote).
-- =====================================================================================
create or replace function public.importar_itens(p_importacao uuid, p_itens jsonb, p_opcoes jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mes date := date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date;
  v_pagas boolean := coalesce((p_opcoes ->> 'vencidas_pagas')::boolean, false);
  v_resultado jsonb := '[]'::jsonb;
  it jsonb; c jsonb; a jsonb; o jsonb;
  v_linha int; v_cliente uuid; v_cliente_novo boolean; v_id uuid; v_bem uuid; v_inst uuid; v_prod uuid;
  v_responsavel uuid; v_bem_tipo text;
begin
  if not exists (select 1 from public.importacoes
                  where id = p_importacao and usuario_id = (select auth.uid()) and situacao = 'em_andamento') then
    raise exception 'Importação não encontrada ou já encerrada.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'importacao', true);

  for it in select x from jsonb_array_elements(p_itens) x loop
    v_linha := (it ->> 'linha')::int;
    c := it -> 'cliente';
    v_cliente := null; v_cliente_novo := false;
    begin
      -- Cliente: pelo CPF/CNPJ; sem documento, pelo nome exato entre os sem documento.
      if nullif(c ->> 'documento', '') is not null then
        select id into v_cliente from public.clientes where documento = c ->> 'documento';
      else
        select id into v_cliente from public.clientes
         where documento is null and upper(nome) = upper(c ->> 'nome') limit 1;
      end if;

      v_responsavel := coalesce(((it -> 'corretores') -> 0 ->> 'corretor_id')::uuid, (select auth.uid()));
      if v_cliente is null then
        insert into public.clientes (tipo, nome, documento, data_nascimento, profissao, email, telefone, cep, logradouro,
                                     numero, complemento, bairro, cidade, uf, observacoes, corretor_responsavel_id, status)
        values (c ->> 'tipo', c ->> 'nome', nullif(c ->> 'documento', ''), (c ->> 'data_nascimento')::date,
                nullif(c ->> 'profissao', ''), nullif(c ->> 'email', ''), nullif(c ->> 'telefone', ''),
                nullif(c ->> 'cep', ''), nullif(c ->> 'logradouro', ''), nullif(c ->> 'numero', ''),
                nullif(c ->> 'complemento', ''), nullif(c ->> 'bairro', ''), nullif(c ->> 'cidade', ''),
                nullif(c ->> 'uf', ''), nullif(c ->> 'observacoes', ''), v_responsavel, 'ativo')
        returning id into v_cliente;
        v_cliente_novo := true;
        insert into public.importacao_registros values (p_importacao, 'clientes', v_cliente);
      else
        -- Só completa o que está vazio; nunca sobrescreve (o responsável fica: transferir carteira é do admin).
        update public.clientes set
          data_nascimento = coalesce(data_nascimento, (c ->> 'data_nascimento')::date),
          profissao = coalesce(profissao, nullif(c ->> 'profissao', '')),
          email = coalesce(email, nullif(c ->> 'email', '')),
          telefone = coalesce(telefone, nullif(c ->> 'telefone', '')),
          cep = coalesce(cep, nullif(c ->> 'cep', '')),
          logradouro = coalesce(logradouro, nullif(c ->> 'logradouro', '')),
          numero = coalesce(numero, nullif(c ->> 'numero', '')),
          complemento = coalesce(complemento, nullif(c ->> 'complemento', '')),
          bairro = coalesce(bairro, nullif(c ->> 'bairro', '')),
          cidade = coalesce(cidade, nullif(c ->> 'cidade', '')),
          uf = coalesce(uf, nullif(c ->> 'uf', ''))
         where id = v_cliente
           and ((data_nascimento is null and c ->> 'data_nascimento' is not null)
             or (profissao is null and nullif(c ->> 'profissao', '') is not null)
             or (email is null and nullif(c ->> 'email', '') is not null)
             or (telefone is null and nullif(c ->> 'telefone', '') is not null)
             or (cep is null and nullif(c ->> 'cep', '') is not null)
             or (logradouro is null and nullif(c ->> 'logradouro', '') is not null)
             or (numero is null and nullif(c ->> 'numero', '') is not null)
             or (complemento is null and nullif(c ->> 'complemento', '') is not null)
             or (bairro is null and nullif(c ->> 'bairro', '') is not null)
             or (cidade is null and nullif(c ->> 'cidade', '') is not null)
             or (uf is null and nullif(c ->> 'uf', '') is not null));
      end if;

      if it ->> 'tipo' = 'apolice' then
        a := it -> 'apolice';
        if exists (select 1 from public.apolices
                    where seguradora_id = (a ->> 'seguradora_id')::uuid
                      and upper(numero_apolice) = upper(a ->> 'numero_apolice')) then
          v_resultado := v_resultado || jsonb_build_object('linha', v_linha, 'situacao', 'pulada',
            'motivo', 'Apólice já cadastrada.', 'cliente', case when v_cliente_novo then 'novo' else 'existente' end);
          continue;
        end if;

        v_id := public.salvar_apolice(null, (a - 'seguradora_nome') || jsonb_build_object('cliente_id', v_cliente), it -> 'corretores');
        insert into public.importacao_registros values (p_importacao, 'apolices', v_id);

        if it -> 'veiculo' is not null and jsonb_typeof(it -> 'veiculo') = 'object' then
          v_bem := null;
          if nullif(it -> 'veiculo' ->> 'placa', '') is not null then
            select id into v_bem from public.bens where cliente_id = v_cliente and placa = it -> 'veiculo' ->> 'placa';
          end if;
          if v_bem is null then
            insert into public.bens (cliente_id, tipo, descricao, placa)
            values (v_cliente, 'veiculo', it -> 'veiculo' ->> 'descricao', nullif(it -> 'veiculo' ->> 'placa', ''))
            returning id into v_bem;
            insert into public.importacao_registros values (p_importacao, 'bens', v_bem);
          end if;
          insert into public.itens_apolice (apolice_id, bem_id, descricao)
          values (v_id, v_bem, it -> 'veiculo' ->> 'descricao');
        end if;

        if v_pagas then
          update public.parcelas set status = 'paga', data_pagamento = vencimento
           where apolice_id = v_id and vencimento < v_hoje and status in ('a_vencer', 'atrasada');
          update public.comissoes set valor_recebido = valor_corretora, data_recebimento = competencia
           where apolice_id = v_id and competencia < v_mes and status = 'prevista';
        end if;

      elsif it ->> 'tipo' = 'consorcio' then
        o := it -> 'consorcio';
        if exists (select 1 from public.operacoes_financeiras
                    where upper(numero_contrato) = upper(o ->> 'numero_contrato')) then
          v_resultado := v_resultado || jsonb_build_object('linha', v_linha, 'situacao', 'pulada',
            'motivo', 'Consórcio já cadastrado.', 'cliente', case when v_cliente_novo then 'novo' else 'existente' end);
          continue;
        end if;

        v_inst := nullif(o ->> 'instituicao_id', '')::uuid;
        if v_inst is null then
          select id into v_inst from public.instituicoes_financeiras where upper(nome) = upper(o ->> 'instituicao_nome') limit 1;
          if v_inst is null then
            insert into public.instituicoes_financeiras (nome, tipo)
            values (o ->> 'instituicao_nome', 'administradora_consorcio') returning id into v_inst;
            insert into public.importacao_registros values (p_importacao, 'instituicoes_financeiras', v_inst);
          end if;
        end if;

        v_prod := nullif(o ->> 'produto_id', '')::uuid;
        if v_prod is null then
          select id into v_prod from public.produtos_financeiros
           where instituicao_id = v_inst and upper(nome) = upper(o ->> 'produto_nome') limit 1;
        end if;
        if v_prod is null then
          v_bem_tipo := case when upper(o ->> 'produto_nome') ~ 'IMOV' then 'imovel'
                             when upper(o ->> 'produto_nome') ~ 'CAMINH|PESAD' then 'pesado'
                             when upper(o ->> 'produto_nome') ~ 'AUTO|VEIC|MOTO' then 'veiculo'
                             when upper(o ->> 'produto_nome') ~ 'SERVI' then 'servico'
                             else 'outro' end;
          insert into public.produtos_financeiros (instituicao_id, nome, modalidade, bem, base_comissao,
                                                   percentual_comissao, meses_comissao)
          values (v_inst, o ->> 'produto_nome', 'consorcio', v_bem_tipo, 'carta',
                  (o ->> 'percentual_comissao')::numeric, coalesce((o ->> 'meses_comissao')::int, 1))
          returning id into v_prod;
          insert into public.importacao_registros values (p_importacao, 'produtos_financeiros', v_prod);
        end if;

        v_id := public.salvar_operacao(null, jsonb_build_object(
          'cliente_id', v_cliente, 'produto_id', v_prod, 'etapa', 'contratada',
          'valor_carta', o -> 'valor_carta', 'prazo_meses', o -> 'prazo_meses',
          'numero_contrato', o ->> 'numero_contrato', 'data_contratacao', o ->> 'data_contratacao',
          'base_comissao', 'carta', 'percentual_comissao', o -> 'percentual_comissao',
          'meses_comissao', coalesce((o ->> 'meses_comissao')::int, 1),
          'percentual_parceiro', o -> 'percentual_parceiro', 'observacoes', o ->> 'observacoes'),
          it -> 'corretores');
        insert into public.importacao_registros values (p_importacao, 'operacoes_financeiras', v_id);

        if v_pagas then
          update public.comissoes_credito set valor_recebido = valor_corretora, data_recebimento = competencia
           where operacao_id = v_id and competencia < v_mes and status = 'prevista';
        end if;
      else
        raise exception 'Tipo de item inválido.';
      end if;

      v_resultado := v_resultado || jsonb_build_object('linha', v_linha, 'situacao', 'importada', 'motivo', null,
        'cliente', case when v_cliente_novo then 'novo' else 'existente' end);
    exception when others then
      raise exception 'Linha %: %', v_linha, sqlerrm using errcode = sqlstate;
    end;
  end loop;
  return v_resultado;
end;
$$;
revoke all on function public.importar_itens(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.importar_itens(uuid, jsonb, jsonb) to authenticated;

-- =====================================================================================
-- Desfazer um lote: só quem importou ou o admin, e só se nada do que foi criado mudou depois.
-- =====================================================================================
create or replace function public.desfazer_importacao_planilha(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_imp public.importacoes;
  v_limite timestamptz;
  v_ap uuid[]; v_op uuid[]; v_cli uuid[]; v_bens uuid[]; v_prod uuid[]; v_inst uuid[];
begin
  select * into v_imp from public.importacoes where id = p_id for update;
  if v_imp.id is null then raise exception 'Importação não encontrada.' using errcode = 'P0002'; end if;
  if not (seguranca.usuario_ativo() and (v_imp.usuario_id = auth.uid() or seguranca.eh_admin())) then
    raise exception 'Só quem fez a importação ou o administrador pode desfazer.' using errcode = '42501';
  end if;
  if v_imp.situacao = 'desfeita' then raise exception 'Esta importação já foi desfeita.' using errcode = '23514'; end if;
  perform set_config('app.origem', 'importacao', true);

  v_limite := coalesce(v_imp.concluida_em, now()) + interval '5 seconds';
  select coalesce(array_agg(registro_id) filter (where tabela = 'apolices'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'operacoes_financeiras'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'clientes'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'bens'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'produtos_financeiros'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'instituicoes_financeiras'), '{}')
    into v_ap, v_op, v_cli, v_bens, v_prod, v_inst
    from public.importacao_registros where importacao_id = p_id;

  if exists (select 1 from public.apolices where id = any (v_ap) and atualizado_em > v_limite)
     or exists (select 1 from public.parcelas where apolice_id = any (v_ap) and atualizado_em > v_limite)
     or exists (select 1 from public.comissoes where apolice_id = any (v_ap) and atualizado_em > v_limite)
     or exists (select 1 from public.endossos where apolice_id = any (v_ap))
     or exists (select 1 from public.sinistros where apolice_id = any (v_ap))
     or exists (select 1 from public.operacoes_financeiras where id = any (v_op) and atualizado_em > v_limite)
     or exists (select 1 from public.comissoes_credito where operacao_id = any (v_op) and atualizado_em > v_limite)
     or exists (select 1 from public.clientes where id = any (v_cli) and atualizado_em > v_limite)
     or exists (select 1 from public.apolices where cliente_id = any (v_cli) and not (id = any (v_ap)))
     or exists (select 1 from public.operacoes_financeiras where cliente_id = any (v_cli) and not (id = any (v_op)))
  then
    raise exception 'Algo desta importação já foi alterado ou usado depois (apólice, parcela, comissão, endosso, sinistro ou cliente). Ajuste à mão.'
      using errcode = '23514';
  end if;

  begin
    delete from public.operacoes_financeiras where id = any (v_op);
    delete from public.apolices where id = any (v_ap);
    delete from public.bens b where b.id = any (v_bens)
      and not exists (select 1 from public.itens_apolice i where i.bem_id = b.id);
    delete from public.produtos_financeiros p where p.id = any (v_prod)
      and not exists (select 1 from public.operacoes_financeiras o where o.produto_id = p.id);
    delete from public.instituicoes_financeiras f where f.id = any (v_inst)
      and not exists (select 1 from public.produtos_financeiros p where p.instituicao_id = f.id);
    delete from public.clientes where id = any (v_cli);
  exception when foreign_key_violation then
    raise exception 'Algum registro desta importação já está ligado a outro cadastro. Ajuste à mão.' using errcode = '23514';
  end;

  update public.importacoes set situacao = 'desfeita', desfeita_em = now(), desfeita_por = auth.uid() where id = p_id;
  return jsonb_build_object('apolices', cardinality(v_ap), 'consorcios', cardinality(v_op), 'clientes', cardinality(v_cli));
end;
$$;
revoke all on function public.desfazer_importacao_planilha(uuid) from public, anon;
grant execute on function public.desfazer_importacao_planilha(uuid) to authenticated;
