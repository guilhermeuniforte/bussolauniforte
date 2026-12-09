-- Módulo 24 — Aniversariantes: período com virada de ano, 29/02, anos de idade/fundação, empresa sem
-- data entra na fila da consulta, gravação só preenche o que está vazio e só a rotina usa as funções.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000024a1', 'teste.ana24@exemplo.com', '{"nome":"Ana Vinte e Quatro"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000024a1';

insert into public.clientes (id, tipo, nome, documento, data_nascimento) values
  ('10000000-0000-0000-0000-0000000024b1', 'pf', 'Pessoa Virada 24', null, '1980-12-31'),
  ('10000000-0000-0000-0000-0000000024b2', 'pf', 'Pessoa Bissexta 24', null, '2000-02-29'),
  ('10000000-0000-0000-0000-0000000024b3', 'pj', 'Empresa Janeiro 24', '11222333000181', '2010-01-02'),
  ('10000000-0000-0000-0000-0000000024b4', 'pj', 'Empresa Sem Data 24', '11444777000161', null);

insert into public.contatos_cliente (cliente_id, nome, cargo, data_nascimento) values
  ('10000000-0000-0000-0000-0000000024b3', 'Contato Sócio 24', 'Sócio', '1975-03-10');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000024a1","role":"authenticated"}', true);
insert into public.pessoas_aniversario (nome, data_nascimento, relacao) values ('Pessoa Avulsa 24', '1990-03-11', 'Gerente da seguradora');
select results_eq(
  $$ select nome, origem, vinculo from public.aniversariantes('2027-03-01', '2027-03-31') where nome like '% 24' order by dia $$,
  $$ values ('Contato Sócio 24'::text, 'contato'::text, 'Sócio · Empresa Janeiro 24'::text),
            ('Pessoa Avulsa 24', 'pessoa', 'Gerente da seguradora') $$,
  'Contatos dos clientes e pessoas incluídas entram na lista, com a empresa ou relação');
select lives_ok($$ delete from public.pessoas_aniversario where nome = 'Pessoa Avulsa 24' $$, 'Usuário remove pessoa incluída');

select results_eq(
  $$ select nome, dia, anos from public.aniversariantes('2026-12-29', '2027-01-04')
      where nome like '% 24' order by dia $$,
  $$ values ('Pessoa Virada 24'::text, '2026-12-31'::date, 46), ('Empresa Janeiro 24', '2027-01-02', 17) $$,
  'Semana que vira o ano traz os dois anos, com idade e anos de fundação');
select is((select dia from public.aniversariantes('2027-02-01', '2027-02-28') where nome = 'Pessoa Bissexta 24'),
  '2027-02-28'::date, '29/02 cai em 28/02 em ano não bissexto');
select is((select dia from public.aniversariantes('2028-02-01', '2028-02-29') where nome = 'Pessoa Bissexta 24'),
  '2028-02-29'::date, 'Em ano bissexto fica no 29/02');
select is((select count(*)::int from public.aniversariantes('2027-01-01', '2026-01-01')), 0,
  'Período invertido não traz nada');
select throws_ok($$ select * from public.empresas_sem_fundacao(5) $$, '42501', null,
  'Usuário não usa a fila da rotina');
reset role;

set local role service_role;
select ok(exists(select 1 from public.empresas_sem_fundacao(50) where documento = '11444777000161'),
  'Empresa sem data entra na fila da consulta');
select public.gravar_fundacao('10000000-0000-0000-0000-0000000024b4', '1999-07-15');
select public.gravar_fundacao('10000000-0000-0000-0000-0000000024b3', '1990-01-01');
select results_eq(
  $$ select data_nascimento from public.clientes where id in ('10000000-0000-0000-0000-0000000024b3', '10000000-0000-0000-0000-0000000024b4') order by nome $$,
  $$ values ('2010-01-02'::date), ('1999-07-15'::date) $$,
  'Consulta preenche só a empresa sem data (não sobrescreve)');
select ok(not exists(select 1 from public.empresas_sem_fundacao(50) where documento = '11444777000161'),
  'Depois de consultada, sai da fila');
reset role;

select * from finish();
rollback;
