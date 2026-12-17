-- Módulo 45 (complemento, D184) — Apólice nova do mesmo cliente e ramo, começando perto do fim de uma
-- apólice que ainda não tem sucessora, é ligada a ela como renovação (apolice_anterior_id). O gatilho
-- apolices_sincronizar_renovacao passa a renovação da anterior para "renovada".
create or replace function seguranca.ligar_apolice_anterior()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.apolice_anterior_id is null and new.cancelada_em is null then
    select a.id into new.apolice_anterior_id
      from public.apolices a
     where a.cliente_id = new.cliente_id and a.ramo_id = new.ramo_id and a.id <> new.id
       and a.cancelada_em is null and a.inicio_vigencia < new.inicio_vigencia
       and abs(new.inicio_vigencia - a.fim_vigencia) <= 30
       and not exists (select 1 from public.apolices z where z.apolice_anterior_id = a.id and z.id <> new.id)
     order by abs(new.inicio_vigencia - a.fim_vigencia), a.fim_vigencia desc
     limit 1;
  end if;
  return new;
end;
$$;
revoke all on function seguranca.ligar_apolice_anterior() from public, anon, authenticated;
create trigger apolices_ligar_anterior before insert on public.apolices
  for each row execute function seguranca.ligar_apolice_anterior();
