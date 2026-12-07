-- Módulo 13.1 — leitura de e-mails: domínios da seguradora (site, contatos, extras), achar apólice por
-- número/proposta, ações automáticas como o dono da caixa (origem "email"), desfazer tudo, e cada um vê
-- só os seus e-mails.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b6', 'teste.bruno131@exemplo.com', '{"nome":"Bruno Email"}'),
  ('00000000-0000-0000-0000-0000000000c6', 'teste.carla131@exemplo.com', '{"nome":"Carla Email"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000c6');
insert into public.seguradoras (id, nome, site, dominios_email) values
  ('50000000-0000-0000-0000-000000000131', 'Seguradora Email', 'https://www.seguradora-email.com.br/portal', '{emissao.segmail.com.br}');
insert into public.contatos_seguradora (seguradora_id, nome, area, email) values
  ('50000000-0000-0000-0000-000000000131', 'Fulano', 'comercial', 'fulano@contato-segmail.com.br');
insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000131', 'pj', 'Cliente Email');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000131',
  'seguradora_id', '50000000-0000-0000-0000-000000000131',
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_proposta', 'PR-0099887', 'tipo', 'individual',
  'inicio_vigencia', current_date, 'fim_vigencia', current_date + 365,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b6","percentual":60}]');
reset role;

set local role service_role;
select ok((select d.dominios @> array['seguradora-email.com.br', 'emissao.segmail.com.br', 'contato-segmail.com.br']
             from jsonb_to_recordset(public.email_contexto() -> 'seguradoras') as d(id uuid, dominios text[])
            where d.id = '50000000-0000-0000-0000-000000000131'),
  'Domínios vêm do site, dos contatos e dos extras');
select is(jsonb_array_length(public.email_achar(array['PR0099887'], '{}', '{}', '{}', '50000000-0000-0000-0000-000000000131') -> 'apolices'), 1,
  'Acha a apólice pelo número da proposta (só letras e números, como o banco normaliza)');

-- E-mail 1: apólice emitida (a proposta ganha número e data de emissão).
select public.email_registrar('00000000-0000-0000-0000-0000000000b6', jsonb_build_object(
  'id_externo', 'msg-1', 'recebido_em', now(), 'remetente', 'naoresponda@emissao.segmail.com.br',
  'assunto', 'Apólice emitida', 'categoria', 'apolice_emitida', 'situacao', 'feito', 'resumo', 'Apólice emitida.',
  'acoes', jsonb_build_array(public.email_emitir_apolice('00000000-0000-0000-0000-0000000000b6',
    (select id from public.apolices where numero_proposta = 'PR-0099887'), '0531.77.000123', current_date))));
select results_eq($$ select numero_apolice, emitida_em is not null from public.apolices where numero_proposta = 'PR-0099887' $$,
  $$ values ('0531.77.000123'::text, true) $$, 'Proposta vira apólice emitida com o número do e-mail');

-- E-mail 2: endosso e sinistro (sinistro novo aberto na apólice).
select public.email_registrar('00000000-0000-0000-0000-0000000000b6', jsonb_build_object(
  'id_externo', 'msg-2', 'recebido_em', now(), 'remetente', 'sinistros@segmail.com.br',
  'assunto', 'Endosso e sinistro', 'categoria', 'sinistro', 'situacao', 'feito', 'resumo', 'Teste.',
  'acoes', jsonb_build_array(
    jsonb_build_object('tipo', 'endosso', 'id', public.email_registrar_endosso('00000000-0000-0000-0000-0000000000b6',
      (select id from public.apolices where numero_proposta = 'PR-0099887'), '7', 'inclusao_item', current_date, 'Por e-mail')),
    public.email_sinistro('00000000-0000-0000-0000-0000000000b6',
      (select id from public.apolices where numero_proposta = 'PR-0099887'), null, 'SIN-555', current_date - 2, 'Aviso por e-mail'))));
select results_eq($$ select e.numero_endosso, e.status, e.criado_por from public.endossos e
                     join public.apolices a on a.id = e.apolice_id where a.numero_proposta = 'PR-0099887' $$,
  $$ values ('7'::text, 'emitido'::text, '00000000-0000-0000-0000-0000000000b6'::uuid) $$,
  'Endosso registrado em nome do dono da caixa');
select is(public.email_registrar_endosso('00000000-0000-0000-0000-0000000000b6',
  (select id from public.apolices where numero_proposta = 'PR-0099887'), '007', 'outro', current_date, 'repetido'), null,
  'Endosso repetido não duplica');
select results_eq($$ select numero_sinistro, etapa, responsavel_id from public.sinistros s
                     join public.apolices a on a.id = s.apolice_id where a.numero_proposta = 'PR-0099887' $$,
  $$ values ('SIN-555'::text, 'aberto'::text, '00000000-0000-0000-0000-0000000000b6'::uuid) $$,
  'Sinistro aberto a partir do e-mail');
select ok(exists(select 1 from public.auditoria where tabela = 'sinistros' and origem = 'email'
                  and usuario_id = '00000000-0000-0000-0000-0000000000b6'),
  'Auditoria registra a origem "email" e o dono da caixa');
reset role;

-- Cada um vê só os seus; só o dono desfaz.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}', true);
select is((select count(*)::int from public.emails_processados where id_externo like 'msg-%'), 0, 'Carla não vê os e-mails do Bruno');
select throws_ok($$ select public.email_desfazer((select id from public.emails_processados where id_externo = 'msg-2')) $$,
  '42501', null, 'Carla não desfaz as ações do Bruno');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
select public.email_desfazer((select id from public.emails_processados where id_externo = 'msg-2'));
select public.email_desfazer((select id from public.emails_processados where id_externo = 'msg-1'));
select results_eq($$ select (select count(*)::int from public.endossos e join public.apolices a on a.id = e.apolice_id where a.numero_proposta = 'PR-0099887'),
                            (select count(*)::int from public.sinistros s join public.apolices a on a.id = s.apolice_id where a.numero_proposta = 'PR-0099887'),
                            (select numero_apolice from public.apolices where numero_proposta = 'PR-0099887') $$,
  $$ values (0, 0, null::text) $$, 'Desfazer remove endosso e sinistro e volta a proposta');
select is((select string_agg(situacao, ',' order by id_externo) from public.emails_processados where id_externo like 'msg-%'),
  'desfeito,desfeito', 'E-mails ficam marcados como desfeitos');

select * from finish();
rollback;
