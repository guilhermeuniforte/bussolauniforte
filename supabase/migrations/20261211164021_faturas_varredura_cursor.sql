-- Módulo 25.3.1 — a varredura diária das caixas continua de onde parou (D158).
-- Caixa grande não termina numa rodada; sem guardar a posição, a varredura recomeçava sempre e
-- tomava o tempo da leitura da fila.
alter table public.integracoes_outlook add column faturas_varredura_cursor text;
comment on column public.integracoes_outlook.faturas_varredura_cursor is
  'Posição da varredura do dia: "entrada|<link>" ou "enviados|<link>" (vazio = começar).';
