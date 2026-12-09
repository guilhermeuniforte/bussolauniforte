-- Contatos do cliente: listas de telefones e e-mails; colunas antigas seguem com o primeiro item.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(5);

insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-0000000000c7', 'pf', 'Cliente Contatos');

-- Gravação pelas colunas antigas (cadastro rápido, Receita) entra na lista.
insert into public.contatos_cliente (id, cliente_id, nome, telefone, whatsapp, email)
values ('20000000-0000-0000-0000-0000000000c7', '10000000-0000-0000-0000-0000000000c7', 'Geral',
        '(31) 3333-0000', '(31) 99999-0000', 'Geral@Exemplo.com');
select is((select cardinality(telefones) from public.contatos_cliente where id = '20000000-0000-0000-0000-0000000000c7'), 2,
  'Telefone e WhatsApp antigos viram a lista de telefones');
select is((select emails from public.contatos_cliente where id = '20000000-0000-0000-0000-0000000000c7'), array['geral@exemplo.com'],
  'E-mail antigo vira a lista de e-mails');

-- Gravação pela lista: repetidos e vazios saem; colunas antigas ficam com o primeiro.
update public.contatos_cliente
   set telefones = array['(31) 98888-0000', '', '(31) 98888-0000', '(31) 97777-0000'],
       emails = array['a@x.com', 'A@X.com', 'b@x.com'], telefone = null, email = null
 where id = '20000000-0000-0000-0000-0000000000c7';
select is((select telefones from public.contatos_cliente where id = '20000000-0000-0000-0000-0000000000c7'),
  array['(31) 98888-0000', '(31) 97777-0000'], 'Lista sem repetidos nem vazios, na ordem');
select is((select telefone || ' ' || email from public.contatos_cliente where id = '20000000-0000-0000-0000-0000000000c7'),
  '(31) 98888-0000 a@x.com', 'Colunas antigas com o primeiro item');

-- Tirar todos os telefones pela tela não traz o antigo de volta.
update public.contatos_cliente set telefones = '{}', telefone = null, whatsapp = null
 where id = '20000000-0000-0000-0000-0000000000c7';
select is((select cardinality(telefones) from public.contatos_cliente where id = '20000000-0000-0000-0000-0000000000c7'), 0,
  'Sem telefones quando a tela apaga todos');

select * from finish();
rollback;
