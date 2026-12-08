-- Fase 13: Arena de Cartões (jogo). Guarda as partidas para recorde, nível e histórico.
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

create table if not exists public.jogo_partidas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pontos int not null check (pontos >= 0 and pontos <= 100000),
  acertos int not null check (acertos >= 0 and acertos <= 200),
  total int not null check (total >= 0 and total <= 200),
  melhor_combo int not null default 0 check (melhor_combo >= 0 and melhor_combo <= 200),
  created_at timestamptz not null default now()
);

create index if not exists jogo_partidas_usuario on public.jogo_partidas (user_id, created_at desc);

alter table public.jogo_partidas enable row level security;

drop policy if exists "proprio usuario" on public.jogo_partidas;
create policy "proprio usuario" on public.jogo_partidas
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
