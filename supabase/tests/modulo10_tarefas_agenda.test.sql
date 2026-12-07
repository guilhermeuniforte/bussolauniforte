-- Módulo 10 — tarefas (atribuição, conclusão, recorrência) e agenda (privacidade, "Ocupado", lembretes, auditoria).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'teste.admin10@exemplo.com', '{"nome":"Admin Dez"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'teste.bruno10@exemplo.com', '{"nome":"Bruno Dez"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'teste.carla10@exemplo.com', '{"nome":"Carla Dez"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a1';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

-- Tarefa atribuída a outra pessoa gera aviso para ela.
insert into public.tarefas (id, titulo, responsavel_id, prazo, recorrencia)
values ('a0000000-0000-0000-0000-000000000001', 'Ligar para o cliente', '00000000-0000-0000-0000-0000000000c1', '2026-12-10', 'semanal');
reset role;
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c1' and tipo = 'tarefa'), 1,
  'Tarefa atribuída a outra pessoa avisa o responsável');
set local role authenticated;

-- Concluir tarefa recorrente cria a próxima.
update public.tarefas set status = 'concluida' where id = 'a0000000-0000-0000-0000-000000000001';
select results_eq($$ select status, prazo from public.tarefas where serie_id = 'a0000000-0000-0000-0000-000000000001' order by prazo $$,
  $$ values ('concluida'::text, '2026-12-10'::date), ('aberta', '2026-12-17') $$, 'Concluir tarefa semanal cria a da semana seguinte');
select is((select concluida_por from public.tarefas where id = 'a0000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'Registra quem concluiu');
update public.tarefas set status = 'aberta' where id = 'a0000000-0000-0000-0000-000000000001';
update public.tarefas set status = 'concluida' where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.tarefas where serie_id = 'a0000000-0000-0000-0000-000000000001'), 2,
  'Reabrir e concluir de novo não duplica a próxima');

-- Agenda: compromisso pessoal é privado e não leva cliente.
insert into public.compromissos (id, titulo, tipo, inicio, fim, lembrete_minutos) values
  ('c0000000-0000-0000-0000-000000000001', 'Dentista', 'pessoal', now() + interval '10 minutes', now() + interval '70 minutes', 15),
  ('c0000000-0000-0000-0000-000000000002', 'Reunião com a Uniforte', 'reuniao', now() + interval '20 minutes', now() + interval '80 minutes', 30);
insert into public.compromisso_participantes (compromisso_id, usuario_id) values
  ('c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1');
select is((select privado from public.compromissos where id = 'c0000000-0000-0000-0000-000000000001'), true,
  'Compromisso pessoal fica privado');
select throws_ok($$ insert into public.tarefas (titulo, responsavel_id, compromisso_id) values ('Levar exame',
  '00000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-000000000001') $$, '23514', null,
  'Tarefa não pode ser ligada a compromisso particular');

-- Outro corretor e o admin não veem o compromisso privado; veem só "Ocupado".
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from public.compromissos where id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002')), 1,
  'Outro corretor vê o compromisso público, mas não o privado');
select results_eq($$ select dono, count(*)::int from public.agenda_ocupado(now(), now() + interval '1 day') where dono = 'Bruno Dez' group by dono $$,
  $$ values ('Bruno Dez'::text, 1) $$, 'Outro corretor vê o privado só como ocupado');
update public.compromissos set titulo = 'Mudado' where id = 'c0000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.compromissos where id = 'c0000000-0000-0000-0000-000000000001'), 0,
  'Nem o admin vê o compromisso privado (D05)');
delete from public.compromissos where id = 'c0000000-0000-0000-0000-000000000001';
reset role;
select is((select titulo from public.compromissos where id = 'c0000000-0000-0000-0000-000000000001'), 'Dentista',
  'Ninguém além do dono altera ou exclui o privado');

-- Auditoria sem o conteúdo do privado (D12).
select is((select count(*)::int from public.auditoria where tabela = 'compromissos'
            and registro_id = 'c0000000-0000-0000-0000-000000000001' and (dados_depois is not null or dados_antes is not null)), 0,
  'Auditoria não guarda o conteúdo do compromisso privado');

-- Lembretes: privado sem título; público para dono e participantes.
select public.rotina_lembretes_agenda();
select is((select titulo from public.notificacoes where chave like 'lembrete:c0000000-0000-0000-0000-000000000001:%'),
  'Compromisso particular às ' || to_char((select inicio from public.compromissos where id = 'c0000000-0000-0000-0000-000000000001') at time zone 'America/Sao_Paulo', 'HH24:MI'),
  'Lembrete do privado não mostra o título');
select is((select count(*)::int from public.notificacoes where chave like 'lembrete:c0000000-0000-0000-0000-000000000002:%'), 2,
  'Lembrete do compromisso vai para o dono e os participantes');

-- Resumo diário das tarefas.
select public.rotina_tarefas('2026-12-17');
select is((select titulo from public.notificacoes where chave = 'tarefas:dia:2026-12-17' and usuario_id = '00000000-0000-0000-0000-0000000000c1'),
  '1 tarefa(s) para hoje', 'Resumo diário avisa as tarefas do dia');

select * from finish();
rollback;
