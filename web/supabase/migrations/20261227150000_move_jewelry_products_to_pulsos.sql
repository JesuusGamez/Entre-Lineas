with jewelry as (
  select id from public.categories where slug = 'joyeria-y-accesorios' and parent_id is null
), gold as (
  select id from public.categories where slug = 'oro-laminado'
), moved_category as (
  update public.categories category
  set parent_id = gold.id, updated_at = now()
  from gold, jewelry
  where category.slug = 'pulsos' and category.parent_id = jewelry.id
  returning category.id
), target as (
  select id from moved_category
  union all
  select category.id from public.categories category, gold
  where category.slug = 'pulsos' and category.parent_id = gold.id
  limit 1
), moved_products as (
  update public.products product
  set category_id = target.id, updated_at = now()
  from gold, target
  where product.category_id = gold.id
  returning product.id
)
select
  (select id from target) as pulses_category_id,
  (select count(*) from moved_products) as products_moved;
