-- Módulo 50: a função do horário comercial (Módulo 49) não pode ser chamada sem login.
revoke all on function seguranca.horario_comercial(timestamptz) from public, anon;
