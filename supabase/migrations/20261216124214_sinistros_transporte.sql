-- Módulo 43 — Sinistros de transporte pelos e-mails (16/12/2026, D181). O assunto traz segurado,
-- prejuízo estimado, nº da seguradora, nº da Serra (reguladora) e causa. O sinistro é achado pelo
-- nº da seguradora ou da Serra; se não existir, é aberto na apólice de transporte vigente do
-- cliente (RC-DC para roubo, furto, apropriação, extravio ou desvio; senão RCTR-C).

create or replace function public.email_sinistro_transporte(p_usuario uuid, p_cliente text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_num text := nullif(upper(regexp_replace(coalesce(p ->> 'numeroSeguradora', ''), '[^0-9A-Za-z]', '', 'g')), '');
  v_serra text := nullif(regexp_replace(coalesce(p ->> 'serra', ''), '\D', '', 'g'), '');
  v_prej numeric := nullif(p ->> 'prejuizo', '')::numeric;
  v_causa text := nullif(trim(coalesce(p ->> 'causa', '')), '');
  v_seg text := nullif(trim(coalesce(p ->> 'seguradora', '')), '');
  v_quando date := coalesce((p ->> 'quando')::timestamptz, now())::date;
  v_cliente uuid := nullif(p_cliente, '')::uuid;
  v_desvio boolean := coalesce(v_causa, '') ~* '(ROUBO|FURTO|APROPRIA|EXTRAVIO|DESVIO|DESAPARECIMENTO)';
  s public.sinistros;
  v_apolice uuid;
  v_and uuid;
  v_novo uuid;
begin
  perform seguranca.agir_como(p_usuario);
  -- 1) Sinistro já cadastrado, pelo número da seguradora ou da Serra.
  select * into s from public.sinistros x
   where (v_num is not null and upper(regexp_replace(coalesce(x.numero_sinistro, ''), '[^0-9A-Za-z]', '', 'g')) = v_num)
      or (v_serra is not null and coalesce(x.regulador, '') ~ ('\m' || v_serra || '\M'))
   order by x.criado_em desc limit 1;
  if s.id is not null then
    update public.sinistros set
      numero_sinistro = coalesce(numero_sinistro, v_num),
      regulador = coalesce(regulador, case when v_serra is not null then 'Serra & Company nº ' || v_serra end),
      valor_prejuizo = coalesce(v_prej, valor_prejuizo),
      etapa = case when etapa = 'comunicado' then 'aberto' else etapa end
     where id = s.id;
    insert into public.sinistro_andamentos (sinistro_id, texto, usuario_id)
    values (s.id, left(coalesce(p ->> 'texto', ''), 3000), p_usuario) returning id into v_and;
    return jsonb_build_object('tipo', 'sinistro_atualizado', 'id', s.id, 'andamento', v_and,
                              'cliente_id', s.cliente_id, 'apolice_id', s.apolice_id);
  end if;

  -- 2) Cliente: o do e-mail ou pelo nome do segurado no assunto.
  if v_cliente is null and nullif(p ->> 'segurado', '') is not null then
    v_cliente := seguranca.cliente_por_nome(p ->> 'segurado');
  end if;
  if v_cliente is null then
    return null;
  end if;

  -- 3) Apólice de transporte vigente do cliente (seguradora do assunto quando houver).
  select a.id into v_apolice
    from public.apolices a
    join public.ramos r on r.id = a.ramo_id
    left join public.seguradoras sg on sg.id = a.seguradora_id
   where a.cliente_id = v_cliente and r.grupo = 'transportes' and a.cancelada_em is null
   order by (v_seg is not null and upper(sg.nome) like '%' || upper(v_seg) || '%') desc,
            (v_quando between a.inicio_vigencia and a.fim_vigencia) desc,
            case when v_desvio then (r.nome = 'RC-DC') else (r.nome = 'RCTR-C') end desc,
            a.fim_vigencia desc
   limit 1;
  if v_apolice is null then
    return null;
  end if;

  insert into public.sinistros (apolice_id, cliente_id, responsavel_id, numero_sinistro, etapa, data_ocorrencia,
                                data_aviso_seguradora, descricao, regulador, valor_prejuizo, criado_por)
  values (v_apolice, v_cliente, p_usuario, v_num, 'aberto', v_quando, v_quando,
          left(concat_ws(E'\n', case when v_causa is not null then 'Causa: ' || initcap(lower(v_causa)) end,
                         'Aberto pelo Bússola a partir do e-mail: ' || coalesce(p ->> 'texto', '')), 5000),
          case when v_serra is not null then 'Serra & Company nº ' || v_serra end, v_prej, p_usuario)
  returning id into v_novo;
  return jsonb_build_object('tipo', 'sinistro_criado', 'id', v_novo, 'cliente_id', v_cliente, 'apolice_id', v_apolice);
end;
$$;
revoke all on function public.email_sinistro_transporte(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.email_sinistro_transporte(uuid, text, jsonb) to service_role;
