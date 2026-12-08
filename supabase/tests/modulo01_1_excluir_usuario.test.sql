-- Módulo 1.1 — excluir usuário: só admin, nunca a si mesmo, direto sem histórico, com histórico só
-- transferindo (divisões somadas quando o destino já participa), auditoria da exclusão.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000011a1', 'teste.ana11@exemplo.com', '{"nome":"Ana Admin"}'),
  ('00000000-0000-0000-0000-0000000011b1', 'teste.bruno11@exemplo.com', '{"nome":"Bruno Histórico"}'),
  ('00000000-0000-0000-0000-0000000011c1', 'teste.carla11@exemplo.com', '{"nome":"Carla Sem Histórico"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000011a1';
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000011b1', '00000000-0000-0000-0000-0000000011c1');

insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-0000000011c0', 'pf', 'Cliente do Bruno', 'ativo', '00000000-0000-0000-0000-0000000011b1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000011a1","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-0000000011c0',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos order by nome limit 1),
  'numero_apolice', 'EXC-0001', 'tipo', 'individual',
  'inicio_vigencia', current_date::text, 'fim_vigencia', (current_date + 365)::text,
  'premio_liquido', 1000, 'percentual_iof', 7.38, 'iof', 73.8, 'forma_pagamento', 'boleto', 'qtd_parcelas', 1,
  'percentual_comissao', 10, 'percentual_parceiro', 25),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000011b1","percentual":50},{"corretor_id":"00000000-0000-0000-0000-0000000011a1","percentual":25}]');

-- Corretor não exclui ninguém.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000011b1","role":"authenticated"}', true);
select throws_ok($$ select public.excluir_usuario('00000000-0000-0000-0000-0000000011c1') $$,
  '42501', null, 'Corretor não exclui usuário');
select throws_ok($$ select public.vinculos_usuario('00000000-0000-0000-0000-0000000011c1') $$,
  '42501', null, 'Corretor não consulta vínculos');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000011a1","role":"authenticated"}', true);
select throws_ok($$ select public.excluir_usuario('00000000-0000-0000-0000-0000000011a1') $$,
  '23514', 'Você não pode excluir a si mesmo.', 'Admin não exclui a si mesmo');

select is((public.vinculos_usuario('00000000-0000-0000-0000-0000000011b1') ->> 'apolices')::int, 1,
  'Vínculos mostram a apólice do Bruno');

-- Sem histórico: exclui direto.
select lives_ok($$ select public.excluir_usuario('00000000-0000-0000-0000-0000000011c1') $$, 'Sem histórico exclui direto');
select is((select count(*)::int from public.perfis where id = '00000000-0000-0000-0000-0000000011c1'), 0, 'Perfil some');

-- Com histórico: exige destino.
select throws_ok($$ select public.excluir_usuario('00000000-0000-0000-0000-0000000011b1') $$,
  '23514', 'Este usuário tem histórico. Escolha para quem transferir antes de excluir.', 'Com histórico exige destino');

select is(public.excluir_usuario('00000000-0000-0000-0000-0000000011b1', '00000000-0000-0000-0000-0000000011a1') ->> 'transferido_para',
  'Ana Admin', 'Transfere para a Ana e exclui');
select is((select percentual from public.apolice_corretores ac join public.apolices a on a.id = ac.apolice_id
            where a.numero_apolice = 'EXC-0001' and ac.corretor_id = '00000000-0000-0000-0000-0000000011a1'), 75.00::numeric,
  'Divisão da apólice somada no destino (25% + 50%)');
select is((select count(*)::int from public.apolice_corretores ac join public.apolices a on a.id = ac.apolice_id
            where a.numero_apolice = 'EXC-0001'), 1, 'Só uma linha de divisão sobra');
select is((select corretor_responsavel_id from public.clientes where id = '10000000-0000-0000-0000-0000000011c0'),
  '00000000-0000-0000-0000-0000000011a1'::uuid, 'Carteira de clientes vai para o destino');

reset role;
select is((select dados_antes ->> 'nome' from public.auditoria
            where acao = 'exclusao_usuario' and registro_id = '00000000-0000-0000-0000-0000000011b1'),
  'Bruno Histórico', 'Auditoria registra a exclusão com o nome');

select * from finish();
rollback;
