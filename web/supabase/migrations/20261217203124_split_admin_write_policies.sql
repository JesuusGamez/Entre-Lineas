-- Separate read policies from admin writes to avoid duplicate permissive SELECT rules.
begin;

drop policy "Admins can manage categories" on public.categories;
create policy "Admins can insert categories"
  on public.categories for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins can update categories"
  on public.categories for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins can delete categories"
  on public.categories for delete to authenticated
  using ((select private.is_admin()));

drop policy "Admins can manage products" on public.products;
create policy "Admins can insert products"
  on public.products for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins can update products"
  on public.products for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins can delete products"
  on public.products for delete to authenticated
  using ((select private.is_admin()));

commit;
