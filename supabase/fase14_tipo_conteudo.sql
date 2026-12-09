-- Fase 14: tipo de cada conteúdo salvo (texto, aula, mapa mental, Feynman, Cornell...).
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

alter table public.conteudos_estudo add column if not exists tipo text not null default 'texto';
