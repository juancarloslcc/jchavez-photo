-- =====================================================================
--  jchavez.photo — Fotos de la página y Galería
--  Pegar TODO en Supabase → SQL Editor → New query → Run
--  (El archivo supabase.sql anterior ya debe estar ejecutado.)
-- =====================================================================

-- ---------- Carpeta de fotos (pública para ver, solo el admin sube) ----------
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do update set public = true;

drop policy if exists "fotos admin sube"   on storage.objects;
drop policy if exists "fotos admin cambia" on storage.objects;
drop policy if exists "fotos admin borra"  on storage.objects;
create policy "fotos admin sube" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.is_admin());
create policy "fotos admin cambia" on storage.objects
  for update to authenticated using (bucket_id = 'fotos' and public.is_admin());
create policy "fotos admin borra" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.is_admin());

-- ---------- Fotos fijas de la página principal ----------
create table if not exists public.site_photos (
  slot       text primary key check (slot in ('portada','port1','port2','port3','gala')),
  path       text not null,
  updated_at timestamptz not null default now()
);

-- ---------- Galería ----------
create table if not exists public.gallery (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  path       text not null,          -- foto grande (para verla a pantalla completa)
  thumb      text not null,          -- versión ligera (para la cuadrícula)
  w          int not null,
  h          int not null,
  title      text check (title is null or char_length(title) <= 140),
  position   int not null default 0
);
create index if not exists gallery_position_idx on public.gallery (position);

alter table public.site_photos enable row level security;
alter table public.gallery     enable row level security;

-- Todos pueden VER; solo el admin cambia
drop policy if exists "ver fotos pagina" on public.site_photos;
create policy "ver fotos pagina" on public.site_photos for select to anon, authenticated using (true);
drop policy if exists "admin fotos pagina" on public.site_photos;
create policy "admin fotos pagina" on public.site_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ver galeria" on public.gallery;
create policy "ver galeria" on public.gallery for select to anon, authenticated using (true);
drop policy if exists "admin galeria" on public.gallery;
create policy "admin galeria" on public.gallery
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Reordenar la galería de una sola vez (solo admin)
create or replace function public.reorder_gallery(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  update public.gallery g set position = x.ord
    from unnest(p_ids) with ordinality as x(id, ord)
   where g.id = x.id;
end $$;

grant select on public.site_photos, public.gallery to anon, authenticated;
grant insert, update, delete on public.site_photos, public.gallery to authenticated;
grant execute on function public.reorder_gallery(uuid[]) to authenticated;
