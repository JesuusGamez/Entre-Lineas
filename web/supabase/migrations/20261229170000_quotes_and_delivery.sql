alter table public.products add column if not exists quote_required boolean not null default false;
alter table public.products add column if not exists lead_business_days integer not null default 0 check (lead_business_days between 0 and 365);
update public.products set quote_required = true, customization_fields = '{}', customization_image_required = false where customization_enabled;
with recursive snack_categories as (
 select id from public.categories where slug = 'pasabocas-y-antojos' and parent_id is null
 union all
 select c.id from public.categories c join snack_categories s on c.parent_id = s.id
)
update public.products set lead_business_days = 1 where category_id in (select id from snack_categories);


update public.products set quote_required = true where name = 'Caja Dulcera • 12 Unidades' and category_id in (select id from public.categories where slug = 'decoracion-y-eventos' and parent_id is null);
