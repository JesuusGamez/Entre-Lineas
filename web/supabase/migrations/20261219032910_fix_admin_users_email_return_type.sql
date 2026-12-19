create or replace function public.admin_list_users()
returns table (id uuid, email text, full_name text, role text, created_at timestamptz, is_blocked boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select private.is_admin()) then raise exception 'insufficient_privilege' using errcode = '42501'; end if;
  return query
    select u.id, coalesce(u.email, '')::text, coalesce(p.full_name, '')::text, p.role::text, p.created_at, p.is_blocked
    from auth.users u join public.profiles p on p.id = u.id
    order by p.created_at desc;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
