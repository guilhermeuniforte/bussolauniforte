-- Módulo 22 — tela inicial por áreas: Meu dia é de quem está logado; as áreas contam a corretora toda.
-- Relatório diário de e-mails não avisa mais dentro do sistema.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000022b1', 'teste.bruno22@exemplo.com', '{"nome":"Bruno Áreas"}'),
  ('00000000-0000-0000-0000-0000000022c1', 'teste.carla22@exemplo.com', '{"nome":"Carla Áreas"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000022b1', '00000000-0000-0000-0000-0000000022c1');
insert into public.clientes (id, tipo, nome, status, data_nascimento) values
  ('10000000-0000-0000-0000-000000000022', 'pf', 'Cliente Áreas', 'ativo', current_date - interval '30 years' + interval '2 days');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000022b1","role":"authenticated"}', true);

create temp table antes as select public.painel_areas() as p;

select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000022',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos order by nome limit 1),
  'numero_apolice', 'A22-1', 'tipo', 'individual',
  'inicio_vigencia', current_date, 'fim_vigencia', current_date + 365,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 10, 'percentual_parceiro', 50),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000022c1","percentual":50}]');
insert into public.tarefas (titulo, responsavel_id, prazo) values
  ('Atrasada', '00000000-0000-0000-0000-0000000022b1', current_date - 1),
  ('Hoje', '00000000-0000-0000-0000-0000000022b1', current_date),
  ('Da Carla', '00000000-0000-0000-0000-0000000022c1', current_date);

select is((public.painel_areas() -> 'dia' ->> 'tarefas_hoje')::int, 1, 'Meu dia conta só as tarefas de hoje de quem está logado');
select is((public.painel_areas() -> 'dia' ->> 'tarefas_atrasadas')::int, 1, 'Meu dia conta as atrasadas de quem está logado');
select is((public.painel_areas() -> 'seguros' ->> 'vigentes')::int - ((select p from antes) -> 'seguros' ->> 'vigentes')::int, 1,
  'Seguros conta a apólice vigente mesmo sendo de outro corretor');
select ok((public.painel_areas() -> 'clientes' ->> 'aniversariantes')::int >= 1, 'Aniversariante da semana aparece');
select ok((public.painel_areas() -> 'gestao' ->> 'comissao_mes')::numeric
          - ((select p from antes) -> 'gestao' ->> 'comissao_mes')::numeric = 50.00,
  'Gestão soma a comissão da corretora no mês (já sem a parte da Uniforte)');
select ok(public.painel_areas() ?& array['dia', 'clientes', 'vendas', 'seguros', 'credito', 'gestao'], 'Todas as áreas presentes');

reset role;
select set_config('request.jwt.claims', '', true);
insert into public.emails_processados (usuario_id, id_externo, recebido_em, remetente, categoria, situacao, resumo)
values ('00000000-0000-0000-0000-0000000022b1', 'msg-22', now(), 'seguradora@exemplo.com', 'outro', 'feito', 'Teste');
select public.rotina_relatorio_emails();
select is((select count(*)::int from public.notificacoes
            where usuario_id = '00000000-0000-0000-0000-0000000022b1' and titulo like 'Relatório dos e-mails%'), 0,
  'Relatório de e-mails não vira aviso no sistema');

select * from finish();
rollback;
