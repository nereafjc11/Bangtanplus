-- BANGTAN+ · esquema inicial para Supabase
-- Ejecuta en Supabase > SQL Editor. No pegues la service_role key en el navegador.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'ARMY',
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now()
);
create table if not exists public.series (
  id text primary key,
  title text not null,
  slug text unique,
  description text,
  category text not null,
  cover_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.seasons (
  id bigint generated always as identity primary key,
  series_id text not null references public.series(id) on delete cascade,
  title text not null,
  season_number integer not null,
  unique(series_id, season_number)
);
create table if not exists public.episodes (
  id bigint generated always as identity primary key,
  season_id bigint references public.seasons(id) on delete cascade,
  series_id text not null references public.series(id) on delete cascade,
  title text not null,
  episode_number integer not null,
  duration_seconds integer,
  source_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.watch_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id bigint not null references public.episodes(id) on delete cascade,
  position_seconds integer not null default 0,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(user_id, episode_id)
);
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  series_id text not null references public.series(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, series_id)
);

alter table public.profiles enable row level security;
alter table public.series enable row level security;
alter table public.seasons enable row level security;
alter table public.episodes enable row level security;
alter table public.watch_progress enable row level security;
alter table public.favorites enable row level security;

-- Cada persona solo puede leer/editar su propio perfil.
create policy "profile read own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profile update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Catálogo visible solo a usuarios autenticados.
create policy "catalog read authenticated" on public.series for select to authenticated using (true);
create policy "seasons read authenticated" on public.seasons for select to authenticated using (true);
create policy "episodes read authenticated" on public.episodes for select to authenticated using (true);
-- Favoritos y progreso aislados por usuario.
create policy "progress own all" on public.watch_progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "favorites own all" on public.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Importante: no se habilitan escrituras públicas al catálogo.
-- La administración real debe hacerse desde un backend seguro que valide profiles.role='admin'.
