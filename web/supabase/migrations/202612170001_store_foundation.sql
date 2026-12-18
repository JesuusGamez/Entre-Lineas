-- Entre Líneas: perfiles, categorías, productos y fotografías.
-- La aplicación usa Supabase Auth para las contraseñas. Este esquema protege
-- los roles y el catálogo con Row Level Security (RLS).

begin;

create schema private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create type public.app_role as enum ('customer', 'admin');
create type public.product_status as enum ('draft', 'active', 'archived');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null default '',
  price numeric(12, 2) not null check (price >= 0),
  currency char(3) not null default 'COP' check (currency = 'COP'),
  stock integer not null default 0 check (stock >= 0),
  image_path text,
  status public.product_status not null default 'draft',
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_public_listing_idx
  on public.products (category_id, sort_order, created_at desc)
  where status = 'active';

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.touch_updated_at() from public;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger categories_touch_updated_at
  before update on public.categories
  for each row execute function public.touch_updated_at();
create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

create function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.create_profile_for_auth_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_auth_user();

-- La función es de solo lectura y evita que la política RLS se consulte a sí misma.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'::public.app_role
  );
$$;

revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

create policy "Customers can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "Customers can update their own name"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Public can view active categories"
  on public.categories for select to anon, authenticated
  using (is_active or (select private.is_admin()));
create policy "Admins can manage categories"
  on public.categories for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Public can view active products"
  on public.products for select to anon, authenticated
  using (status = 'active' or (select private.is_admin()));
create policy "Admins can manage products"
  on public.products for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

insert into public.categories (slug, name, description, is_active, sort_order)
values ('papeleria', 'Papelería', 'Cuadernos, organización, escritura y accesorios.', true, 10)
on conflict (slug) do update
set name = excluded.name,
    description = excluded.description,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order;

insert into public.categories (parent_id, slug, name, description, is_active, sort_order)
select parent.id, section.slug, section.name, section.description, true, section.sort_order
from public.categories as parent
cross join (values
  ('cuadernos', 'Cuadernos', 'Libretas y cuadernos para tus ideas.', 10),
  ('organizacion', 'Organización', 'Agendas y herramientas para planear.', 20),
  ('escritura', 'Escritura', 'Plumas, lápices y marcadores.', 30),
  ('accesorios', 'Accesorios', 'Pequeños detalles para tu escritorio.', 40)
) as section(slug, name, description, sort_order)
where parent.slug = 'papeleria'
on conflict (slug) do update
set parent_id = excluded.parent_id,
    name = excluded.name,
    description = excluded.description,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order;

-- Las fotos de los productos son visibles en la tienda; solo administradores
-- pueden cargar, cambiar o borrar archivos dentro del bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Product images are publicly readable"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy "Admins can upload product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select private.is_admin()));
create policy "Admins can update product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (select private.is_admin()))
  with check (bucket_id = 'product-images' and (select private.is_admin()));
create policy "Admins can delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select private.is_admin()));

commit;
