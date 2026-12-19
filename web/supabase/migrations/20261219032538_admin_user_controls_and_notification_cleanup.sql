begin;

alter table public.profiles add column if not exists is_blocked boolean not null default false;

create or replace function private.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is null or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and not p.is_blocked
  );
$$;
revoke all on function private.is_active_user() from public;
grant execute on function private.is_active_user() to anon, authenticated;

create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'::public.app_role and not p.is_blocked
  );
$$;

drop function public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, email text, full_name text, role text, created_at timestamptz, is_blocked boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select private.is_admin()) then raise exception 'insufficient_privilege' using errcode = '42501'; end if;
  return query
    select u.id, coalesce(u.email, ''), coalesce(p.full_name, ''), p.role::text, p.created_at, p.is_blocked
    from auth.users u join public.profiles p on p.id = u.id
    order by p.created_at desc;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_set_user_blocked(p_user_id uuid, p_is_blocked boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_role text;
begin
  if not (select private.is_admin()) then raise exception 'insufficient_privilege' using errcode = '42501'; end if;
  if p_user_id = (select auth.uid()) and p_is_blocked then raise exception 'cannot_block_self' using errcode = '22023'; end if;
  select role::text into v_role from public.profiles where id = p_user_id for update;
  if v_role is null then raise exception 'profile_not_found' using errcode = 'P0002'; end if;
  if v_role = 'admin' and p_is_blocked then raise exception 'demote_admin_first' using errcode = '22023'; end if;
  update public.profiles set is_blocked = p_is_blocked, updated_at = now() where id = p_user_id;
  if p_is_blocked then delete from auth.sessions where user_id = p_user_id; end if;
end;
$$;
revoke all on function public.admin_set_user_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_blocked(uuid, boolean) to authenticated;

-- Public catalog stays public, while signed-in suspended users lose access.
drop policy if exists "Public can view active categories" on public.categories;
create policy "Public can view active categories" on public.categories for select to anon, authenticated
  using ((select private.is_active_user()) and (is_active or (select private.is_admin())));
drop policy if exists "Admins can insert categories" on public.categories;
create policy "Admins can insert categories" on public.categories for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "Admins can update categories" on public.categories;
create policy "Admins can update categories" on public.categories for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Admins can delete categories" on public.categories;
create policy "Admins can delete categories" on public.categories for delete to authenticated using ((select private.is_admin()));

drop policy if exists "Public can view active products" on public.products;
create policy "Public can view active products" on public.products for select to anon, authenticated
  using ((select private.is_active_user()) and (status = 'active'::public.product_status or (select private.is_admin())));
drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products" on public.products for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products" on public.products for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products" on public.products for delete to authenticated using ((select private.is_admin()));

drop policy if exists "Customers can read their own profile" on public.profiles;
create policy "Customers can read their own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) and (select private.is_active_user()));
drop policy if exists "Customers can update their own name" on public.profiles;
create policy "Customers can update their own name" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active_user()))
  with check (id = (select auth.uid()) and (select private.is_active_user()));

drop policy if exists "Active delivery zones are public" on public.delivery_zones;
create policy "Active delivery zones are public" on public.delivery_zones for select to anon, authenticated
  using ((select private.is_active_user()) and (is_active or (select private.is_admin())));
drop policy if exists "Admins manage delivery zones" on public.delivery_zones;
create policy "Admins manage delivery zones" on public.delivery_zones for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

drop policy if exists "Customers see own orders or admins see all" on public.orders;
create policy "Customers see own orders or admins see all" on public.orders for select to authenticated
  using ((select private.is_active_user()) and (user_id = (select auth.uid()) or (select private.is_admin())));
drop policy if exists "Customers see own order items or admins see all" on public.order_items;
create policy "Customers see own order items or admins see all" on public.order_items for select to authenticated
  using ((select private.is_active_user()) and exists (
    select 1 from public.orders o where o.id = order_items.order_id and (o.user_id = (select auth.uid()) or (select private.is_admin()))
  ));

drop policy if exists "Users see their own notifications" on public.order_notifications;
create policy "Users see their own notifications" on public.order_notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));
drop policy if exists "Users mark their own notifications read" on public.order_notifications;
create policy "Users mark their own notifications read" on public.order_notifications for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()))
  with check (user_id = (select auth.uid()) and (select private.is_active_user()));
grant delete on public.order_notifications to authenticated;
drop policy if exists "Users clear their own notifications" on public.order_notifications;
create policy "Users clear their own notifications" on public.order_notifications for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_user()));

create or replace function private.prevent_blocked_order_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not (select private.is_active_user()) then
    raise exception 'account_blocked' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists prevent_blocked_order_write on public.orders;
create trigger prevent_blocked_order_write before insert or update on public.orders
  for each row execute function private.prevent_blocked_order_write();

commit;
