alter table public.products add column discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
alter table public.categories add column discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
alter table public.order_items alter column product_id drop not null;
alter table public.order_items drop constraint if exists order_items_product_id_fkey;
alter table public.order_items add constraint order_items_product_id_fkey foreign key (product_id) references public.products(id) on delete set null;
alter table public.order_items add column original_unit_price integer not null default 0 check (original_unit_price >= 0);
alter table public.order_items add column discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
update public.order_items set original_unit_price = unit_price where original_unit_price = 0;
alter table public.orders add column stock_committed boolean not null default false;
drop policy if exists "Admins update orders" on public.orders;
revoke update on public.orders from authenticated;

create table public.order_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public.order_notifications enable row level security;
grant select on public.order_notifications to authenticated;
grant update (read_at) on public.order_notifications to authenticated;
create policy "Users see their own notifications" on public.order_notifications for select to authenticated using (user_id = auth.uid());
create policy "Users mark their own notifications read" on public.order_notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.place_store_order(p_lines jsonb, p_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_payment_method text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid(); v_zone record; v_line record; v_product record;
  v_subtotal integer := 0; v_order_id uuid; v_count integer := 0;
  v_discount numeric(5,2); v_price integer; v_held integer;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if p_payment_method not in ('cash_on_delivery','breb_transfer') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 20 then raise exception 'invalid_cart'; end if;
  if char_length(trim(coalesce(p_customer_name,''))) not between 2 and 120 or char_length(trim(coalesce(p_customer_phone,''))) not between 7 and 30 or char_length(trim(coalesce(p_delivery_address,''))) not between 5 and 500 then raise exception 'invalid_customer_details'; end if;
  select id, name, fee into v_zone from public.delivery_zones where id = p_zone_id and is_active = true;
  if not found then raise exception 'invalid_delivery_zone'; end if;
  for v_line in select x.product_id, sum(x.quantity)::integer as quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 50 then raise exception 'invalid_quantity'; end if;
    select p.id, p.name, p.variant_label, p.price, p.stock, p.status, p.discount_percent, c.discount_percent as category_discount, parent.discount_percent as parent_discount, c.is_active as category_active, coalesce(parent.is_active,true) as parent_active
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id
      where p.id=v_line.product_id for update of p;
    if not found or v_product.status <> 'active' or not v_product.category_active or not v_product.parent_active then raise exception 'product_unavailable'; end if;
    select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and not o.stock_committed and o.status not in ('cancelled','delivered');
    if v_product.stock - v_held < v_line.quantity then raise exception 'insufficient_stock'; end if;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    v_subtotal := v_subtotal + v_price * v_line.quantity; v_count := v_count + 1;
  end loop;
  if v_count = 0 then raise exception 'invalid_cart'; end if;
  insert into public.orders(user_id, customer_name, customer_phone, delivery_address, delivery_zone_id, delivery_zone_name, payment_method, payment_status, subtotal, delivery_fee, total)
    values (v_user_id, trim(p_customer_name), trim(p_customer_phone), trim(p_delivery_address), v_zone.id, v_zone.name, p_payment_method, 'pending', v_subtotal, v_zone.fee, v_subtotal + v_zone.fee) returning id into v_order_id;
  for v_line in select x.product_id, sum(x.quantity)::integer as quantity from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer) group by x.product_id order by x.product_id loop
    select p.id, p.name, p.variant_label, p.price, p.discount_percent, c.discount_percent as category_discount, parent.discount_percent as parent_discount
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    insert into public.order_items(order_id, product_id, product_name, variant_label, unit_price, original_unit_price, discount_percent, quantity, line_total)
      values (v_order_id, v_product.id, v_product.name, coalesce(v_product.variant_label,''), v_price, v_product.price::integer, v_discount, v_line.quantity, v_price * v_line.quantity);
  end loop;
  insert into public.order_notifications(user_id, order_id, title, message)
    select id, v_order_id, 'Nuevo pedido por revisar', 'Se registró un pedido nuevo. Revisa la forma de pago y el inventario en el panel.'
    from public.profiles where role='admin';
  return v_order_id;
end;
$$;

create or replace function public.customer_report_transfer(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id and user_id=auth.uid() for update;
  if not found or v_order.payment_method <> 'breb_transfer' or v_order.status <> 'pending' or v_order.payment_status <> 'pending' then raise exception 'order_not_reportable'; end if;
  update public.orders set payment_status='pending_verification', updated_at=now() where id=p_order_id;
  insert into public.order_notifications(user_id,order_id,title,message)
    select id,p_order_id,'Transferencia por verificar','El cliente indicó que ya realizó la transferencia. Verifica el pago antes de aprobar.'
    from public.profiles where role='admin';
end;
$$;

create or replace function public.customer_cancel_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id and user_id=auth.uid() for update;
  if not found or v_order.status <> 'pending' or v_order.payment_status='paid' then raise exception 'order_not_cancellable'; end if;
  update public.orders set status='cancelled',updated_at=now() where id=p_order_id;
  insert into public.order_notifications(user_id,order_id,title,message)
    select id,p_order_id,'Pedido cancelado por el cliente','El cliente canceló un pedido pendiente.'
    from public.profiles where role='admin';
end;
$$;

create or replace function public.admin_review_order(p_order_id uuid,p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_product public.products%rowtype; v_held integer;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and role='admin') then raise exception 'admin_required'; end if;
  if p_decision not in ('approve','reject') then raise exception 'invalid_decision'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.status <> 'pending' then raise exception 'order_not_pending'; end if;
  if p_decision='reject' then
    if v_order.payment_status='paid' then raise exception 'payment_already_approved'; end if;
    update public.orders set status='cancelled',payment_status='rejected',updated_at=now() where id=p_order_id;
    insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,'Compra cancelada','No pudimos confirmar tu compra. Si ya enviaste el dinero, contáctanos para revisar el pago y coordinar la devolución.');
    return;
  end if;
  if v_order.payment_method='breb_transfer' and v_order.payment_status <> 'pending_verification' then raise exception 'transfer_not_reported'; end if;
  if v_order.payment_method='cash_on_delivery' and v_order.payment_status <> 'pending' then raise exception 'invalid_cash_order'; end if;
  for v_item in select product_id,quantity from public.order_items where order_id=p_order_id order by product_id loop
    select * into v_product from public.products where id=v_item.product_id for update;
    if not found then raise exception 'product_unavailable'; end if;
    if v_product.stock < v_item.quantity then raise exception 'insufficient_stock_at_approval'; end if;
  end loop;
  if v_order.payment_method='breb_transfer' then
    update public.products p set stock=p.stock-oi.quantity from public.order_items oi where oi.order_id=p_order_id and oi.product_id=p.id;
    update public.orders set payment_status='paid',status='confirmed',stock_committed=true,updated_at=now() where id=p_order_id;
  else
    update public.orders set status='confirmed',updated_at=now() where id=p_order_id;
  end if;
  insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,'Compra aprobada','Tu compra fue confirmada y ya estamos preparando tu pedido.');
end;
$$;

create or replace function public.admin_update_order(p_order_id uuid,p_status text,p_payment_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_product public.products%rowtype;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and role='admin') then raise exception 'admin_required'; end if;
  if p_status not in ('pending','confirmed','preparing','shipped','delivered') or p_payment_status not in ('pending','pending_verification','paid','rejected','refunded') then raise exception 'invalid_status'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.status='cancelled' then raise exception 'order_unavailable'; end if;
  if v_order.payment_method='breb_transfer' then
    if v_order.payment_status<>'paid' and p_status is distinct from v_order.status then raise exception 'payment_not_approved'; end if;
    if p_payment_status in ('paid','rejected') and v_order.payment_status not in ('paid','rejected') then raise exception 'use_approve_or_reject_action'; end if;
    if v_order.payment_status='paid' and p_payment_status<>'paid' then raise exception 'payment_already_confirmed'; end if;
  else
    if p_payment_status='paid' and p_status<>'delivered' then raise exception 'cash_payment_on_delivery'; end if;
    if p_status='delivered' and not v_order.stock_committed then
      for v_item in select product_id,quantity from public.order_items where order_id=p_order_id order by product_id loop
        select * into v_product from public.products where id=v_item.product_id for update;
        if not found or v_product.stock<v_item.quantity then raise exception 'insufficient_stock_at_delivery'; end if;
      end loop;
      update public.products p set stock=p.stock-oi.quantity from public.order_items oi where oi.order_id=p_order_id and oi.product_id=p.id;
      update public.orders set stock_committed=true where id=p_order_id;
      p_payment_status := 'paid';
    end if;
  end if;
  update public.orders set status=p_status,payment_status=p_payment_status,updated_at=now() where id=p_order_id;
  if p_status is distinct from v_order.status or p_payment_status is distinct from v_order.payment_status then
    insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,
      case when p_status='delivered' then 'Pedido entregado' when p_status='shipped' then 'Pedido en camino' else 'Actualización de tu pedido' end,
      case when p_status='delivered' then 'Tu pedido fue entregado. ¡Gracias por comprar en Entre Líneas!'
      when p_status='shipped' then 'Tu pedido ya está en camino.'
      when p_payment_status='rejected' then 'No pudimos confirmar tu pago. Si transferiste, contáctanos para revisar y coordinar la devolución.'
      else 'El estado de tu pedido cambió a: '||p_status||'.' end);
  end if;
end;
$$;

revoke all on function public.customer_report_transfer(uuid) from public,anon;
revoke all on function public.customer_cancel_order(uuid) from public,anon;
revoke all on function public.admin_review_order(uuid,text) from public,anon;
revoke all on function public.admin_update_order(uuid,text,text) from public,anon;
grant execute on function public.customer_report_transfer(uuid) to authenticated;
grant execute on function public.customer_cancel_order(uuid) to authenticated;
grant execute on function public.admin_review_order(uuid,text) to authenticated;
grant execute on function public.admin_update_order(uuid,text,text) to authenticated;
