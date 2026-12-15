-- Fase 18: Plano de estudo até a prova (preferências por concurso).
-- O plano em si é calculado na hora a partir do edital, então se ajusta sozinho quando você atrasa ou adianta.
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

create table if not exists public.planos_prova (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  concurso_id uuid not null references public.concursos (id) on delete cascade,
  dias_semana int[] not null default '{1,2,3,4,5,6}',
  minutos_dia int not null default 120 check (minutos_dia between 15 and 960),
  margem_final int not null default 7 check (margem_final between 0 and 60),
  updated_at timestamptz not null default now(),
  unique (concurso_id)
);

alter table public.planos_prova enable row level security;

drop policy if exists "proprio usuario" on public.planos_prova;
create policy "proprio usuario" on public.planos_prova
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.concursos c where c.id = concurso_id and c.user_id = auth.uid())
  );
