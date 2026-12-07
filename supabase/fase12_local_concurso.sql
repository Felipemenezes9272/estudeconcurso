-- Fase 12: local do concurso (para o mapa da tela inicial)
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

alter table public.concursos add column if not exists local text;
alter table public.concursos add column if not exists latitude double precision;
alter table public.concursos add column if not exists longitude double precision;
