create or replace function public.customer_cancel_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id and user_id=auth.uid() for update;
  if not found or v_order.status <> 'pending' or v_order.payment_status in ('paid','pending_verification') then raise exception 'order_not_cancellable'; end if;
  update public.orders set status='cancelled',updated_at=now() where id=p_order_id;
  insert into public.order_notifications(user_id,order_id,title,message)
    select id,p_order_id,'Pedido cancelado por el cliente','El cliente canceló un pedido pendiente.'
    from public.profiles where role='admin';
end;
$$;
revoke all on function public.customer_cancel_order(uuid) from public,anon;
grant execute on function public.customer_cancel_order(uuid) to authenticated;
