-- Módulo 35 — Em andamento só com cliente: cliente pelo nome no assunto (só quando um bate),
-- e-mail sem cliente não abre caso, caso à mão precisa da referência e trecho do e-mail.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000035a1', 'teste.ana35@exemplo.com', '{"nome":"Ana Trinta e Cinco"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000035a1';

insert into public.clientes (id, tipo, nome, documento) values
  ('10000000-0000-0000-0000-0000000035b1', 'pj', 'Zeppelinx Transportes Ltda', '11444777000161'),
  ('10000000-0000-0000-0000-0000000035b2', 'pj', 'Quarkon Logística Ltda', '33000167000101'),
  ('10000000-0000-0000-0000-0000000035b3', 'pj', 'Quarkon Logística e Armazéns Ltda', '00000000000191'),
  ('10000000-0000-0000-0000-0000000035b4', 'pj', 'Das Transportes Ltda', '00360305000104');

select is(seguranca.cliente_por_nome('Cotação frota - ZEPPELINX TRANSPORTES LTDA', null),
  '10000000-0000-0000-0000-0000000035b1'::uuid, 'Acha o cliente pelo nome no assunto (sem acento e sem LTDA)');
select is(seguranca.cliente_por_nome('RENOVAÇÃO SEGURO FROTA - ZEPPELINX - VENCIMENTO 21/12', null),
  '10000000-0000-0000-0000-0000000035b1'::uuid, 'Primeira palavra única da empresa no assunto também vale');
select is(seguranca.cliente_por_nome('Sinistro de carga - QUARKON - avaria', null), null,
  'Duas empresas com a mesma palavra: não escolhe');
select is(seguranca.cliente_por_nome('Sinistro - SEG.: OUTRA TRANSPORTES LTDA / causa: tombamento', null), null,
  'Só palavras genéricas ("TRANSPORTES LTDA") não ligam a nenhum cliente');

set local role service_role;
select is(public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000035a1',
  '{"categoria":"cotacao","destinatarios":["alguem@gmail.com"],"quando":"2026-12-14T10:00:00-03:00","assunto":"Cotação avulsa","id_externo":"x1"}'),
  null, 'E-mail sem cliente achado não abre caso');
select isnt(public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000035a1',
  '{"categoria":"cotacao","destinatarios":["alguem@gmail.com"],"quando":"2026-12-14T11:00:00-03:00","assunto":"Cotação RCTR-C - Zeppelinx Transportes","trecho":"Enviei a proposta da Sompo.","id_externo":"x2"}'),
  null, 'Com o nome do cliente no assunto, abre o caso');
select is((select count(*)::int from public.andamento_movimentos_sem_trecho('00000000-0000-0000-0000-0000000035a1', 10)), 0,
  'Movimento com trecho não volta para a fila de preenchimento');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000035a1","role":"authenticated"}', true);
select throws_ok($$ select public.andamento_criar('endosso', 'Inclusão de caminhão', null, null) $$,
  '22023', null, 'Caso à mão sem referência do cliente não pode');
select throws_ok($$ select public.andamento_gravar_trecho(gen_random_uuid(), 'x') $$,
  '42501', null, 'Usuário não grava trecho direto');
select ok(not (public.contar_andamentos() ? 'a_vincular'), 'Não existe mais a contagem "A vincular"');
reset role;

select * from finish();
rollback;
