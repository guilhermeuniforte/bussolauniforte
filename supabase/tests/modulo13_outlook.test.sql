-- Módulo 13 — Outlook: token no Vault (só rotinas do sistema leem), cada um vê só a própria conexão,
-- fila de compromissos a enviar, eventos recebidos do Outlook (criar, atualizar, cancelar, mudança
-- local vence), exclusão e troca de dono levam o evento embora do Outlook do dono antigo.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(15);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b4', 'teste.bruno13@exemplo.com', '{"nome":"Bruno Treze"}'),
  ('00000000-0000-0000-0000-0000000000c4', 'teste.carla13@exemplo.com', '{"nome":"Carla Treze"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000c4');

-- Rotina do sistema (service_role) guarda a conexão: o token vai para o Vault.
set local role service_role;
select public.outlook_salvar_conexao('00000000-0000-0000-0000-0000000000b4', 'bruno@uniforte.com.br', 'token-secreto-1');
select is(public.outlook_token('00000000-0000-0000-0000-0000000000b4'), 'token-secreto-1', 'Token guardado e lido pela rotina do sistema');
select public.outlook_trocar_token('00000000-0000-0000-0000-0000000000b4', 'token-secreto-2');
select is(public.outlook_token('00000000-0000-0000-0000-0000000000b4'), 'token-secreto-2', 'Token renovado substitui o anterior');
reset role;

-- Usuário comum: não lê o token e só vê a própria conexão.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}', true);
select throws_ok($$ select public.outlook_token('00000000-0000-0000-0000-0000000000b4') $$, '42501', null,
  'Usuário não consegue ler o token de ninguém');
select is((select count(*)::int from public.integracoes_outlook), 0, 'Carla não vê a conexão do Bruno');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}', true);
select is((select email from public.integracoes_outlook), 'bruno@uniforte.com.br', 'Bruno vê a própria conexão');

-- Compromisso novo do Bruno entra na fila de envio; depois de marcado, sai.
insert into public.compromissos (id, dono_id, titulo, inicio, fim) values
  ('c1300000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b4', 'Visita',
   now() + interval '1 day', now() + interval '1 day 1 hour');
reset role;
set local role service_role;
select ok(exists(select 1 from public.outlook_pendentes('00000000-0000-0000-0000-0000000000b4')
                  where id = 'c1300000-0000-0000-0000-000000000001'), 'Compromisso novo vai para a fila de envio');
select public.outlook_marcar('c1300000-0000-0000-0000-000000000001', 'EVT-1', now());
select ok(not exists(select 1 from public.outlook_pendentes('00000000-0000-0000-0000-0000000000b4')),
  'Depois de enviado, sai da fila');

-- Evento novo vindo do Outlook vira compromisso; repetido sem mudança é ignorado.
select is(public.outlook_aplicar_evento('00000000-0000-0000-0000-0000000000b4', jsonb_build_object(
  'id_externo', 'EVT-OUT', 'titulo', 'Almoço', 'inicio', now() + interval '2 days', 'fim', now() + interval '2 days 1 hour',
  'dia_inteiro', false, 'privado', true, 'tipo', 'evento', 'cancelado', false, 'modificado_em', '2026-12-01T10:00:00Z')),
  'criado', 'Evento do Outlook vira compromisso');
select results_eq($$ select origem, privado from public.compromissos where id_externo = 'EVT-OUT' $$,
  $$ values ('outlook'::text, true) $$, 'Compromisso recebido guarda a origem e o sigilo');
select is(public.outlook_aplicar_evento('00000000-0000-0000-0000-0000000000b4', jsonb_build_object(
  'id_externo', 'EVT-OUT', 'titulo', 'Almoço', 'inicio', now() + interval '2 days', 'fim', now() + interval '2 days 1 hour',
  'dia_inteiro', false, 'privado', true, 'cancelado', false, 'modificado_em', '2026-12-01T10:00:00Z')),
  'sem_mudanca', 'Evento sem mudança no Outlook não mexe em nada');

-- Lembrete marcado no Outlook vem junto; atualização sem a informação mantém o lembrete.
select public.outlook_aplicar_evento('00000000-0000-0000-0000-0000000000b4', jsonb_build_object(
  'id_externo', 'EVT-LEM', 'titulo', 'Reunião', 'inicio', now() + interval '3 days', 'fim', now() + interval '3 days 1 hour',
  'dia_inteiro', false, 'privado', false, 'tipo', 'reuniao', 'cancelado', false, 'lembrete_minutos', 15,
  'modificado_em', '2026-12-01T10:00:00Z'));
select results_eq($$ select lembrete_minutos, lembrete_em = inicio - interval '15 minutes' from public.compromissos where id_externo = 'EVT-LEM' $$,
  $$ values (15, true) $$, 'Lembrete do Outlook vira lembrete do compromisso');
select public.outlook_aplicar_evento('00000000-0000-0000-0000-0000000000b4', jsonb_build_object(
  'id_externo', 'EVT-LEM', 'titulo', 'Reunião (nova sala)', 'inicio', now() + interval '3 days', 'fim', now() + interval '3 days 1 hour',
  'dia_inteiro', false, 'privado', false, 'cancelado', false, 'modificado_em', '2026-12-02T10:00:00Z'));
select is((select lembrete_minutos from public.compromissos where id_externo = 'EVT-LEM'), 15,
  'Atualização sem informação de lembrete mantém o lembrete');

-- Apagado no Outlook: o compromisso é cancelado (não some).
select is(public.outlook_aplicar_evento('00000000-0000-0000-0000-0000000000b4',
  '{"id_externo":"EVT-1","removido":true}'::jsonb), 'cancelado', 'Evento apagado no Outlook cancela o compromisso');
reset role;

-- Troca de dono: o evento sai do Outlook do Bruno; exclusão também entra na fila.
update public.compromissos set dono_id = '00000000-0000-0000-0000-0000000000c4'
 where id = 'c1300000-0000-0000-0000-000000000001';
select results_eq($$ select id_externo, outlook_sincronizado_em from public.compromissos
                     where id = 'c1300000-0000-0000-0000-000000000001' $$,
  $$ values (null::text, null::timestamptz) $$, 'Ao trocar de dono, o vínculo com o Outlook antigo é desfeito');
delete from public.compromissos where id_externo = 'EVT-OUT';
select results_eq($$ select id_externo from public.outlook_exclusoes
                     where usuario_id = '00000000-0000-0000-0000-0000000000b4' order by id $$,
  $$ values ('EVT-1'::text), ('EVT-OUT') $$, 'Troca de dono e exclusão apagam o evento no Outlook do Bruno');

select * from finish();
rollback;
