-- ---------- Despertador (que el proyecto gratis no se pause) ----------
-- Supabase pausa los proyectos gratis después de 7 días sin actividad.
-- Vercel llama una vez por día a /api/despertador, que ejecuta esta función:
-- escribe la hora en una tabla aparte (una sola fila). No toca datos de jugadores.
-- Se puede volver a correr sin romper nada.
create table if not exists public.despertador (
  id int primary key default 1 check (id = 1),
  ultima timestamptz not null default now(),
  veces bigint not null default 0
);
alter table public.despertador enable row level security;
-- Sin reglas (policies): nadie lee ni escribe la tabla directo; solo la función de abajo.

create or replace function public.despertar()
returns timestamptz
language sql
security definer
set search_path = public
as $$
  insert into public.despertador (id, ultima, veces) values (1, now(), 1)
  on conflict (id) do update set ultima = now(), veces = public.despertador.veces + 1
  returning ultima;
$$;
revoke all on function public.despertar() from public;
grant execute on function public.despertar() to anon, authenticated;
