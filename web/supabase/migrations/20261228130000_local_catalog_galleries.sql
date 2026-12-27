alter table public.products add column if not exists catalog_gallery text[] not null default '{}';
