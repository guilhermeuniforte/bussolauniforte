begin;
select plan(5);

-- Horário comercial (Brasília)
select ok(seguranca.horario_comercial('2026-12-29 12:00:00+00'), 'terça 9h de Brasília é horário comercial');
select ok(not seguranca.horario_comercial('2026-12-29 02:00:00+00'), 'terça 23h (segunda) de Brasília não é');
select ok(not seguranca.horario_comercial('2026-12-27 15:00:00+00'), 'domingo não é horário comercial');

-- Sem caixa nem fila, não há trabalho de faturas
delete from public.faturas_fila;
update public.integracoes_outlook set ativo = false;
select ok(not seguranca.faturas_tem_trabalho(), 'sem fila e sem caixa ativa: não chama o site');
select is(public.rotina_faturas_fila(), false, 'rotina automática não chama o site sem trabalho');

select * from finish();
rollback;
