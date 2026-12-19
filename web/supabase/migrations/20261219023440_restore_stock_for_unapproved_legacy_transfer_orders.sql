with pending_orders as (
  select id from public.orders
  where status='pending' and payment_method='breb_transfer' and payment_status='pending_verification' and stock_committed=true
)
update public.products p
set stock=p.stock+oi.quantity
from public.order_items oi
join pending_orders po on po.id=oi.order_id
where oi.product_id=p.id;

update public.orders
set stock_committed=false,updated_at=now()
where status='pending' and payment_method='breb_transfer' and payment_status='pending_verification' and stock_committed=true;
