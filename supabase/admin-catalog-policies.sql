-- BANGTAN+ · Migración segura para perfil y permisos de catálogo
-- Ejecutar UNA VEZ en Supabase > SQL Editor > New query.
-- No contiene claves ni modifica/elimina los datos existentes.

-- Compatibilidad entre el esquema inicial (display_name) y el código (username).
alter table public.profiles add column if not exists username text;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'display_name'
  ) then
    execute 'update public.profiles set username = coalesce(username, display_name) where username is null';
  end if;
end $$;

-- Lectura del catálogo para cualquier usuario autenticado.
drop policy if exists "catalog read authenticated" on public.series;
create policy "catalog read authenticated"
  on public.series for select to authenticated using (true);

drop policy if exists "seasons read authenticated" on public.seasons;
create policy "seasons read authenticated"
  on public.seasons for select to authenticated using (true);

drop policy if exists "episodes read authenticated" on public.episodes;
create policy "episodes read authenticated"
  on public.episodes for select to authenticated using (true);

-- Solo cuentas cuyo perfil tiene role='admin' pueden modificar el catálogo.
drop policy if exists "admins insert series" on public.series;
create policy "admins insert series" on public.series for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins update series" on public.series;
create policy "admins update series" on public.series for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins delete series" on public.series;
create policy "admins delete series" on public.series for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins insert seasons" on public.seasons;
create policy "admins insert seasons" on public.seasons for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins update seasons" on public.seasons;
create policy "admins update seasons" on public.seasons for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins delete seasons" on public.seasons;
create policy "admins delete seasons" on public.seasons for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins insert episodes" on public.episodes;
create policy "admins insert episodes" on public.episodes for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins update episodes" on public.episodes;
create policy "admins update episodes" on public.episodes for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "admins delete episodes" on public.episodes;
create policy "admins delete episodes" on public.episodes for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
