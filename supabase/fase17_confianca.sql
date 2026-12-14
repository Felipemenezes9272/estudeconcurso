-- Fase 17: confiança antes de responder nos simulados (0 = chutei, 1 = em dúvida, 2 = tenho certeza).
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

alter table public.simulado_questoes add column if not exists confianca smallint check (confianca between 0 and 2);
