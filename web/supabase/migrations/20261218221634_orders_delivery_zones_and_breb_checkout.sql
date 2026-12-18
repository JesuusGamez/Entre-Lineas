create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  fee integer not null check (fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.delivery_zones enable row level security;
grant select on public.delivery_zones to anon, authenticated;
grant insert, update, delete on public.delivery_zones to authenticated;
create policy "Active delivery zones are public" on public.delivery_zones for select to anon, authenticated using (is_active or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "Admins manage delivery zones" on public.delivery_zones for all to authenticated using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')) with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 120),
  customer_phone text not null check (char_length(trim(customer_phone)) between 7 and 30),
  delivery_address text not null check (char_length(trim(delivery_address)) between 5 and 500),
  delivery_zone_id uuid not null references public.delivery_zones(id) on delete restrict,
  delivery_zone_name text not null,
  payment_method text not null check (payment_method in ('cash_on_delivery','breb_transfer')),
  payment_status text not null default 'pending' check (payment_status in ('pending','pending_verification','paid','rejected','refunded')),
  status text not null default 'pending' check (status in ('pending','confirmed','preparing','shipped','delivered','cancelled')),
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null check (delivery_fee >= 0),
  total integer not null check (total = subtotal + delivery_fee),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders enable row level security;
grant select on public.orders to authenticated;
create policy "Customers see own orders or admins see all" on public.orders for select to authenticated using (user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "Admins update orders" on public.orders for update to authenticated using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')) with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  variant_label text not null default '',
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total = unit_price * quantity)
);
alter table public.order_items enable row level security;
grant select on public.order_items to authenticated;
create policy "Customers see own order items or admins see all" on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))));

create or replace function public.place_store_order(p_lines jsonb, p_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_payment_method text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid(); v_zone record; v_line record; v_product record;
  v_subtotal integer := 0; v_order_id uuid; v_payment_status text; v_count integer := 0;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if p_payment_method not in ('cash_on_delivery','breb_transfer') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 20 then raise exception 'invalid_cart'; end if;
  if char_length(trim(coalesce(p_customer_name,''))) not between 2 and 120 or char_length(trim(coalesce(p_customer_phone,''))) not between 7 and 30 or char_length(trim(coalesce(p_delivery_address,''))) not between 5 and 500 then raise exception 'invalid_customer_details'; end if;
  select id, name, fee into v_zone from public.delivery_zones where id = p_zone_id and is_active = true;
  if not found then raise exception 'invalid_delivery_zone'; end if;
  for v_line in select x.product_id, sum(x.quantity)::integer as quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 50 then raise exception 'invalid_quantity'; end if;
    select id, name, variant_label, price, stock, status into v_product from public.products where id = v_line.product_id for update;
    if not found or v_product.status <> 'active' then raise exception 'product_unavailable'; end if;
    if v_product.stock < v_line.quantity then raise exception 'insufficient_stock'; end if;
    v_subtotal := v_subtotal + (v_product.price::integer * v_line.quantity); v_count := v_count + 1;
  end loop;
  if v_count = 0 then raise exception 'invalid_cart'; end if;
  v_payment_status := case when p_payment_method = 'breb_transfer' then 'pending_verification' else 'pending' end;
  insert into public.orders(user_id, customer_name, customer_phone, delivery_address, delivery_zone_id, delivery_zone_name, payment_method, payment_status, subtotal, delivery_fee, total)
    values (v_user_id, trim(p_customer_name), trim(p_customer_phone), trim(p_delivery_address), v_zone.id, v_zone.name, p_payment_method, v_payment_status, v_subtotal, v_zone.fee, v_subtotal + v_zone.fee) returning id into v_order_id;
  for v_line in select x.product_id, sum(x.quantity)::integer as quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    select id, name, variant_label, price into v_product from public.products where id = v_line.product_id;
    insert into public.order_items(order_id, product_id, product_name, variant_label, unit_price, quantity, line_total)
      values (v_order_id, v_product.id, v_product.name, coalesce(v_product.variant_label,''), v_product.price::integer, v_line.quantity, v_product.price::integer * v_line.quantity);
    update public.products set stock = stock - v_line.quantity where id = v_line.product_id;
  end loop;
  return v_order_id;
end;
$$;
revoke all on function public.place_store_order(jsonb,uuid,text,text,text,text) from public, anon;
grant execute on function public.place_store_order(jsonb,uuid,text,text,text,text) to authenticated;
