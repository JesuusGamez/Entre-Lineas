begin;

-- Lista mínima de cuentas y cambio de rol, solo para administradores.
-- La función comprueba el rol dentro de PostgreSQL; no depende de la interfaz.
create or replace function public.admin_list_users()
returns table (id uuid, email text, full_name text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  return query
    select u.id, coalesce(u.email, ''), p.full_name, p.role::text, p.created_at
    from auth.users as u
    join public.profiles as p on p.id = u.id
    order by p.created_at desc;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_role text;
begin
  if not (select private.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  if p_role not in ('customer', 'admin') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if p_user_id = (select auth.uid()) and p_role <> 'admin' then
    raise exception 'cannot_demote_self' using errcode = '22023';
  end if;
  select role::text into current_role from public.profiles where id = p_user_id for update;
  if current_role is null then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if current_role = 'admin' and p_role = 'customer'
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'last_admin' using errcode = '23514';
  end if;
  update public.profiles set role = p_role::public.app_role where id = p_user_id;
end;
$$;
revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

-- Cada formato/variante conserva precio e inventario independiente.
alter table public.products add column if not exists variant_label text not null default '';
create index if not exists products_price_idx on public.products (price) where status = 'active';

commit;
