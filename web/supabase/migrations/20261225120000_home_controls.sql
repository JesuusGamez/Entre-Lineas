alter table public.categories add column if not exists icon_key text not null default 'generic';
update public.categories set icon_key=case slug
  when 'joyeria-y-accesorios' then 'diamond'
  when 'moda-y-vestuario' then 'shirt'
  when 'detalles-y-regalos' then 'gift'
  when 'decoracion-y-eventos' then 'balloons'
  when 'papeleria' then 'book'
  when 'manualidades-y-creatividad' then 'craft'
  else coalesce(nullif(icon_key,''),'generic') end
where parent_id is null;

create table if not exists public.home_slides (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 180),
  image_url text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.home_slides enable row level security;
grant select on public.home_slides to anon,authenticated;
grant insert,update,delete on public.home_slides to authenticated;
drop policy if exists "Public sees active home slides" on public.home_slides;
create policy "Public sees active home slides" on public.home_slides for select to anon,authenticated using (is_active);
drop policy if exists "Admins manage home slides" on public.home_slides;
create policy "Admins manage home slides" on public.home_slides for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

insert into public.home_slides(title,image_url,sort_order,is_active)
select seed.title,seed.image_url,seed.sort_order,true from (values
  ('Productos, detalles y servicios en un solo lugar.','/images/hero-scene.jpg',0),
  ('Papelería bonita para tus ideas de cada día.','/images/hero-2.jpg',1),
  ('Detalles especiales, elegidos para ti.','/images/hero-3.jpg',2)
) as seed(title,image_url,sort_order)
where not exists(select 1 from public.home_slides);
