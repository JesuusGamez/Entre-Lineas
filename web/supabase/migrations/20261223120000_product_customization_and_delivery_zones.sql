-- Customer supplied specifications and reference images for customised products.
alter table public.products
  add column if not exists customization_enabled boolean not null default false,
  add column if not exists customization_fields text[] not null default '{}',
  add column if not exists customization_image_required boolean not null default false;

alter table public.order_items
  add column if not exists customization_data jsonb not null default '{}'::jsonb,
  add column if not exists reference_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-references', 'order-references', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Customers upload own order references" on storage.objects;
create policy "Customers upload own order references" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-references' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Customers and admins view order references" on storage.objects;
create policy "Customers and admins view order references" on storage.objects for select to authenticated
  using (bucket_id = 'order-references' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_admin())
  ));

create or replace function public.place_store_order(p_lines jsonb, p_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_payment_method text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid(); v_zone record; v_line record; v_product record;
  v_subtotal integer := 0; v_order_id uuid; v_count integer := 0;
  v_discount numeric(5,2); v_price integer; v_held integer; v_field text;
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if p_payment_method not in ('cash_on_delivery','breb_transfer') then raise exception 'invalid_payment_method'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 20 then raise exception 'invalid_cart'; end if;
  if char_length(trim(coalesce(p_customer_name,''))) not between 2 and 120 or char_length(trim(coalesce(p_customer_phone,''))) not between 7 and 30 or char_length(trim(coalesce(p_delivery_address,''))) not between 5 and 500 then raise exception 'invalid_customer_details'; end if;
  if (select count(distinct x.product_id) from jsonb_to_recordset(p_lines) as x(product_id uuid)) <> jsonb_array_length(p_lines) then raise exception 'duplicate_product'; end if;
  select id, name, fee into v_zone from public.delivery_zones where id = p_zone_id and is_active = true;
  if not found then raise exception 'invalid_delivery_zone'; end if;
  for v_line in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer, customization_data jsonb, reference_path text) order by product_id loop
    if v_line.product_id is null or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 50 then raise exception 'invalid_quantity'; end if;
    select p.id, p.name, p.variant_label, p.price, p.stock, p.status, p.discount_percent,
      c.discount_percent as category_discount, parent.discount_percent as parent_discount,
      c.is_active as category_active, coalesce(parent.is_active,true) as parent_active,
      p.customization_enabled, p.customization_fields, p.customization_image_required
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id
      where p.id=v_line.product_id for update of p;
    if not found or v_product.status <> 'active' or not v_product.category_active or not v_product.parent_active then raise exception 'product_unavailable'; end if;
    select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and not o.stock_committed and o.status not in ('cancelled','delivered');
    if v_product.stock - v_held < v_line.quantity then raise exception 'insufficient_stock'; end if;
    if v_product.customization_enabled then
      if jsonb_typeof(coalesce(v_line.customization_data, '{}'::jsonb)) <> 'object' then raise exception 'invalid_customization'; end if;
      foreach v_field in array v_product.customization_fields loop
        if char_length(trim(coalesce(v_line.customization_data ->> v_field,''))) = 0 then raise exception 'customization_field_required'; end if;
      end loop;
      if v_product.customization_image_required and coalesce(v_line.reference_path,'') = '' then raise exception 'customization_image_required'; end if;
      if coalesce(v_line.reference_path,'') <> '' and split_part(v_line.reference_path,'/',1) <> v_user_id::text then raise exception 'invalid_reference_path'; end if;
    elsif coalesce(v_line.reference_path,'') <> '' or coalesce(v_line.customization_data, '{}'::jsonb) <> '{}'::jsonb then
      raise exception 'customization_not_allowed';
    end if;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    v_subtotal := v_subtotal + v_price * v_line.quantity; v_count := v_count + 1;
  end loop;
  if v_count = 0 then raise exception 'invalid_cart'; end if;
  insert into public.orders(user_id, customer_name, customer_phone, delivery_address, delivery_zone_id, delivery_zone_name, payment_method, payment_status, subtotal, delivery_fee, total)
    values (v_user_id, trim(p_customer_name), trim(p_customer_phone), trim(p_delivery_address), v_zone.id, v_zone.name, p_payment_method, 'pending', v_subtotal, v_zone.fee, v_subtotal + v_zone.fee) returning id into v_order_id;
  for v_line in select * from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer, customization_data jsonb, reference_path text) order by product_id loop
    select p.id, p.name, p.variant_label, p.price, p.discount_percent, c.discount_percent as category_discount, parent.discount_percent as parent_discount
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
    v_discount := case when v_product.discount_percent > 0 then v_product.discount_percent when v_product.category_discount > 0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
    v_price := round(v_product.price * (1 - v_discount / 100))::integer;
    insert into public.order_items(order_id, product_id, product_name, variant_label, unit_price, original_unit_price, discount_percent, quantity, line_total, customization_data, reference_path)
      values (v_order_id, v_product.id, v_product.name, coalesce(v_product.variant_label,''), v_price, v_product.price::integer, v_discount, v_line.quantity, v_price * v_line.quantity, coalesce(v_line.customization_data,'{}'::jsonb), nullif(v_line.reference_path,''));
  end loop;
  insert into public.order_notifications(user_id, order_id, title, message)
    select id, v_order_id, 'Nuevo pedido por revisar', 'Se registró un pedido nuevo. Revisa la forma de pago y el inventario en el panel.' from public.profiles where role='admin';
  return v_order_id;
end;
$$;
revoke all on function public.place_store_order(jsonb,uuid,text,text,text,text) from public, anon;
grant execute on function public.place_store_order(jsonb,uuid,text,text,text,text) to authenticated;

-- Import the current Santa Marta delivery tariff. Names and prices are taken from the supplied workbook.
do $$
declare z record;
begin
  for z in select * from (values
    ('1 de Mayo',4000),('7 de Agosto',6500),('8 de Diciembre',7500),('11 de Noviembre',6500),('12 de Octubre',10000),('13 de Junio',6500),('17 de Diciembre',7000),('20 de Enero',4000),('20 de Julio',8000),('20 de Octubre',5500),
    ('Alambique',7000),('Alfonso López',6500),('Alto Las Delicias',7500),('Alto de las Delicias',7500),('Alto de Santa Cruz',7000),('Andrea Carolina',7000),('Bastidas',7500),('Bavaria',5500),('Bella Vista',6500),('Bolivariana',5500),('Bolívar',6500),('Boston',5500),('Boulevard del Río',5000),('Campo Alegre',7500),('Cantilito',9000),('Centro',6500),('Centro Histórico',7000),('César Mendoza',8000),('Chimila I',7500),('Ciudad del Sol',7000),('Ciudad Equidad',11500),('Ciudadela 29 de Julio',4500),('Colón',7000),('Concepción',5000),('Concepción 1',5500),('Concepción II',6500),('Corea',4500),('Cristo Rey',14000),('Cundí',6500),('Delicias',7000),
    ('Edgardo Vives',7500),('El Bosque',6500),('El Carmen',5000),('El Cisne',9500),('El Chico',9500),('El Parque',6500),('El Pando',4000),('El Pradito',5000),('El Prado',7500),('El Refugio',8000),('El Reposo',7500),('El Rosario',10000),('El Trébol',5500),('El Yucal',6500),('Galicia',7500),('Gaira',11500),('Gaira Sur',13000),('Gairamar',12000),('Garagoa',9000),('Jardín',7000),('La Esperanza',6500),('La Estrella',7500),('La Magdalena',12000),('La Quemada',13000),('La Tenería',6500),('Las Acacias',4500),('Las Américas',4500),('Las Colonias',4500),('Las Delicias',7000),('Las Malvinas',6500),('Las Vegas',6500),('Los Alcázares',7000),('Los Ángeles',7000),('Los Cocos',7500),('Los Naranjos',6500),('Los Trupillos',7000),('Loma Fresca',5500),('Manzanares',5000),('Mamatoco',6500),('María Cristina',7500),('María Eugenia',4000),('Martinete',5000),('Miramar',7000),('Miraflores',6500),('Minuto de Dios',7500),('Modelo',11000),('Murujuy',11500),('Nacho Vives',9000),('Nueva Colombia',6500),('Nueva Galicia',7500),('Nueva Granada',6500),('Nueva Mansión',8000),('Nueva Venecia',9000),('Olaya Herrera',7000),('Ondas del Caribe',7500),('Pastrana',4500),('Pescaito',7500),('Pueblito',7000),('Rodadero',11500),('Rodadero Reservado',13000),('San Fernando',8000),('San Francisco',8000),('San Jorge',9000),('San José del Sur',5000),('San Martín',8000),('Santa Ana',4000),('Santa Cecilia',7000),('Santa Fe',7500),('Santa Helena',7000),('Santa Lucía',7500),('Santa Marta',6500),('Santa Rita',8000),('Santa Catalina',7000),('Santafé',7500),('Silvia Rosa',7500),('Tairona',7500),('Tamacá',10000),('Taminaca I',5500),('Taminaca II',6500),('Villa Berlín',12000),('Villa del Mar',7000),('Villa Ely',7500),('Villa Italia',8000),('Villa Rosmery',12000),('Villa Sara',7500),('Villa Toledo',7500),('Villa Trinidad',7500),('Villa U',8000),('Urbanización El Parque',6500),('Urbanización El Río',5500),('Urbanización Rodrigo Ahumada',6500),('Urbanización Salguero',13000),('Urbanización Villas de Alejandría',5500),('Zarabanda',11500),('La Paz',16500),('Bello Horizonte',16500),('Pozos Colorados',15500),('Don Jaca',22000),('Taganga',11500),('Bonda',18000),('Minca',32500),('Guachaca',58500)
  ) as rates(name, fee)
  loop
    update public.delivery_zones set fee=z.fee, is_active=true, updated_at=now() where lower(trim(name))=lower(trim(z.name));
    if not found then insert into public.delivery_zones(name,fee,is_active) values(z.name,z.fee,true); end if;
  end loop;
end;
$$;
