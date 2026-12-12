-- Módulo 31 — telefones úteis (assistência 24h das seguradoras e telefones da Uniforte)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000311a', 'teste.t311a@exemplo.com', '{"nome":"Ana Admin"}'),
  ('00000000-0000-0000-0000-00000000311b', 'teste.t311b@exemplo.com', '{"nome":"Beto Corretor"}');
update public.perfis set ativo = true, papel = 'admin' where id = '00000000-0000-0000-0000-00000000311a';
update public.perfis set ativo = true, papel = 'corretor' where id = '00000000-0000-0000-0000-00000000311b';
insert into public.seguradoras (id, nome) values ('00000000-0000-0000-0000-00000000311c', 'Seguradora Teste 31');

select is((select count(*)::int from public.telefones_uteis
            where seguradora_id is null and numero in ('0800-770-9400', '0800-770-9402')),
  2, 'Os dois 0800 de sinistro de transporte da Uniforte vêm cadastrados');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000311b","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.telefones_uteis (seguradora_id, descricao, numero)
    values ('00000000-0000-0000-0000-00000000311c', 'Assistência 24h auto', '0800 123 4567')$$,
  '42501', null, 'Corretor não cadastra telefone de seguradora');
select lives_ok(
  $$insert into public.telefones_uteis (nome, descricao, numero)
    values ('Andre Prevenção', 'Prevenção de perdas', '(31) 3333-4444')$$,
  'Corretor cadastra contato da Uniforte');
select is((select count(*)::int from public.telefones_uteis where seguradora_id is null), 3,
  'Corretor vê os telefones da Uniforte');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000311a","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.telefones_uteis (seguradora_id, descricao, numero, ordem) values
    ('00000000-0000-0000-0000-00000000311c', 'Assistência 24h auto', '0800 123 4567', 1),
    ('00000000-0000-0000-0000-00000000311c', 'Guincho', '4004-1234', 2)$$,
  'Admin cadastra vários números da seguradora');
select throws_ok(
  $$insert into public.telefones_uteis (seguradora_id, descricao, numero)
    values ('00000000-0000-0000-0000-00000000311c', 'Outro', '0800-123-4567')$$,
  '23505', null, 'Não repete o mesmo número na mesma seguradora');
select * from finish();
rollback;
