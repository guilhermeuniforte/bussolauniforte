-- =====================================================================================
-- Módulo 29A — Foto do perfil (D162)
-- Bucket privado "avatares": cada pessoa grava só a própria pasta (<usuario_id>/...); todos os
-- usuários ativos veem as fotos (URL temporária gerada pelo servidor).
-- =====================================================================================

alter table public.perfis add column foto_caminho text check (length(foto_caminho) <= 300);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 524288, array['image/jpeg', 'image/webp']);

create policy "avatares: usuários veem" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatares' and (select seguranca.usuario_ativo()));
create policy "avatares: cada um envia a sua" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select seguranca.usuario_ativo()));
create policy "avatares: cada um troca a sua" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatares: cada um apaga a sua" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Grava (ou tira, com null) a foto de quem está logado. O caminho precisa ser da própria pasta.
create or replace function public.perfil_definir_foto(p_caminho text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_caminho is not null and split_part(p_caminho, '/', 1) <> auth.uid()::text then
    raise exception 'Foto de outra pessoa.' using errcode = '42501';
  end if;
  update public.perfis set foto_caminho = p_caminho where id = auth.uid();
end;
$$;
revoke all on function public.perfil_definir_foto(text) from public, anon;
grant execute on function public.perfil_definir_foto(text) to authenticated;
