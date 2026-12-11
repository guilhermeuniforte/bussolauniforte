-- Módulo 29B — tarefa com várias pessoas
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000291a', 'teste.t291a@exemplo.com', '{"nome":"Ana Tarefa"}'),
  ('00000000-0000-0000-0000-00000000291b', 'teste.t291b@exemplo.com', '{"nome":"Beto Tarefa"}');
update public.perfis set ativo = true, papel = 'corretor'
 where id in ('00000000-0000-0000-0000-00000000291a', '00000000-0000-0000-0000-00000000291b');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000291a","role":"authenticated"}', true);
insert into public.tarefas (id, titulo, responsavel_id)
values ('00000000-0000-0000-0000-00000000291c', 'Reunião DNAz', '00000000-0000-0000-0000-00000000291a');
insert into public.tarefa_participantes (tarefa_id, usuario_id)
values ('00000000-0000-0000-0000-00000000291c', '00000000-0000-0000-0000-00000000291b');
select is((select count(*)::int from public.tarefa_participantes where tarefa_id = '00000000-0000-0000-0000-00000000291c'),
  1, 'Inclui outra pessoa na tarefa');
reset role;
select is((select count(*)::int from public.notificacoes
            where usuario_id = '00000000-0000-0000-0000-00000000291b' and titulo = 'Você foi incluído numa tarefa'),
  1, 'Quem foi incluído é avisado');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000291b","role":"authenticated"}', true);
delete from public.tarefa_participantes where tarefa_id = '00000000-0000-0000-0000-00000000291c';
select is((select count(*)::int from public.tarefa_participantes where tarefa_id = '00000000-0000-0000-0000-00000000291c'),
  0, 'Remove pessoa da tarefa');
select * from finish();
rollback;
