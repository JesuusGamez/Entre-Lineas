update public.orders
set stock_committed=true
where status='pending' and payment_method='breb_transfer' and payment_status='pending_verification' and stock_committed=false;

create or replace function public.admin_review_order(p_order_id uuid,p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record; v_product public.products%rowtype;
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
  if not v_order.stock_committed then
    for v_item in select product_id,quantity from public.order_items where order_id=p_order_id order by product_id loop
      select * into v_product from public.products where id=v_item.product_id for update;
      if not found then raise exception 'product_unavailable'; end if;
      if v_product.stock < v_item.quantity then raise exception 'insufficient_stock_at_approval'; end if;
    end loop;
  end if;
  if v_order.payment_method='breb_transfer' then
    if not v_order.stock_committed then
      update public.products p set stock=p.stock-oi.quantity from public.order_items oi where oi.order_id=p_order_id and oi.product_id=p.id;
    end if;
    update public.orders set payment_status='paid',status='confirmed',stock_committed=true,updated_at=now() where id=p_order_id;
  else
    update public.orders set status='confirmed',updated_at=now() where id=p_order_id;
  end if;
  insert into public.order_notifications(user_id,order_id,title,message) values(v_order.user_id,p_order_id,'Compra aprobada','Tu compra fue confirmada y ya estamos preparando tu pedido.');
end;
$$;
revoke all on function public.admin_review_order(uuid,text) from public,anon;
grant execute on function public.admin_review_order(uuid,text) to authenticated;
