-- Store economics, physical sales, and configurable home category visibility.
alter table public.categories
  add column if not exists is_core boolean not null default false,
  add column if not exists show_on_home boolean not null default false;

update public.categories
set is_core = true,
    show_on_home = true
where parent_id is null
  and slug in ('joyeria-y-accesorios', 'moda-y-vestuario', 'detalles-y-regalos', 'decoracion-y-eventos', 'papeleria', 'manualidades-y-creatividad');

alter table public.order_items add column if not exists category_name text not null default 'Sin categoría';

create or replace function private.snapshot_order_item_category()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.product_id is not null then
    select coalesce(parent.name, category.name, 'Sin categoría') into new.category_name
    from public.products product
    join public.categories category on category.id = product.category_id
    left join public.categories parent on parent.id = category.parent_id
    where product.id = new.product_id;
  end if;
  return new;
end;
$$;
revoke all on function private.snapshot_order_item_category() from public;
drop trigger if exists order_items_category_snapshot on public.order_items;
create trigger order_items_category_snapshot before insert on public.order_items
for each row execute function private.snapshot_order_item_category();

create table if not exists public.store_sales (
  id uuid primary key default gen_random_uuid(),
  total integer not null check (total >= 0),
  payment_method text not null default 'physical' check (payment_method in ('physical','cash','transfer','other')),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id) on delete restrict
);
create table if not exists public.store_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.store_sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  category_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total = unit_price * quantity)
);
create index if not exists store_sales_created_at_idx on public.store_sales(created_at desc);
create index if not exists store_sale_items_sale_id_idx on public.store_sale_items(sale_id);
alter table public.store_sales enable row level security;
alter table public.store_sale_items enable row level security;
grant select, insert on public.store_sales to authenticated;
grant select, insert on public.store_sale_items to authenticated;
drop policy if exists "Admins manage physical sales" on public.store_sales;
create policy "Admins manage physical sales" on public.store_sales for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Admins manage physical sale items" on public.store_sale_items;
create policy "Admins manage physical sale items" on public.store_sale_items for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create or replace function public.admin_register_physical_sale(p_lines jsonb, p_payment_method text default 'physical')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid();
  v_line record;
  v_product record;
  v_sale_id uuid;
  v_total integer := 0;
  v_held integer;
  v_discount numeric(5,2);
  v_price integer;
begin
  if v_user_id is null or not (select private.is_admin()) then raise exception 'admin_required'; end if;
  if p_payment_method not in ('physical','cash','transfer','other') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 30 then raise exception 'invalid_sale'; end if;

  for v_line in select x.product_id, sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 100 then raise exception 'invalid_quantity'; end if;
    select p.id, p.name, p.variant_label, p.price, p.stock, p.discount_percent, c.name category_name, c.discount_percent category_discount, parent.name parent_name, parent.discount_percent parent_discount
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id for update of p;
    if not found then raise exception 'product_not_found'; end if;
    select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and not o.stock_committed and o.status not in ('cancelled','delivered');
    if v_product.stock-v_held < v_line.quantity then raise exception 'insufficient_stock'; end if;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    v_total := v_total + v_price * v_line.quantity;
  end loop;

  insert into public.store_sales(total,payment_method,created_by) values(v_total,p_payment_method,v_user_id) returning id into v_sale_id;
  for v_line in select x.product_id, sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    select p.id,p.name,p.variant_label,p.price,p.discount_percent,c.name category_name,c.discount_percent category_discount,coalesce(parent.name,c.name) root_name,parent.discount_percent parent_discount
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    insert into public.store_sale_items(sale_id,product_id,product_name,category_name,unit_price,quantity,line_total)
      values(v_sale_id,v_product.id,v_product.name || case when coalesce(v_product.variant_label,'')<>'' then ' · '||v_product.variant_label else '' end,v_product.root_name,v_price,v_line.quantity,v_price*v_line.quantity);
    update public.products set stock=stock-v_line.quantity where id=v_product.id;
  end loop;
  return v_sale_id;
end;
$$;
revoke all on function public.admin_register_physical_sale(jsonb,text) from public;
grant execute on function public.admin_register_physical_sale(jsonb,text) to authenticated;

create or replace function public.admin_delete_category(p_category_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_category public.categories%rowtype;
begin
  if not (select private.is_admin()) then raise exception 'admin_required'; end if;
  select * into v_category from public.categories where id=p_category_id for update;
  if not found then raise exception 'category_not_found'; end if;
  if v_category.is_core then raise exception 'core_category_protected'; end if;
  if exists(select 1 from public.categories where parent_id=p_category_id) then raise exception 'category_has_children'; end if;
  if exists(select 1 from public.products where category_id=p_category_id) then raise exception 'category_has_products'; end if;
  delete from public.categories where id=p_category_id;
end;
$$;
revoke all on function public.admin_delete_category(uuid) from public;
grant execute on function public.admin_delete_category(uuid) to authenticated;

create or replace function private.protect_core_category()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.is_core and tg_op='DELETE' then raise exception 'core_category_protected'; end if;
  if old.is_core and tg_op='UPDATE' and (new.is_core is distinct from true or new.parent_id is not null) then raise exception 'core_category_protected'; end if;
  return case when tg_op='DELETE' then old else new end;
end;
$$;
revoke all on function private.protect_core_category() from public;
drop trigger if exists protect_core_categories on public.categories;
create trigger protect_core_categories before update or delete on public.categories
for each row execute function private.protect_core_category();
