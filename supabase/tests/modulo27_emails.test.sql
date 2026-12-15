-- Módulo 27 — E-mails automáticos: lembrete entra na fila só com o id, particular leva os
-- participantes (D172), agenda do dia por pessoa e funções só da rotina.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000027a1', 'teste.ana27@exemplo.com', '{"nome":"Ana Vinte e Sete"}'),
  ('00000000-0000-0000-0000-0000000027a2', 'teste.bia27@exemplo.com', '{"nome":"Bia Vinte e Sete"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000027a1', '00000000-0000-0000-0000-0000000027a2');

insert into public.compromissos (id, dono_id, titulo, inicio, fim, privado, tipo, lembrete_minutos) values
  ('30000000-0000-0000-0000-0000000027c1', '00000000-0000-0000-0000-0000000027a1', 'Reunião 27',
   now() + interval '10 minutes', now() + interval '70 minutes', false, 'reuniao', 15),
  ('30000000-0000-0000-0000-0000000027c2', '00000000-0000-0000-0000-0000000027a1', 'Particular 27',
   now() + interval '3 hours', now() + interval '4 hours', true, 'pessoal', 15);
insert into public.compromisso_participantes (compromisso_id, usuario_id) values
  ('30000000-0000-0000-0000-0000000027c1', '00000000-0000-0000-0000-0000000027a2'),
  ('30000000-0000-0000-0000-0000000027c2', '00000000-0000-0000-0000-0000000027a2');

select public.rotina_lembretes_agenda();
select is((select count(*)::int from public.emails_saida where compromisso_id = '30000000-0000-0000-0000-0000000027c1'), 1,
  'Lembrete vencido entra na fila de e-mails');
select is((select count(*)::int from public.emails_saida where compromisso_id = '30000000-0000-0000-0000-0000000027c2'), 0,
  'Lembrete que ainda não venceu não entra');

set local role service_role;
select is(jsonb_array_length(public.emails_compromisso('30000000-0000-0000-0000-0000000027c1') -> 'participantes'), 1,
  'Compromisso normal leva os participantes');
select is(jsonb_array_length(public.emails_compromisso('30000000-0000-0000-0000-0000000027c2') -> 'participantes'), 1,
  'Particular também leva os participantes (D172)');
select is((select count(*)::int from public.emails_agenda_dia('00000000-0000-0000-0000-0000000027a2', (now() at time zone 'America/Sao_Paulo')::date)
            where titulo like 'Reunião 27'), 1, 'Participante vê o compromisso na agenda do dia');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000027a1","role":"authenticated"}', true);
select is((select count(*)::int from public.emails_saida), 0, 'Corretor não lê o registro de e-mails');
select throws_ok($$ select public.emails_compromisso('30000000-0000-0000-0000-0000000027c1') $$, '42501', null,
  'Usuário não usa as funções dos e-mails');
select throws_ok($$ select public.rotina_emails('resumo_diario') $$, '42501', null,
  'Só o administrador roda a rotina à mão');
reset role;

select * from finish();
rollback;
