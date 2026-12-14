-- Fase 16: de onde veio cada questão do banco ('pdf' = copiada de PDF; 'ia' = gerada pela IA).
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

alter table public.banco_questoes add column if not exists origem text not null default 'pdf';
