-- Módulo 47 (complemento, D187) — Trava de 99% no Cloudflare R2: com 99% dos 10 GB ocupados,
-- nenhum arquivo novo entra (tela, e-mail ou importação do SAC) e os administradores recebem um
-- aviso nas notificações (uma vez por mês).
create or replace function public.r2_pode_enviar(p_tamanho bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite constant bigint := 10::bigint * 1024 * 1024 * 1024;
  v_usado bigint;
  a record;
begin
  if auth.uid() is not null and not seguranca.usuario_ativo() then
    return false;
  end if;
  select coalesce(sum(tamanho), 0) into v_usado from public.documento_versoes where caminho like 'r2/%';
  if v_usado + greatest(coalesce(p_tamanho, 0), 0) <= v_limite * 0.99 then
    return true;
  end if;
  for a in select id from public.perfis where ativo and papel = 'admin' loop
    perform seguranca.notificar(a.id, 'sistema', 'Espaço de arquivos esgotado (99%)',
      format('O Cloudflare R2 chegou a 99%% dos 10 GB grátis (%s MB usados). Nenhum arquivo novo será guardado até liberar espaço.',
             round(v_usado / 1048576.0)),
      '/documentos', 'r2-99:' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM'), 'armazenamento', now());
  end loop;
  return false;
end;
$$;
revoke all on function public.r2_pode_enviar(bigint) from public, anon;
grant execute on function public.r2_pode_enviar(bigint) to authenticated, service_role;
