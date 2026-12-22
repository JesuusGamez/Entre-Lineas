-- Category artwork and per-design inventory for products with several physical designs.
alter table public.categories add column if not exists image_path text;

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  image_path text,
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, name)
);
create index if not exists product_variants_product_listing_idx on public.product_variants(product_id, sort_order, name);
alter table public.product_variants enable row level security;
grant select on public.product_variants to anon, authenticated;
grant insert, update, delete on public.product_variants to authenticated;
drop policy if exists "Public sees active product designs" on public.product_variants;
create policy "Public sees active product designs" on public.product_variants for select to anon, authenticated
  using (is_active and exists(select 1 from public.products p where p.id=product_id and p.status='active'));
drop policy if exists "Admins manage product designs" on public.product_variants;
create policy "Admins manage product designs" on public.product_variants for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create or replace function private.sync_variant_stock_to_product()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_product_id uuid;
begin
  v_product_id:=case when tg_op='DELETE' then old.product_id else new.product_id end;
  update public.products set stock=(select coalesce(sum(stock),0)::integer from public.product_variants where product_id=v_product_id) where id=v_product_id;
  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function private.sync_variant_stock_to_product() from public;
drop trigger if exists sync_product_design_stock on public.product_variants;
create trigger sync_product_design_stock after insert or update of stock,product_id or delete on public.product_variants
for each row execute function private.sync_variant_stock_to_product();

alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
alter table public.store_sale_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

-- Categories can be deleted by admins when empty. Keep orders intact; order items already
-- preserve a product name snapshot and set product_id null when a product is removed.
drop trigger if exists protect_core_categories on public.categories;
create or replace function public.admin_delete_category(p_category_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_category public.categories%rowtype;
begin
  if not (select private.is_admin()) then raise exception 'admin_required'; end if;
  select * into v_category from public.categories where id=p_category_id for update;
  if not found then raise exception 'category_not_found'; end if;
  if exists(select 1 from public.categories where parent_id=p_category_id) then raise exception 'category_has_children'; end if;
  if exists(select 1 from public.products where category_id=p_category_id) then raise exception 'category_has_products'; end if;
  delete from public.categories where id=p_category_id;
end;
$$;
revoke all on function public.admin_delete_category(uuid) from public;
grant execute on function public.admin_delete_category(uuid) to authenticated;

create or replace function public.place_store_order(p_lines jsonb, p_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_payment_method text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid(); v_zone record; v_line record; v_product record; v_variant record; v_field text;
  v_subtotal integer := 0; v_order_id uuid; v_discount numeric(5,2); v_price integer; v_held integer;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if p_payment_method not in ('cash_on_delivery','breb_transfer') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>20 then raise exception 'invalid_cart'; end if;
  if char_length(trim(coalesce(p_customer_name,''))) not between 2 and 120 or char_length(trim(coalesce(p_customer_phone,''))) not between 7 and 30 or char_length(trim(coalesce(p_delivery_address,''))) not between 5 and 500 then raise exception 'invalid_customer_details'; end if;
  if (select count(distinct (x.product_id,x.variant_id)) from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid))<>jsonb_array_length(p_lines) then raise exception 'duplicate_product'; end if;
  select id,name,fee into v_zone from public.delivery_zones where id=p_zone_id and is_active=true;
  if not found then raise exception 'invalid_delivery_zone'; end if;
  for v_line in select * from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer,customization_data jsonb,reference_path text) order by product_id,variant_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity<1 or v_line.quantity>50 then raise exception 'invalid_quantity'; end if;
    select p.id,p.name,p.variant_label,p.price,p.stock,p.status,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,c.is_active category_active,coalesce(parent.is_active,true) parent_active,p.customization_enabled,p.customization_fields,p.customization_image_required
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id for update of p;
    if not found or v_product.status<>'active' or not v_product.category_active or not v_product.parent_active then raise exception 'product_unavailable'; end if;
    if v_line.variant_id is not null then
      select * into v_variant from public.product_variants where id=v_line.variant_id and product_id=v_product.id and is_active=true for update;
      if not found then raise exception 'variant_unavailable'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.variant_id=v_variant.id and not o.stock_committed and o.status not in ('cancelled','delivered');
      if v_variant.stock-v_held<v_line.quantity then raise exception 'insufficient_variant_stock'; end if;
    else
      if exists(select 1 from public.product_variants where product_id=v_product.id and is_active) then raise exception 'variant_required'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and oi.variant_id is null and not o.stock_committed and o.status not in ('cancelled','delivered');
      if v_product.stock-v_held<v_line.quantity then raise exception 'insufficient_stock'; end if;
    end if;
    if v_product.customization_enabled then
      foreach v_field in array v_product.customization_fields loop
        if char_length(trim(coalesce(v_line.customization_data ->> v_field,'')))=0 then raise exception 'customization_field_required'; end if;
      end loop;
      if v_product.customization_image_required and coalesce(v_line.reference_path,'')='' then raise exception 'customization_image_required'; end if;
      if coalesce(v_line.reference_path,'')<>'' and split_part(v_line.reference_path,'/',1)<>v_user_id::text then raise exception 'invalid_reference_path'; end if;
    elsif coalesce(v_line.reference_path,'')<>'' or coalesce(v_line.customization_data,'{}'::jsonb)<>'{}'::jsonb then raise exception 'customization_not_allowed'; end if;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price:=round(v_product.price*(1-v_discount/100))::integer;
    v_subtotal:=v_subtotal+v_price*v_line.quantity;
  end loop;
  insert into public.orders(user_id,customer_name,customer_phone,delivery_address,delivery_zone_id,delivery_zone_name,payment_method,payment_status,subtotal,delivery_fee,total)
    values(v_user_id,trim(p_customer_name),trim(p_customer_phone),trim(p_delivery_address),v_zone.id,v_zone.name,p_payment_method,'pending',v_subtotal,v_zone.fee,v_subtotal+v_zone.fee) returning id into v_order_id;
  for v_line in select * from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer,customization_data jsonb,reference_path text) order by product_id,variant_id loop
    select p.id,p.name,p.variant_label,p.price,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount into v_product
      from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price:=round(v_product.price*(1-v_discount/100))::integer;
    if v_line.variant_id is not null then select * into v_variant from public.product_variants where id=v_line.variant_id; end if;
    insert into public.order_items(order_id,product_id,variant_id,product_name,variant_label,unit_price,original_unit_price,discount_percent,quantity,line_total,customization_data,reference_path)
      values(v_order_id,v_product.id,v_line.variant_id,v_product.name,case when v_line.variant_id is null then coalesce(v_product.variant_label,'') else v_variant.name end,v_price,v_product.price::integer,v_discount,v_line.quantity,v_price*v_line.quantity,coalesce(v_line.customization_data,'{}'::jsonb),nullif(v_line.reference_path,''));
  end loop;
  insert into public.order_notifications(user_id,order_id,title,message) select id,v_order_id,'Nuevo pedido por revisar','Se registró un pedido nuevo. Revisa la forma de pago y el inventario en el panel.' from public.profiles where role='admin';
  return v_order_id;
end;
$$;
revoke all on function public.place_store_order(jsonb,uuid,text,text,text,text) from public,anon;
grant execute on function public.place_store_order(jsonb,uuid,text,text,text,text) to authenticated;

create or replace function public.admin_review_order(p_order_id uuid,p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_stock integer;
begin
  if not (select private.is_admin()) then raise exception 'admin_required'; end if;
  if p_decision not in ('approve','reject') then raise exception 'invalid_decision'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.status<>'pending' then raise exception 'order_not_pending'; end if;
  if p_decision='reject' then
    if v_order.payment_status='paid' then raise exception 'payment_already_approved'; end if;
    update public.orders set status='cancelled',payment_status='rejected',updated_at=now() where id=p_order_id;
    insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,'Compra cancelada','No pudimos confirmar tu compra. Si ya enviaste el dinero, contáctanos para revisar el pago y coordinar la devolución.');
    return;
  end if;
  if v_order.payment_method='breb_transfer' and v_order.payment_status<>'pending_verification' then raise exception 'transfer_not_reported'; end if;
  if v_order.payment_method='cash_on_delivery' and v_order.payment_status<>'pending' then raise exception 'invalid_cash_order'; end if;
  if v_order.payment_method='breb_transfer' and not v_order.stock_committed then
    for v_item in select product_id,variant_id,quantity from public.order_items where order_id=p_order_id loop
      if v_item.variant_id is null then select stock into v_stock from public.products where id=v_item.product_id for update;
      else select stock into v_stock from public.product_variants where id=v_item.variant_id for update; end if;
      if v_stock is null or v_stock<v_item.quantity then raise exception 'insufficient_stock_at_approval'; end if;
    end loop;
    update public.product_variants v set stock=v.stock-oi.quantity,updated_at=now() from public.order_items oi where oi.order_id=p_order_id and oi.variant_id=v.id;
    update public.products p set stock=p.stock-oi.quantity from public.order_items oi where oi.order_id=p_order_id and oi.variant_id is null and oi.product_id=p.id;
    update public.orders set stock_committed=true where id=p_order_id;
  end if;
  if v_order.payment_method='breb_transfer' then update public.orders set payment_status='paid',status='confirmed',stock_committed=true,updated_at=now() where id=p_order_id;
  else update public.orders set status='confirmed',updated_at=now() where id=p_order_id; end if;
  insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,'Compra aprobada','Tu compra fue confirmada y ya estamos preparando tu pedido.');
end;
$$;
revoke all on function public.admin_review_order(uuid,text) from public,anon;
grant execute on function public.admin_review_order(uuid,text) to authenticated;

create or replace function public.admin_update_order(p_order_id uuid,p_status text,p_payment_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_stock integer;
begin
  if not (select private.is_admin()) then raise exception 'admin_required'; end if;
  if p_status not in ('pending','confirmed','preparing','shipped','delivered') or p_payment_status not in ('pending','pending_verification','paid','rejected','refunded') then raise exception 'invalid_status'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.status='cancelled' then raise exception 'order_unavailable'; end if;
  if v_order.payment_method='breb_transfer' then
    if v_order.payment_status<>'paid' and p_status is distinct from v_order.status then raise exception 'payment_not_approved'; end if;
    if p_payment_status in ('paid','rejected') and v_order.payment_status not in ('paid','rejected') then raise exception 'use_approve_or_reject_action'; end if;
    if v_order.payment_status='paid' and p_payment_status<>'paid' then raise exception 'payment_already_confirmed'; end if;
  elsif p_status='delivered' and not v_order.stock_committed then
    for v_item in select product_id,variant_id,quantity from public.order_items where order_id=p_order_id loop
      if v_item.variant_id is null then select stock into v_stock from public.products where id=v_item.product_id for update;
      else select stock into v_stock from public.product_variants where id=v_item.variant_id for update; end if;
      if v_stock is null or v_stock<v_item.quantity then raise exception 'insufficient_stock_at_delivery'; end if;
    end loop;
    update public.product_variants v set stock=v.stock-oi.quantity,updated_at=now() from public.order_items oi where oi.order_id=p_order_id and oi.variant_id=v.id;
    update public.products p set stock=p.stock-oi.quantity from public.order_items oi where oi.order_id=p_order_id and oi.variant_id is null and oi.product_id=p.id;
    update public.orders set stock_committed=true where id=p_order_id;
    p_payment_status:='paid';
  end if;
  update public.orders set status=p_status,payment_status=p_payment_status,updated_at=now() where id=p_order_id;
  if p_status is distinct from v_order.status or p_payment_status is distinct from v_order.payment_status then
    insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,
      case when p_status='delivered' then 'Pedido entregado' when p_status='shipped' then 'Pedido en camino' else 'Actualización de tu pedido' end,
      case when p_status='delivered' then 'Tu pedido fue entregado. ¡Gracias por comprar en Entre Líneas!' when p_status='shipped' then 'Tu pedido ya está en camino.' else 'El estado de tu pedido cambió a: '||p_status||'.' end);
  end if;
end;
$$;
revoke all on function public.admin_update_order(uuid,text,text) from public,anon;
grant execute on function public.admin_update_order(uuid,text,text) to authenticated;

create or replace function public.admin_register_physical_sale(p_lines jsonb,p_payment_method text default 'physical')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid:=auth.uid(); v_line record; v_product record; v_variant public.product_variants%rowtype; v_sale_id uuid; v_total integer:=0; v_held integer; v_discount numeric(5,2); v_price integer;
begin
  if v_user_id is null or not (select private.is_admin()) then raise exception 'admin_required'; end if;
  if p_payment_method not in ('physical','cash','transfer','other') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>30 then raise exception 'invalid_sale'; end if;
  for v_line in select x.product_id,x.variant_id,sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer) group by x.product_id,x.variant_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity<1 or v_line.quantity>100 then raise exception 'invalid_quantity'; end if;
    select p.id,p.name,p.variant_label,p.price,p.stock,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,coalesce(parent.name,c.name) root_name
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id for update of p;
    if not found then raise exception 'product_not_found'; end if;
    if v_line.variant_id is not null then
      select * into v_variant from public.product_variants where id=v_line.variant_id and product_id=v_product.id and is_active for update;
      if not found then raise exception 'variant_unavailable'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.variant_id=v_variant.id and not o.stock_committed and o.status not in ('cancelled','delivered');
      if v_variant.stock-v_held<v_line.quantity then raise exception 'insufficient_variant_stock'; end if;
    else
      if exists(select 1 from public.product_variants where product_id=v_product.id and is_active) then raise exception 'variant_required'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and oi.variant_id is null and not o.stock_committed and o.status not in ('cancelled','delivered');
      if v_product.stock-v_held<v_line.quantity then raise exception 'insufficient_stock'; end if;
    end if;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price:=round(v_product.price*(1-v_discount/100))::integer; v_total:=v_total+v_price*v_line.quantity;
  end loop;
  insert into public.store_sales(total,payment_method,created_by) values(v_total,p_payment_method,v_user_id) returning id into v_sale_id;
  for v_line in select x.product_id,x.variant_id,sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer) group by x.product_id,x.variant_id loop
    select p.id,p.name,p.variant_label,p.price,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,coalesce(parent.name,c.name) root_name into v_product
      from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price:=round(v_product.price*(1-v_discount/100))::integer;
    if v_line.variant_id is not null then select * into v_variant from public.product_variants where id=v_line.variant_id; end if;
    insert into public.store_sale_items(sale_id,product_id,variant_id,product_name,category_name,unit_price,quantity,line_total)
      values(v_sale_id,v_product.id,v_line.variant_id,v_product.name||case when v_line.variant_id is not null then ' · '||v_variant.name when coalesce(v_product.variant_label,'')<>'' then ' · '||v_product.variant_label else '' end,v_product.root_name,v_price,v_line.quantity,v_price*v_line.quantity);
    if v_line.variant_id is not null then update public.product_variants set stock=stock-v_line.quantity,updated_at=now() where id=v_line.variant_id;
    else update public.products set stock=stock-v_line.quantity where id=v_product.id; end if;
  end loop;
  return v_sale_id;
end;
$$;
revoke all on function public.admin_register_physical_sale(jsonb,text) from public;
grant execute on function public.admin_register_physical_sale(jsonb,text) to authenticated;
