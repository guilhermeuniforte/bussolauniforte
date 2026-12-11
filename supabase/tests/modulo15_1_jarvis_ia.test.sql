-- Módulo 15.1 — Jarvis com IA: registro de uso e configuração
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000151a1', 'teste.ia151a@exemplo.com', '{"nome":"Corretor IA"}'),
  ('00000000-0000-0000-0000-0000000151b1', 'teste.ia151b@exemplo.com', '{"nome":"Admin IA"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000151a1';
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000151b1';
delete from public.ia_uso;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000151a1","role":"authenticated"}', true);
select public.ia_registrar_uso('claude-sonnet-5-5', 2000, 200, 0.006);
select is((select custo_brl from public.ia_uso), 0.036::numeric(12,4), 'Registra o custo em reais pela cotação (US$ 0,006 × 6)');
select is(public.ia_gasto_mes(), 0.036::numeric, 'Gasto do mês da equipe');
select throws_ok($$ select public.ia_salvar_config(false, null, null) $$, '42501', null, 'Corretor não altera a IA');
select throws_ok($$ insert into public.ia_uso (modelo) values ('x') $$, '42501', null, 'Ninguém grava uso direto');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000151b1","role":"authenticated"}', true);
select public.ia_salvar_config(true, 'claude-haiku-5-5', 5.5);
select is((select modelo from public.ia_config), 'claude-haiku-5-5', 'Admin troca o modelo');
select results_eq($$ select usuario, conversas from public.ia_resumo_mes() $$,
  $$ values ('Corretor IA'::text, 1::bigint) $$, 'Admin vê o uso por pessoa');

select * from finish();
rollback;
