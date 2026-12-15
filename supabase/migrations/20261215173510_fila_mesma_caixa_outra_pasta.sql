-- Fila de faturas: e-mail movido para outra pasta (ex.: "Faturamento") muda de identificador no
-- Outlook. Se a cópia da fila não foi achada, a varredura (que agora lista todas as pastas) troca
-- para o identificador novo, na mesma caixa ou em outra, e a fatura volta a ser lida.
create or replace function public.fatura_fila_enfileirar(p_usuario uuid, p jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo boolean;
  v_link text := left(p ->> 'email_link', 2000);
  v_links jsonb := case when v_link is null then '{}'::jsonb else jsonb_build_object(p_usuario::text, v_link) end;
begin
  insert into public.faturas_fila (chave, usuario_id, mensagem_id, pasta, assunto, remetente, remetente_nome,
                                   enviado_em, email_link, links)
  values (left(p ->> 'chave', 500), p_usuario, p ->> 'mensagem_id', p ->> 'pasta', left(coalesce(p ->> 'assunto', ''), 300),
          lower(left(coalesce(p ->> 'remetente', ''), 300)), left(p ->> 'remetente_nome', 200),
          (p ->> 'enviado_em')::timestamptz, v_link, v_links)
  on conflict (chave) do update
     set links = public.faturas_fila.links || excluded.links,
         usuario_id = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                           then excluded.usuario_id else public.faturas_fila.usuario_id end,
         mensagem_id = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                            then excluded.mensagem_id else public.faturas_fila.mensagem_id end,
         pasta = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                      then excluded.pasta else public.faturas_fila.pasta end,
         email_link = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                           then coalesce(excluded.email_link, public.faturas_fila.email_link) else public.faturas_fila.email_link end,
         tentativas = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                           then 0 else public.faturas_fila.tentativas end,
         proxima_tentativa_em = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                                     then now() else public.faturas_fila.proxima_tentativa_em end,
         situacao = case when public.faturas_fila.situacao = 'erro' and public.faturas_fila.mensagem_id <> excluded.mensagem_id
                         then 'pendente' else public.faturas_fila.situacao end
  returning (xmax = 0) into v_novo;
  if not v_novo and v_link is not null then
    update public.faturas f
       set email_links = f.email_links || v_links
     where f.origem = 'email' and f.email_assunto = left(coalesce(p ->> 'assunto', ''), 300)
       and date_trunc('second', f.enviada_em) = date_trunc('second', (p ->> 'enviado_em')::timestamptz)
       and not f.email_links ? p_usuario::text;
  end if;
  return v_novo;
end;
$$;
revoke all on function public.fatura_fila_enfileirar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fatura_fila_enfileirar(uuid, jsonb) to service_role;
