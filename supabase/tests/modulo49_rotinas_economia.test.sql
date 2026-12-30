begin;
select plan(3);

-- Horário comercial (Brasília)
select ok(seguranca.horario_comercial('2026-12-29 12:00:00+00'), 'terça 9h de Brasília é horário comercial');
select ok(not seguranca.horario_comercial('2026-12-29 02:00:00+00'), 'terça 23h (segunda) de Brasília não é');
select ok(not seguranca.horario_comercial('2026-12-27 15:00:00+00'), 'domingo não é horário comercial');

select * from finish();
rollback;
