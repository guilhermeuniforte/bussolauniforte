-- Módulo 7 — renovações e notificações: prazo por ramo, rotina que cria no dia certo e não duplica,
-- vários responsáveis, avisos por marco, RLS das notificações, preferências e envio.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a7', 'teste.admin7@exemplo.com', '{"nome":"Admin Sete"}'),
  ('00000000-0000-0000-0000-0000000000b7', 'teste.bruno7@exemplo.com', '{"nome":"Bruno Sete"}'),
  ('00000000-0000-0000-0000-0000000000c7', 'teste.carla7@exemplo.com', '{"nome":"Carla Sete"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a7';
update public.perfis set papel = 'corretor', ativo = true where id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000c7');

select is((select dias_renovacao from public.ramos where nome ilike 'auto'), 45, 'Auto: renovação começa 45 dias antes');
select is((select dias_renovacao from public.ramos where nome ilike 'rctr-c'), 60, 'Transporte (RCTR-C): 60 dias');
select is((select dias_renovacao from public.ramos where nome ilike 'frota'), 60, 'Frota: 60 dias');

insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000007', 'pj', 'Cliente Renovação');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b7","role":"authenticated"}', true);

-- Apólice Auto vencendo em 40 dias, com dois corretores (Bruno 50%, Carla 10%) e Uniforte 40%.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000007',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'R7-40', 'tipo', 'individual',
  'inicio_vigencia', current_date - 325, 'fim_vigencia', current_date + 40,
  'premio_liquido', 1000, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b7","percentual":50},{"corretor_id":"00000000-0000-0000-0000-0000000000c7","percentual":10}]');
-- Auto vencendo em 50 dias: ainda fora do prazo.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000007',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'R7-50', 'tipo', 'individual',
  'inicio_vigencia', current_date - 315, 'fim_vigencia', current_date + 50,
  'premio_liquido', 500, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b7","percentual":60}]');
-- RCTR-C vencendo em 55 dias: dentro do prazo de 60.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000007',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'rctr-c'),
  'numero_apolice', 'R7-55', 'tipo', 'aberta_averbavel',
  'inicio_vigencia', current_date - 310, 'fim_vigencia', current_date + 55,
  'premio_liquido', 800, 'percentual_comissao', 15, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b7","percentual":60}]');

select throws_ok($$ select public.rotina_renovacoes() $$, '42501', null, 'Corretor não roda a rotina manualmente');

reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$ select public.rotina_renovacoes(current_date) $$, 'Rotina diária roda');

select is((select count(*)::int from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = 'R7-40'), 1,
  'Apólice vencendo em 40 dias ganha a renovação');
select is((select count(*)::int from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = 'R7-50'), 0,
  'Apólice Auto vencendo em 50 dias ainda não entra');
select is((select count(*)::int from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = 'R7-55'), 1,
  'Transporte vencendo em 55 dias entra (prazo de 60)');
select results_eq(
  $$ select p.nome from public.renovacao_responsaveis rr join public.perfis p on p.id = rr.corretor_id
      join public.renovacoes r on r.id = rr.renovacao_id join public.apolices a on a.id = r.apolice_id
     where a.numero_apolice = 'R7-40' order by p.nome $$,
  $$ values ('Bruno Sete'::text), ('Carla Sete') $$,
  'Todos os corretores da apólice viram responsáveis');
select results_eq(
  $$ select n.titulo, count(*)::int from public.notificacoes n
      where n.usuario_id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000c7')
        and n.link = '/renovacoes/' || (select r.id from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = 'R7-40')
      group by n.titulo $$,
  $$ values ('Renovação vence em 40 dias'::text, 2) $$,
  'Cada responsável recebe um aviso, só com o mínimo no título');

select lives_ok($$ select public.rotina_renovacoes(current_date) $$, 'Rotina roda de novo no mesmo dia');
select is((select count(*)::int from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice like 'R7-%'), 2,
  'Rodar duas vezes não duplica renovações');
select is((select count(*)::int from public.notificacoes where usuario_id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000c7')), 3,
  'Nem os avisos (Bruno: R7-40 e R7-55; Carla: R7-40)');

select public.rotina_renovacoes(current_date + 10);
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c7'), 2,
  'Dez dias depois (30 dias para vencer) chega o aviso do marco seguinte');

-- RLS das notificações
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c7","role":"authenticated"}', true);
select is((select count(*)::int from public.notificacoes where usuario_id <> '00000000-0000-0000-0000-0000000000c7'), 0,
  'Cada um só vê as próprias notificações');
select throws_ok($$ update public.notificacoes set titulo = 'x' $$, '42501', null, 'Não dá para mudar o texto do aviso');
select is(public.marcar_notificacoes_lidas(null), 2, 'Marca todas como lidas');
select throws_ok($$ select public.push_preparar() $$, '42501', null, 'Usuário não monta o envio (só o servidor)');
select throws_ok(
  $$ update public.renovacoes set etapa = 'perdida'
      where apolice_id = (select id from public.apolices where numero_apolice = 'R7-55') $$,
  '23514', null, 'Renovação perdida exige o motivo');

-- Nova apólice ligada à anterior: a renovação passa a "renovada".
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b7","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000007',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'R7-NOVA', 'tipo', 'individual',
  'inicio_vigencia', current_date + 40, 'fim_vigencia', current_date + 405,
  'premio_liquido', 1100, 'percentual_comissao', 20, 'percentual_parceiro', 40,
  'apolice_anterior_id', (select id from public.apolices where numero_apolice = 'R7-40')),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b7","percentual":60}]');
select results_eq(
  $$ select r.etapa, r.nova_apolice_id = (select id from public.apolices where numero_apolice = 'R7-NOVA')
       from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = 'R7-40' $$,
  $$ values ('renovada'::text, true) $$,
  'Salvar a nova apólice marca a renovação como renovada e liga as duas');

-- Preferências e envio: Bruno desligou renovações; Carla tem aparelho e recebe.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.preferencias_notificacao (usuario_id, tipos_desligados)
values ('00000000-0000-0000-0000-0000000000b7', '{renovacao}');
insert into public.push_inscricoes (usuario_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000000b7', 'https://push.exemplo.com/b7', 'x', 'y'),
  ('00000000-0000-0000-0000-0000000000c7', 'https://push.exemplo.com/c7', 'x', 'y');
update public.notificacoes set enviar_push_apos = now() - interval '1 minute'
 where usuario_id in ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000c7');
create temp table envio on commit drop as select public.push_preparar() as j;
select is(
  (select count(*)::int from envio, jsonb_array_elements(j -> 'mensagens') m where m ->> 'usuario_id' = '00000000-0000-0000-0000-0000000000b7'), 0,
  'Quem desligou as notificações de renovação não recebe');
select is(
  (select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000b7' and push_status = 'ignorada'), 5,
  'Os avisos dele ficam só no sino (R7-50 entrou no prazo dez dias depois)');
select ok(
  (select count(*) from envio, jsonb_array_elements(j -> 'mensagens') m
    where m ->> 'usuario_id' = '00000000-0000-0000-0000-0000000000c7' and m ->> 'titulo' not like '%Cliente%') >= 1,
  'Carla recebe no aparelho, sem o nome do cliente no texto');

-- Usuário desativado deixa de receber avisos novos.
update public.perfis set ativo = false where id = '00000000-0000-0000-0000-0000000000c7';
select public.rotina_renovacoes(current_date + 50);
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c7'), 2,
  'Desativado não recebe novos avisos');

select * from finish();
rollback;
