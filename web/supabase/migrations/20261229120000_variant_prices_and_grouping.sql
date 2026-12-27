-- Precio opcional por variante, conservando el precio general como valor predeterminado.
alter table public.product_variants add column if not exists price numeric(12,2) check (price >= 0);

CREATE OR REPLACE FUNCTION public.admin_register_physical_sale(p_lines jsonb, p_payment_method text DEFAULT 'physical'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user_id uuid:=auth.uid(); v_line record; v_product record; v_variant public.product_variants%rowtype; v_sale_id uuid; v_total integer:=0; v_held integer; v_discount numeric(5,2); v_price integer;
  v_base_price numeric;
begin
if v_user_id is null or not (select private.is_admin()) then raise exception 'admin_required'; end if;
if p_payment_method not in ('physical','cash','transfer','other') then raise exception 'invalid_payment_method'; end if;
if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>30 then raise exception 'invalid_sale'; end if;
for v_line in select x.product_id,x.variant_id,sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer) group by x.product_id,x.variant_id loop
if v_line.product_id is null or v_line.quantity is null or v_line.quantity<1 or v_line.quantity>100 then raise exception 'invalid_quantity'; end if;
select p.id,p.name,p.variant_label,p.price,p.stock,p.unlimited_stock,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,coalesce(parent.name,c.name) root_name
into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id for update of p;
if not found then raise exception 'product_not_found'; end if;
if v_line.variant_id is not null then
select * into v_variant from public.product_variants where id=v_line.variant_id and product_id=v_product.id and is_active for update;
if not found then raise exception 'variant_unavailable'; end if;
select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.variant_id=v_variant.id and not o.stock_committed and o.status not in ('cancelled','delivered');
if not v_product.unlimited_stock and v_variant.stock-v_held<v_line.quantity then raise exception 'insufficient_variant_stock'; end if;
else
if exists(select 1 from public.product_variants where product_id=v_product.id and is_active) then raise exception 'variant_required'; end if;
select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and oi.variant_id is null and not o.stock_committed and o.status not in ('cancelled','delivered');
if not v_product.unlimited_stock and v_product.stock-v_held<v_line.quantity then raise exception 'insufficient_stock'; end if;
end if;
v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
v_base_price:=v_product.price;
    if v_line.variant_id is not null then
      select coalesce(price,v_base_price) into v_base_price from public.product_variants
      where id=v_line.variant_id and product_id=v_product.id;
    end if;
    v_price:=round(v_base_price*(1-v_discount/100))::integer; v_total:=v_total+v_price*v_line.quantity;
end loop;
insert into public.store_sales(total,payment_method,created_by) values(v_total,p_payment_method,v_user_id) returning id into v_sale_id;
for v_line in select x.product_id,x.variant_id,sum(x.quantity)::integer quantity from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer) group by x.product_id,x.variant_id loop
select p.id,p.name,p.variant_label,p.price,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,coalesce(parent.name,c.name) root_name into v_product
from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id where p.id=v_line.product_id;
v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount else coalesce(v_product.parent_discount,0) end;
v_base_price:=v_product.price;
    if v_line.variant_id is not null then
      select coalesce(price,v_base_price) into v_base_price from public.product_variants
      where id=v_line.variant_id and product_id=v_product.id;
    end if;
    v_price:=round(v_base_price*(1-v_discount/100))::integer;
if v_line.variant_id is not null then select * into v_variant from public.product_variants where id=v_line.variant_id; end if;
insert into public.store_sale_items(sale_id,product_id,variant_id,product_name,category_name,unit_price,quantity,line_total)
values(v_sale_id,v_product.id,v_line.variant_id,v_product.name||case when v_line.variant_id is not null then ' · '||v_variant.name when coalesce(v_product.variant_label,'')<>'' then ' · '||v_product.variant_label else '' end,v_product.root_name,v_price,v_line.quantity,v_price*v_line.quantity);
if not v_product.unlimited_stock then
if v_line.variant_id is not null then update public.product_variants set stock=stock-v_line.quantity,updated_at=now() where id=v_line.variant_id;
else update public.products set stock=stock-v_line.quantity where id=v_product.id; end if;
end if;
end loop;
return v_sale_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.place_store_order(p_lines jsonb, p_zone_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_payment_method text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_zone record;
  v_line record;
  v_product record;
  v_variant record;
  v_variant_name text;
  v_field text;
  v_subtotal integer := 0;
  v_order_id uuid;
  v_discount numeric(5,2);
  v_price integer;
  v_base_price numeric;
  v_held integer;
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
    select p.id,p.name,p.variant_label,p.price,p.stock,p.unlimited_stock,p.status,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,root.discount_percent root_discount,c.is_active category_active,coalesce(parent.is_active,true) parent_active,coalesce(root.is_active,true) root_active,p.customization_enabled,p.customization_fields,p.customization_image_required
      into v_product from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id left join public.categories root on root.id=parent.parent_id where p.id=v_line.product_id for update of p;
    if not found or v_product.status<>'active' or not v_product.category_active or not v_product.parent_active or not v_product.root_active then raise exception 'product_unavailable'; end if;
    if v_line.variant_id is not null then
      select * into v_variant from public.product_variants where id=v_line.variant_id and product_id=v_product.id and is_active=true for update;
      if not found then raise exception 'variant_unavailable'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.variant_id=v_variant.id and not o.stock_committed and o.status not in ('cancelled','delivered');
      if not v_product.unlimited_stock and v_variant.stock-v_held<v_line.quantity then raise exception 'insufficient_variant_stock'; end if;
    else
      if exists(select 1 from public.product_variants where product_id=v_product.id and is_active) then raise exception 'variant_required'; end if;
      select coalesce(sum(oi.quantity),0)::integer into v_held from public.order_items oi join public.orders o on o.id=oi.order_id where oi.product_id=v_product.id and oi.variant_id is null and not o.stock_committed and o.status not in ('cancelled','delivered');
      if not v_product.unlimited_stock and v_product.stock-v_held<v_line.quantity then raise exception 'insufficient_stock'; end if;
    end if;
    if v_product.customization_enabled then
      foreach v_field in array v_product.customization_fields loop
        if char_length(trim(coalesce(v_line.customization_data ->> v_field,'')))=0 then raise exception 'customization_field_required'; end if;
      end loop;
      if v_product.customization_image_required and coalesce(v_line.reference_path,'')='' then raise exception 'customization_image_required'; end if;
      if coalesce(v_line.reference_path,'')<>'' and split_part(v_line.reference_path,'/',1)<>v_user_id::text then raise exception 'invalid_reference_path'; end if;
    elsif coalesce(v_line.reference_path,'')<>'' or coalesce(v_line.customization_data,'{}'::jsonb)<>'{}'::jsonb then
      raise exception 'customization_not_allowed';
    end if;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount when v_product.parent_discount>0 then v_product.parent_discount else coalesce(v_product.root_discount,0) end;
    v_base_price:=v_product.price;
    if v_line.variant_id is not null then
      select coalesce(price,v_base_price) into v_base_price from public.product_variants
      where id=v_line.variant_id and product_id=v_product.id;
    end if;
    v_price:=round(v_base_price*(1-v_discount/100))::integer;
    v_subtotal:=v_subtotal+v_price*v_line.quantity;
  end loop;

  insert into public.orders(user_id,customer_name,customer_phone,delivery_address,delivery_zone_id,delivery_zone_name,payment_method,payment_status,subtotal,delivery_fee,total)
    values(v_user_id,trim(p_customer_name),trim(p_customer_phone),trim(p_delivery_address),v_zone.id,v_zone.name,p_payment_method,'pending',v_subtotal,v_zone.fee,v_subtotal+v_zone.fee) returning id into v_order_id;

  for v_line in select * from jsonb_to_recordset(p_lines) as x(product_id uuid,variant_id uuid,quantity integer,customization_data jsonb,reference_path text) order by product_id,variant_id loop
    select p.id,p.name,p.variant_label,p.price,p.discount_percent,c.discount_percent category_discount,parent.discount_percent parent_discount,root.discount_percent root_discount into v_product
      from public.products p join public.categories c on c.id=p.category_id left join public.categories parent on parent.id=c.parent_id left join public.categories root on root.id=parent.parent_id where p.id=v_line.product_id;
    v_discount:=case when v_product.discount_percent>0 then v_product.discount_percent when v_product.category_discount>0 then v_product.category_discount when v_product.parent_discount>0 then v_product.parent_discount else coalesce(v_product.root_discount,0) end;
    v_base_price:=v_product.price;
    if v_line.variant_id is not null then
      select coalesce(price,v_base_price) into v_base_price from public.product_variants
      where id=v_line.variant_id and product_id=v_product.id;
    end if;
    v_price:=round(v_base_price*(1-v_discount/100))::integer;
    v_variant_name:=coalesce(v_product.variant_label,'');
    if v_line.variant_id is not null then
      select name into v_variant_name from public.product_variants where id=v_line.variant_id;
    end if;
    insert into public.order_items(order_id,product_id,variant_id,product_name,variant_label,unit_price,original_unit_price,discount_percent,quantity,line_total,customization_data,reference_path)
      values(v_order_id,v_product.id,v_line.variant_id,v_product.name,v_variant_name,v_price,v_base_price::integer,v_discount,v_line.quantity,v_price*v_line.quantity,coalesce(v_line.customization_data,'{}'::jsonb),nullif(v_line.reference_path,''));
  end loop;

  insert into public.order_notifications(user_id,order_id,title,message)
    select id,v_order_id,'Nuevo pedido por revisar','Se registró un pedido nuevo. Revisa la forma de pago y el inventario en el panel.' from public.profiles where role='admin';
  return v_order_id;
end;
$function$;

-- Agrupar las presentaciones importadas que comparten nombre, categoría y fotografía.
do $group$
begin
  create temporary table _el_groups on commit drop as
  select name,category_id,image_path,(array_agg(id order by price,created_at,id))[1] as keep_id
  from public.products p
  where status='active' and image_path like '/images/kintsugi/%' and coalesce(variant_label,'')<>''
    and not exists(select 1 from public.product_variants v where v.product_id=p.id)
  group by name,category_id,image_path
  having count(*)>1 and count(*)=count(distinct variant_label);
  create temporary table _el_members on commit drop as
  select p.id,p.name,p.variant_label,p.price,p.stock,g.keep_id
  from public.products p join _el_groups g on g.name=p.name and g.category_id=p.category_id and g.image_path=p.image_path
  where p.status='active' and coalesce(p.variant_label,'')<>'';
  insert into public.product_variants(product_id,name,stock,price,sort_order)
  select keep_id,
    case when name ~* '^(anillo|argolla)' and variant_label ~ '^[0-9]+$' then 'Talla '||variant_label else variant_label end,
    stock,price,
    (row_number() over(partition by keep_id order by length(variant_label),variant_label)-1)::integer
  from _el_members;
  update public.products p set price=m.min_price,variant_label='',
    description=regexp_replace(p.description,'Medida: [^.]+[.]\s*','', 'g')||' Consulta las medidas disponibles en las opciones del producto.',
    updated_at=now()
  from (select keep_id,min(price) min_price from _el_members group by keep_id) m
  where p.id=m.keep_id;
  update public.products p set status='archived',updated_at=now()
  from _el_members m where p.id=m.id and m.id<>m.keep_id;
  update public.products set status='archived',updated_at=now()
  where status='active' and (image_path is null or btrim(image_path)='');
end
$group$;
