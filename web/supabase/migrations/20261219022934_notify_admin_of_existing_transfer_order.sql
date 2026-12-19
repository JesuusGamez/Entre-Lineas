insert into public.order_notifications(user_id,order_id,title,message)
select p.id,o.id,'Transferencia pendiente de revisión','Hay un pedido de una versión anterior de la tienda marcado para verificación. Confirma con el cliente si ya transfirió antes de aprobar.'
from public.orders o cross join public.profiles p
where p.role='admin' and o.status='pending' and o.payment_method='breb_transfer' and o.payment_status='pending_verification'
and not exists(select 1 from public.order_notifications n where n.user_id=p.id and n.order_id=o.id and n.title='Transferencia pendiente de revisión');
