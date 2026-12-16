-- Fase 19: limite de uso da IA por usuário (protege a cota gratuita do Gemini).
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

create table if not exists public.uso_ia (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rota text not null,
  created_at timestamptz not null default now()
);

create index if not exists uso_ia_user_data on public.uso_ia (user_id, created_at desc);

alter table public.uso_ia enable row level security;

drop policy if exists "proprio usuario" on public.uso_ia;
create policy "proprio usuario" on public.uso_ia
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
