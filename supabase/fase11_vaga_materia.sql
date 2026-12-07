-- Fase 11: vaga (cargo) de cada matéria. Vazio = matéria comum a todas as vagas.
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

alter table public.materias add column if not exists cargo text;
