-- Módulo 29A — foto do perfil
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000290a', 'teste.foto29@exemplo.com', '{"nome":"Foto 29"}');
update public.perfis set ativo = true where id = '00000000-0000-0000-0000-00000000290a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000290a","role":"authenticated"}', true);
select public.perfil_definir_foto('00000000-0000-0000-0000-00000000290a/foto-1.jpg');
select is((select foto_caminho from public.perfis where id = '00000000-0000-0000-0000-00000000290a'),
  '00000000-0000-0000-0000-00000000290a/foto-1.jpg', 'Grava a própria foto');
select throws_ok($$ select public.perfil_definir_foto('00000000-0000-0000-0000-0000000000ff/foto-1.jpg') $$,
  '42501', null, 'Não grava foto na pasta de outro');
select public.perfil_definir_foto(null);
select is((select foto_caminho from public.perfis where id = '00000000-0000-0000-0000-00000000290a'), null, 'Remove a foto');
select * from finish();
rollback;
