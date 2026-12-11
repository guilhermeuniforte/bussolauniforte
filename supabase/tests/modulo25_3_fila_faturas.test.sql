-- Módulo 25.3 — fila de e-mails de fatura
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000253a1', 'teste.fila253@exemplo.com', '{"nome":"Fila 253"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000253a1';

set local role service_role;
select is(public.fatura_fila_enfileirar('00000000-0000-0000-0000-0000000253a1',
  '{"chave":"fat@x|2026-12-11T05:06:05|FATURAMENTO 11/2026 TNS","mensagem_id":"m1","pasta":"entrada",
    "assunto":"FATURAMENTO 11/2026 – TNS","remetente":"Faturamento@X.com.br","enviado_em":"2026-12-11T05:06:05Z"}'),
  true, 'Entra na fila');
select is(public.fatura_fila_enfileirar('00000000-0000-0000-0000-0000000253a1',
  '{"chave":"fat@x|2026-12-11T05:06:05|FATURAMENTO 11/2026 TNS","mensagem_id":"m2","pasta":"entrada",
    "assunto":"FATURAMENTO 11/2026 – TNS","remetente":"faturamento@x.com.br","enviado_em":"2026-12-11T05:06:05Z"}'),
  false, 'O mesmo e-mail na caixa de outra pessoa não duplica');
select public.fatura_fila_enfileirar('00000000-0000-0000-0000-0000000253a1',
  '{"chave":"k2","mensagem_id":"m3","pasta":"enviados","assunto":"Fatura 2","remetente":"a@x","enviado_em":"2026-12-11T06:00:00Z"}');

select results_eq($$ select mensagem_id, situacao, tentativas from public.fatura_fila_proximos(5) order by enviado_em $$,
  $$ values ('m1'::text, 'processando'::text, 1), ('m3', 'processando', 1) $$,
  'Pega do mais antigo ao mais novo e marca como processando');
select is((select count(*)::int from public.fatura_fila_proximos(5)), 0, 'O que está sendo lido não é pego de novo');

select public.fatura_fila_concluir((select id from public.faturas_fila where mensagem_id = 'm1'), 'identificada', 2, '');
select public.fatura_fila_concluir((select id from public.faturas_fila where mensagem_id = 'm3'), 'erro', 0, 'Falha na Microsoft');
select results_eq($$ select situacao, faturas_marcadas, proxima_tentativa_em > now() from public.faturas_fila order by enviado_em $$,
  $$ values ('identificada'::text, 2, false), ('erro', 0, true) $$,
  'Identificada fica feita; erro espera para tentar de novo');

update public.faturas_fila set proxima_tentativa_em = now() - interval '1 minute', tentativas = 4 where mensagem_id = 'm3';
select is((select tentativas from public.fatura_fila_proximos(5)), 5, 'Erro volta para a fila (5ª tentativa)');
select public.fatura_fila_concluir((select id from public.faturas_fila where mensagem_id = 'm3'), 'processando', 0, '');
select is((select tentativas from public.faturas_fila where mensagem_id = 'm3'), 4, 'Devolvido por falta de tempo não gasta tentativa');
update public.faturas_fila set situacao = 'erro', tentativas = 5 where mensagem_id = 'm3';
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000253a1","role":"authenticated"}', true);
select results_eq($$ select assunto from public.faturas_nao_identificadas('2026-12-01') $$,
  $$ values ('Fatura 2'::text) $$, 'Erro 5 vezes aparece em "não identificadas"');
select public.fatura_fila_dispensar((select id from public.faturas_fila where mensagem_id = 'm3'));
select is((select count(*)::int from public.faturas_nao_identificadas('2026-12-01')), 0, 'Dispensado some da lista');
select throws_ok($$ select public.fatura_fila_enfileirar('00000000-0000-0000-0000-0000000253a1', '{}') $$,
  '42501', null, 'Usuário não grava na fila direto');

select * from finish();
rollback;
