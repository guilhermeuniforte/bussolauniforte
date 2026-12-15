-- Módulo 41 — Fluxo do seguro pelos e-mails e prospect pessoa física.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000041a1', 'teste.bia41@exemplo.com', '{"nome":"Bia Quarenta e Um"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000041a1';

set local role service_role;
select is(public.email_criar_prospect('00000000-0000-0000-0000-0000000041a1',
  '{"tipo":"pf","nome":"Ana Silva","assunto":"Cotação auto"}'), null, 'PF sem CPF exige nome completo (3 palavras)');
select isnt(public.email_criar_prospect('00000000-0000-0000-0000-0000000041a1',
  '{"tipo":"pf","nome":"Ana Paula Quarentaeum","assunto":"Cotação auto - Ana Paula Quarentaeum"}'), null, 'Cadastra o prospect PF pelo nome');
select is(public.email_criar_prospect('00000000-0000-0000-0000-0000000041a1', '{"tipo":"pf","nome":"ANA PAULA QUARENTAEUM"}'),
  (select id from public.clientes where nome = 'Ana Paula Quarentaeum'), 'Mesmo nome não duplica');
select is((select tipo || ':' || status from public.clientes where nome = 'Ana Paula Quarentaeum'), 'pf:prospect', 'Entra como PF prospect');

select public.email_jornada_etapa('00000000-0000-0000-0000-0000000041a1', (select id from public.clientes where nome = 'Ana Paula Quarentaeum'),
  'cotacao_solicitada', now() - interval '2 days', 'Cotação auto', 'https://outlook/1');
select public.email_jornada_etapa('00000000-0000-0000-0000-0000000041a1', (select id from public.clientes where nome = 'Ana Paula Quarentaeum'),
  'propostas_apresentadas', now(), 'Propostas auto', '');
select public.email_jornada_etapa('00000000-0000-0000-0000-0000000041a1', (select id from public.clientes where nome = 'Ana Paula Quarentaeum'),
  'cotacao_solicitada', now() - interval '5 days', 'Primeira cotação', '');
select public.email_jornada_etapa('00000000-0000-0000-0000-0000000041a1', (select id from public.clientes where nome = 'Ana Paula Quarentaeum'),
  'etapa_inexistente', now(), 'x', '');
select is((select count(*)::int from public.jornada_etapas j join public.clientes c on c.id = j.cliente_id where c.nome = 'Ana Paula Quarentaeum'),
  2, 'Uma linha por etapa; etapa inválida é ignorada');
select is((select email_assunto from public.jornada_etapas j join public.clientes c on c.id = j.cliente_id
            where c.nome = 'Ana Paula Quarentaeum' and j.etapa = 'cotacao_solicitada'), 'Primeira cotação', 'Fica a data e o e-mail mais antigos');
select is((select etapa from public.oportunidades o join public.clientes c on c.id = o.cliente_id where c.nome = 'Ana Paula Quarentaeum'),
  'proposta_enviada', 'A oportunidade do prospect anda com o fluxo');
reset role;

-- Usuário: lê, marca à mão e só desfaz o que marcou à mão.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041a1","role":"authenticated"}';
select public.jornada_marcar((select id from public.clientes where nome = 'Ana Paula Quarentaeum'), 'fechado');
delete from public.jornada_etapas where etapa = 'cotacao_solicitada';
select results_eq($$ select etapa, origem from public.jornada_etapas order by etapa $$,
  $$ values ('cotacao_solicitada'::text, 'email'::text), ('fechado', 'manual'), ('propostas_apresentadas', 'email') $$,
  'Marca à mão; etapa vinda do e-mail não é apagada');
reset role;

select ok(not has_function_privilege('anon', 'public.email_jornada_etapa(uuid, uuid, text, timestamptz, text, text)', 'execute'),
  'Visitante não registra etapa');

select * from finish();
rollback;
