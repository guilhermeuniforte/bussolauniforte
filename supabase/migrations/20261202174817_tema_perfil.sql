-- Módulo 2 — preferência de tema salva no perfil (vale em todos os aparelhos).
alter table public.perfis
  add column tema text not null default 'automatico'
  check (tema in ('claro', 'escuro', 'automatico'));

comment on column public.perfis.tema is 'Tema da interface: claro, escuro ou automatico (segue o aparelho).';
