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
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='order_notifications') then
    alter publication supabase_realtime add table public.order_notifications;
  end if;
end $$;
