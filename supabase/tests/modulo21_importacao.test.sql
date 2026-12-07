-- Módulo 21 — importação de planilha: lote, cliente novo/existente, apólice e consórcio, vencidas pagas,
-- apólice repetida pulada, erro com o número da linha, permissões e desfazer.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'teste.bruno21@exemplo.com', '{"nome":"Bruno Vinte e Um"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'teste.carla21@exemplo.com', '{"nome":"Carla Vinte e Um"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1');
insert into public.clientes (id, tipo, nome, documento, email, status) values
  ('10000000-0000-0000-0000-000000000021', 'pf', 'Cliente Antigo', '11122233344', 'antigo@exemplo.com', 'ativo');

create temp table ctx as
select (select id from public.seguradoras order by nome limit 1) as seg,
       (select id from public.ramos order by nome limit 1) as ramo;
grant select on ctx to authenticated;

create or replace function pg_temp.item(p_linha int, p_doc text, p_nome text, p_numero text, p_email text default null)
returns jsonb language sql as $$
  select jsonb_build_object(
    'linha', p_linha, 'tipo', 'apolice',
    'cliente', jsonb_build_object('tipo', 'pf', 'nome', p_nome, 'documento', p_doc, 'email', p_email, 'cep', '34710-220', 'uf', 'MG'),
    'apolice', jsonb_build_object('seguradora_id', (select seg from ctx), 'ramo_id', (select ramo from ctx),
      'numero_apolice', p_numero, 'tipo', 'individual',
      'inicio_vigencia', (current_date - 100)::text, 'fim_vigencia', (current_date + 265)::text,
      'premio_liquido', 1200, 'percentual_iof', 7.38, 'iof', 88.56, 'forma_pagamento', 'boleto', 'qtd_parcelas', 12,
      'percentual_comissao', 10, 'percentual_parceiro', 50),
    'corretores', jsonb_build_array(jsonb_build_object('corretor_id', '00000000-0000-0000-0000-0000000000b1', 'percentual', 50)),
    'veiculo', jsonb_build_object('descricao', 'HONDA XRE 300', 'placa', 'ABC1D23'))
$$;
grant execute on function pg_temp.item(int, text, text, text, text) to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

insert into public.importacoes (id, arquivo) values ('30000000-0000-0000-0000-000000000021', 'teste.xlsx');
select is((select usuario_id from public.importacoes where id = '30000000-0000-0000-0000-000000000021'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'Lote aberto em nome do usuário');

-- Apólice de cliente novo + consórcio do mesmo cliente + apólice de cliente que já existe.
select is(jsonb_array_length(public.importar_itens('30000000-0000-0000-0000-000000000021', jsonb_build_array(
    pg_temp.item(2, '99988877766', 'Cliente Novo Vinte e Um', 'IMP-0001', 'novo@exemplo.com'),
    jsonb_build_object('linha', 3, 'tipo', 'consorcio',
      'cliente', jsonb_build_object('tipo', 'pf', 'nome', 'Cliente Novo Vinte e Um', 'documento', '99988877766'),
      'consorcio', jsonb_build_object('numero_contrato', 'CONS-0001', 'instituicao_nome', 'Administradora Importada',
        'produto_nome', 'CONSORCIO AUTOMOVEL', 'valor_carta', 50000, 'prazo_meses', 80,
        'data_contratacao', (current_date - 100)::text, 'percentual_comissao', 3.99, 'meses_comissao', 7,
        'percentual_parceiro', 70),
      'corretores', jsonb_build_array(jsonb_build_object('corretor_id', '00000000-0000-0000-0000-0000000000b1', 'percentual', 30))),
    pg_temp.item(4, '11122233344', 'Cliente Antigo', 'IMP-0002', 'outro@exemplo.com')
  ), '{"vencidas_pagas": true}')), 3, 'Bloco devolve uma linha de resultado por item');

select is((select count(*)::int from public.clientes where documento = '99988877766'), 1, 'Cliente novo criado uma vez só');
select is((select email from public.clientes where documento = '11122233344'), 'antigo@exemplo.com',
  'Cliente existente: e-mail não é sobrescrito');
select is((select cep from public.clientes where documento = '11122233344'), '34710-220',
  'Cliente existente: campo vazio é preenchido');
select is((select count(*)::int from public.itens_apolice i join public.apolices a on a.id = i.apolice_id
            where a.numero_apolice = 'IMP-0001' and i.bem_id is not null), 1, 'Veículo vira bem e item da apólice');
select is((select count(*)::int from public.parcelas p join public.apolices a on a.id = p.apolice_id
            where a.numero_apolice = 'IMP-0001' and p.vencimento < current_date and p.status <> 'paga'), 0,
  'Parcelas vencidas ficam pagas');
select is((select sum(valor_bruto) from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id
            where o.numero_contrato = 'CONS-0001'), 1995.00::numeric, 'Consórcio: comissão de 3,99% sobre a carta');
select is((select count(*)::int from public.importacao_registros where importacao_id = '30000000-0000-0000-0000-000000000021'), 8,
  'Lote registra o que criou (cliente, 2 apólices, 2 bens e consórcio com instituição e produto)');

-- Repetida é pulada.
select is(public.importar_itens('30000000-0000-0000-0000-000000000021',
    jsonb_build_array(pg_temp.item(5, '99988877766', 'Cliente Novo Vinte e Um', 'imp-0001')), '{}') -> 0 ->> 'situacao',
  'pulada', 'Apólice com o mesmo número na mesma seguradora é pulada');

-- Erro mostra a linha.
select throws_ok($$ select public.importar_itens('30000000-0000-0000-0000-000000000021',
    jsonb_build_array(pg_temp.item(9, '12312312312', 'Cliente Erro', 'IMP-0009') #- '{corretores}'), '{}') $$,
  '23514', 'Linha 9: Informe ao menos um corretor.', 'Erro devolve o número da linha da planilha');

update public.importacoes set situacao = 'concluida', concluida_em = now() where id = '30000000-0000-0000-0000-000000000021';

-- Carla não usa nem desfaz o lote do Bruno.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok($$ select public.importar_itens('30000000-0000-0000-0000-000000000021', '[]', '{}') $$,
  '42501', null, 'Outro usuário não grava no lote');
select throws_ok($$ select public.desfazer_importacao_planilha('30000000-0000-0000-0000-000000000021') $$,
  '42501', null, 'Só quem importou (ou o admin) desfaz');

-- Bruno desfaz.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is(public.desfazer_importacao_planilha('30000000-0000-0000-0000-000000000021') ->> 'apolices', '2', 'Desfazer remove as apólices do lote');
select is((select count(*)::int from public.clientes where documento in ('99988877766')) +
          (select count(*)::int from public.operacoes_financeiras where numero_contrato = 'CONS-0001'), 0,
  'Cliente criado e consórcio saem; cliente antigo fica');
select is((select situacao from public.importacoes where id = '30000000-0000-0000-0000-000000000021'), 'desfeita',
  'Lote marcado como desfeito');

select * from finish();
rollback;
