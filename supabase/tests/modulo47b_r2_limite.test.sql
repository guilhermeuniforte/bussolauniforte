-- Módulo 47 (complemento) — trava de 99% no R2.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(3);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000047a0', 'teste.admin47@exemplo.com', '{"nome":"Admin Quarenta e Sete"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000047a0';

select is(public.r2_pode_enviar(1024), true, 'Com espaço sobrando, pode enviar');
select is(public.r2_pode_enviar(11::bigint * 1024 * 1024 * 1024), false, 'Passando de 99% dos 10 GB, não pode');
select ok(exists (select 1 from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000047a0'
                    and chave like 'r2-99:%'), 'O administrador recebe o aviso');

select * from finish();
rollback;
