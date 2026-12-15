-- Módulo 41 (correção): o caso em Em andamento continua nascendo de todo e-mail recebido (o cliente
-- pode vir da apólice ou do sinistro); na releitura, o pendente que ganhou cliente também abre o caso.
drop trigger emails_processados_andamento on public.emails_processados;
create trigger emails_processados_andamento after insert on public.emails_processados
  for each row when (new.categoria in ('endosso', 'renovacao', 'cotacao', 'sinistro'))
  execute function seguranca.andamento_de_email_recebido();
create trigger emails_processados_andamento_releitura after update of cliente_id on public.emails_processados
  for each row when (old.cliente_id is null and new.cliente_id is not null
                     and new.categoria in ('endosso', 'renovacao', 'cotacao', 'sinistro'))
  execute function seguranca.andamento_de_email_recebido();
