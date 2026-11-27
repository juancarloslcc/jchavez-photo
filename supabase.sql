-- =====================================================================
--  jchavez.photo — Base de datos de la agenda
--  Pegar TODO en Supabase → SQL Editor → New query → Run
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.reservations (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  fecha       date not null,
  jornada     text not null check (jornada in ('Mañana','Tarde','Noche')),
  paquete     text not null check (paquete in ('esencial','signature','legacy','grupal')),
  universidad text not null check (char_length(universidad) between 2 and 160),
  nombre      text not null check (char_length(nombre) between 2 and 120),
  whatsapp    text not null check (char_length(whatsapp) between 8 and 20),
  correo      text not null check (correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  estado      text not null default 'pendiente' check (estado in ('pendiente','confirmada','cancelada')),
  hora        time,
  confirmed_at timestamptz
);
create index if not exists reservations_fecha_idx on public.reservations (fecha);

create table if not exists public.blocked_slots (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fecha      date not null,
  jornada    text check (jornada in ('Mañana','Tarde','Noche')),  -- vacío = día completo
  nota       text
);
create index if not exists blocked_fecha_idx on public.blocked_slots (fecha);

-- Quién puede entrar al panel
create table if not exists public.admins (
  email text primary key
);

-- ---------- Seguridad (RLS) ----------
alter table public.reservations  enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.admins        enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- Solo el fotógrafo (admin) puede ver y editar reservas y bloqueos.
-- El público NO puede leer nombres, teléfonos ni correos.
drop policy if exists "admin reservas" on public.reservations;
create policy "admin reservas" on public.reservations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin bloqueos" on public.blocked_slots;
create policy "admin bloqueos" on public.blocked_slots
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin ve admins" on public.admins;
create policy "admin ve admins" on public.admins
  for select to authenticated using (public.is_admin());

-- ---------- Disponibilidad pública (sin datos personales) ----------
create or replace function public.get_availability(p_from date, p_to date)
returns table (fecha date, jornada text, tipo text)
language sql stable security definer set search_path = public as $$
  select r.fecha, r.jornada, 'reserva'::text from public.reservations r
   where r.estado = 'confirmada' and r.fecha between p_from and p_to
  union all
  select b.fecha, coalesce(b.jornada, 'Día'), 'bloqueo'::text from public.blocked_slots b
   where b.fecha between p_from and p_to;
$$;

-- ---------- ¿Está libre esa jornada? ----------
create or replace function public.slot_free(p_fecha date, p_jornada text, p_ignore uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select
    not exists (select 1 from public.blocked_slots b
                 where b.fecha = p_fecha and (b.jornada is null or b.jornada = p_jornada))
    and not exists (select 1 from public.reservations r
                 where r.fecha = p_fecha and r.jornada = p_jornada and r.estado = 'confirmada'
                   and (p_ignore is null or r.id <> p_ignore))
    and (select count(*) from public.reservations r
          where r.fecha = p_fecha and r.estado = 'confirmada'
            and (p_ignore is null or r.id <> p_ignore)) < 2;   -- máximo 2 por día
$$;

-- ---------- Crear solicitud (público) ----------
create or replace function public.create_reservation(
  p_fecha date, p_jornada text, p_paquete text, p_universidad text,
  p_nombre text, p_whatsapp text, p_correo text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if p_fecha < (now() at time zone 'America/Guatemala')::date then
    raise exception 'FECHA_PASADA';
  end if;
  if not public.slot_free(p_fecha, p_jornada) then
    raise exception 'NO_DISPONIBLE';
  end if;
  insert into public.reservations (fecha, jornada, paquete, universidad, nombre, whatsapp, correo)
  values (p_fecha, p_jornada, p_paquete, trim(p_universidad), trim(p_nombre), trim(p_whatsapp), lower(trim(p_correo)))
  returning id into new_id;
  return new_id;
end $$;

-- ---------- Confirmar anticipo (solo admin) ----------
create or replace function public.confirm_reservation(p_id uuid, p_hora time)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reservations;
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  select * into r from public.reservations where id = p_id;
  if not found then raise exception 'NO_EXISTE'; end if;
  if not public.slot_free(r.fecha, r.jornada, r.id) then raise exception 'NO_DISPONIBLE'; end if;
  update public.reservations
     set estado = 'confirmada', hora = p_hora, confirmed_at = now()
   where id = p_id;
end $$;

-- ---------- Permisos ----------
-- Tablas: solo usuarios con sesión (y RLS limita al admin). El público no tiene acceso directo.
revoke all on public.reservations, public.blocked_slots, public.admins from anon;
grant select, insert, update, delete on public.reservations, public.blocked_slots to authenticated;
grant select on public.admins to authenticated;
revoke all on function public.slot_free(date, text, uuid) from public, anon;
grant execute on function public.get_availability(date, date) to anon, authenticated;
grant execute on function public.create_reservation(date, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.confirm_reservation(uuid, time) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- =====================================================================
--  ÚLTIMO PASO (después de crear el usuario del fotógrafo en
--  Authentication → Users), cambia el correo y ejecuta solo esta línea:
--
--  insert into public.admins (email) values ('juancarloslcc@gmail.com');
-- =====================================================================
