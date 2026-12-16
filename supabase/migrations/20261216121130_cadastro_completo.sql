-- Cadastro automático completo (16/12/2026, D180): o prospect criado pelo e-mail guarda a inscrição
-- estadual e o endereço da consulta do CNPJ, e "cliente desde" é a data de início da primeira
-- apólice do cliente (quando estiver em branco).

create or replace function public.email_criar_prospect(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := coalesce(nullif(p ->> 'tipo', ''), 'pj');
  v_doc text := nullif(upper(regexp_replace(coalesce(p ->> 'documento', ''), '[^0-9A-Za-z]', '', 'g')), '');
  v_nome text := left(trim(coalesce(p ->> 'nome', '')), 200);
  v_cep text := nullif(regexp_replace(coalesce(p ->> 'cep', ''), '\D', '', 'g'), '');
  v_uf text := nullif(upper(trim(coalesce(p ->> 'uf', ''))), '');
  v_id uuid;
  v_corretor uuid := coalesce(
    (select x.id from public.perfis x where lower(x.email) = lower(p ->> 'remetente') and x.ativo limit 1), p_usuario);
begin
  if v_nome = '' or v_tipo not in ('pj', 'pf')
     or (v_tipo = 'pj' and coalesce(length(v_doc), 0) <> 14)
     or (v_tipo = 'pf' and v_doc is not null and length(v_doc) <> 11)
     or (v_tipo = 'pf' and v_doc is null and array_length(regexp_split_to_array(v_nome, '\s+'), 1) < 3) then
    return null;
  end if;
  if v_doc is not null then
    select c.id into v_id from public.clientes c where c.documento = v_doc limit 1;
  else
    -- Sem CPF, o nome não pode ser o começo de um cliente que já existe (ex.: "Ronaldo Zanoni
    -- Filho" quando já há "Ronaldo Zanoni Filho ME").
    select c.id into v_id from public.clientes c
     where seguranca.texto_busca(c.nome) = seguranca.texto_busca(v_nome)
        or seguranca.texto_busca(c.nome) like seguranca.texto_busca(v_nome) || ' %'
     order by (seguranca.texto_busca(c.nome) = seguranca.texto_busca(v_nome)) desc limit 1;
  end if;
  if v_id is not null then
    return v_id;
  end if;
  if v_cep is not null and length(v_cep) <> 8 then v_cep := null; end if;
  if v_uf is not null and length(v_uf) <> 2 then v_uf := null; end if;
  perform seguranca.agir_como(p_usuario);
  insert into public.clientes (tipo, nome, nome_fantasia, documento, email, telefone, cnae, inscricao_estadual,
                               cep, logradouro, numero, complemento, bairro, cidade, uf, cnpj_consultado_em,
                               status, origem, corretor_responsavel_id, criado_por, observacoes)
  values (v_tipo, v_nome, nullif(left(trim(coalesce(p ->> 'nome_fantasia', '')), 200), ''), v_doc,
          nullif(lower(trim(coalesce(p ->> 'email', ''))), ''), nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''),
          nullif(left(coalesce(p ->> 'cnae', ''), 200), ''), nullif(left(trim(coalesce(p ->> 'inscricao_estadual', '')), 30), ''),
          v_cep, nullif(left(trim(coalesce(p ->> 'logradouro', '')), 200), ''), nullif(left(trim(coalesce(p ->> 'numero', '')), 20), ''),
          nullif(left(trim(coalesce(p ->> 'complemento', '')), 100), ''), nullif(left(trim(coalesce(p ->> 'bairro', '')), 100), ''),
          nullif(left(trim(coalesce(p ->> 'cidade', '')), 100), ''), v_uf,
          case when v_tipo = 'pj' then now() end,
          'prospect', 'prospeccao', v_corretor, p_usuario,
          left('Prospect cadastrado pelo e-mail: ' || coalesce(p ->> 'assunto', ''), 1000))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.email_criar_prospect(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.email_criar_prospect(uuid, jsonb) to service_role;

-- "Cliente desde": início da primeira apólice, só quando estiver em branco.
create or replace function seguranca.cliente_desde_pela_apolice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.inicio_vigencia is not null then
    update public.clientes c
       set cliente_desde = (select min(a.inicio_vigencia) from public.apolices a where a.cliente_id = c.id)
     where c.id = new.cliente_id and c.cliente_desde is null;
  end if;
  return null;
end;
$$;
revoke all on function seguranca.cliente_desde_pela_apolice() from public, anon, authenticated;
create trigger apolices_cliente_desde after insert on public.apolices
  for each row execute function seguranca.cliente_desde_pela_apolice();
