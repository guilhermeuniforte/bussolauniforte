-- Módulo 15 — Jarvis: atalhos da equipe (todos veem) e pessoais (só o dono), frase repetida
-- recusada, contador de uso, frases não entendidas só para o dono (e acumulando as repetições).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b5', 'teste.bruno15@exemplo.com', '{"nome":"Bruno Quinze"}'),
  ('00000000-0000-0000-0000-0000000000c5', 'teste.carla15@exemplo.com', '{"nome":"Carla Quinze"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000c5');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);
insert into public.jarvis_atalhos (id, frase, frase_normalizada, comando, usuario_id) values
  ('a1500000-0000-0000-0000-000000000001', 'Cobranças', 'cobrancas', 'parcelas atrasadas', null),
  ('a1500000-0000-0000-0000-000000000002', 'Minha manhã', 'minha manha', 'agenda de hoje', '00000000-0000-0000-0000-0000000000b5');
select throws_ok(
  $$ insert into public.jarvis_atalhos (frase, frase_normalizada, comando, usuario_id) values ('COBRANÇAS', 'cobrancas', 'renovações', null) $$,
  '23505', null, 'Frase repetida na equipe é recusada');
select throws_ok(
  $$ insert into public.jarvis_atalhos (frase, frase_normalizada, comando, usuario_id)
     values ('x atalho', 'x atalho', 'agenda de hoje', '00000000-0000-0000-0000-0000000000c5') $$,
  '42501', null, 'Ninguém cria atalho pessoal para outra pessoa');
select public.jarvis_usar_atalho('a1500000-0000-0000-0000-000000000001');
select public.jarvis_registrar_nao_entendida('fazer café', 'fazer cafe');
select public.jarvis_registrar_nao_entendida('Fazer café!', 'fazer cafe');
select is((select vezes from public.jarvis_nao_entendidas where frase_normalizada = 'fazer cafe'), 2,
  'Frase não entendida repetida acumula');

-- Carla vê o atalho da equipe, não o pessoal do Bruno, nem as frases dele.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}', true);
select results_eq($$ select frase from public.jarvis_atalhos where id::text like 'a1500000%' order by frase $$,
  $$ values ('Cobranças'::text) $$, 'Atalho pessoal do Bruno não aparece para a Carla');
select is((select usos from public.jarvis_atalhos where id = 'a1500000-0000-0000-0000-000000000001'), 1,
  'Uso do atalho é contado');
select is((select count(*)::int from public.jarvis_nao_entendidas), 0, 'Carla não vê as frases do Bruno');
delete from public.jarvis_atalhos where id = 'a1500000-0000-0000-0000-000000000002';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);
select is((select count(*)::int from public.jarvis_atalhos where id = 'a1500000-0000-0000-0000-000000000002'), 1,
  'Carla não apaga o atalho pessoal do Bruno');
select is((select count(*)::int from public.jarvis_atalhos where id = 'a1500000-0000-0000-0000-000000000001'), 1,
  'Bruno vê o atalho da equipe');

select * from finish();
rollback;
