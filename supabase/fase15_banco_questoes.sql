-- Fase 15: Banco de questões (questões extraídas de PDFs de provas e listas) para montar simulados.
-- Rode este arquivo UMA vez no SQL Editor do Supabase.

create table if not exists public.banco_questoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topico_id uuid references public.topicos (id) on delete set null,
  fonte text,
  tipo text not null check (tipo in ('multipla', 'certo_errado')),
  enunciado text not null,
  alternativas jsonb not null,
  correta int not null check (correta >= 0),
  -- true: o gabarito veio do PDF; false: foi a IA que resolveu (conferir)
  gabarito_pdf boolean not null default false,
  explicacao text,
  chave text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists banco_questoes_usuario on public.banco_questoes (user_id, created_at desc) where deleted_at is null;
create index if not exists banco_questoes_chave on public.banco_questoes (user_id, chave);

alter table public.banco_questoes enable row level security;

drop policy if exists "proprio usuario" on public.banco_questoes;
create policy "proprio usuario" on public.banco_questoes
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      topico_id is null
      or exists (select 1 from public.topicos t where t.id = topico_id and t.user_id = auth.uid())
    )
  );
