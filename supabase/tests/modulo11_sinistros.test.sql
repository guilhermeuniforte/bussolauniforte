-- Módulo 11 — sinistros: checklist copiado do tipo, cliente vindo da apólice, etapas e andamentos,
-- negativa com motivo, indicadores, sinistro parado e RLS.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b8', 'teste.bruno11@exemplo.com', '{"nome":"Bruno Onze"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000000b8';
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000011', 'pj', 'Transportes Onze', 'ativo', '00000000-0000-0000-0000-0000000000b8');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}', true);

select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000011',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos order by nome limit 1),
  'numero_apolice', 'S11-1', 'tipo', 'individual', 'inicio_vigencia', current_date - 30, 'fim_vigencia', current_date + 335,
  'premio_liquido', 5000, 'percentual_comissao', 15, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b8","percentual":60}]');

select ok((select count(*) from public.tipos_sinistro) >= 11, 'Tipos de sinistro padrão cadastrados');
select ok((select count(*) from public.checklist_sinistro_modelo m join public.tipos_sinistro t on t.id = m.tipo_sinistro_id
            where t.nome = 'Transporte de carga') >= 10, 'Transporte de carga tem checklist padrão completo');

insert into public.sinistros (id, apolice_id, tipo_sinistro_id, responsavel_id, data_ocorrencia, valor_prejuizo)
values ('e0000000-0000-0000-0000-000000000011', (select id from public.apolices where numero_apolice = 'S11-1'),
        (select id from public.tipos_sinistro where nome = 'Transporte de carga'), '00000000-0000-0000-0000-0000000000b8',
        current_date - 2, 80000);
select is((select cliente_id from public.sinistros where id = 'e0000000-0000-0000-0000-000000000011'),
  '10000000-0000-0000-0000-000000000011'::uuid, 'Cliente vem da apólice');
select is((select count(*)::int from public.sinistro_checklist where sinistro_id = 'e0000000-0000-0000-0000-000000000011'),
  (select count(*)::int from public.checklist_sinistro_modelo m join public.tipos_sinistro t on t.id = m.tipo_sinistro_id
    where t.nome = 'Transporte de carga' and m.ativo), 'Checklist copiado do tipo ao abrir');
select is((select texto from public.sinistro_andamentos where sinistro_id = 'e0000000-0000-0000-0000-000000000011'),
  'Sinistro registrado.', 'Abertura registrada no andamento');

-- Mudar o modelo não altera sinistros já abertos.
update public.checklist_sinistro_modelo set documento = 'CT-e (DACTE)' where documento = 'CT-e';
select is((select count(*)::int from public.sinistro_checklist where sinistro_id = 'e0000000-0000-0000-0000-000000000011' and documento = 'CT-e'), 1,
  'Editar o modelo não mexe no checklist dos sinistros já abertos');

update public.sinistros set etapa = 'aberto', numero_sinistro = '123/2026' where id = 'e0000000-0000-0000-0000-000000000011';
select is((select data_aviso_seguradora from public.sinistros where id = 'e0000000-0000-0000-0000-000000000011'), current_date,
  'Abrir na seguradora grava a data do aviso');
select throws_ok($$ update public.sinistros set etapa = 'negado' where id = 'e0000000-0000-0000-0000-000000000011' $$, '23514', null,
  'Negativa exige motivo');
update public.sinistros set etapa = 'indenizado', valor_indenizado = 75000 where id = 'e0000000-0000-0000-0000-000000000011';
select results_eq($$ select etapa, data_pagamento, concluido_em is not null from public.sinistros where id = 'e0000000-0000-0000-0000-000000000011' $$,
  $$ values ('indenizado'::text, current_date, true) $$, 'Indenizado fecha o processo com a data do pagamento');
select is((select count(*)::int from public.sinistro_andamentos where sinistro_id = 'e0000000-0000-0000-0000-000000000011' and etapa is not null), 3,
  'Cada mudança de etapa entra no andamento');
select is(((public.indicadores_sinistros(extract(year from current_date)::int)) ->> 'valor_indenizado_ano')::numeric, 75000.00::numeric,
  'Indicadores somam o valor indenizado no ano');

-- Sinistro parado há 7 dias avisa o responsável.
update public.sinistros set etapa = 'regulacao' where id = 'e0000000-0000-0000-0000-000000000011';
reset role;
select set_config('request.jwt.claims', '', true);
select public.rotina_sinistros(current_date + 8);
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000b8' and tipo = 'sinistro'), 1,
  'Sinistro sem andamento há 7 dias avisa o responsável');

select * from finish();
rollback;
