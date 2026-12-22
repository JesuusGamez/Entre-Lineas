-- Create or activate every category shown on the home page.
-- Existing category IDs and product references are preserved by slug upsert.
insert into public.categories (slug, name, description, is_active, sort_order)
values
  ('joyeria-y-accesorios', 'Joyería y accesorios', 'Accesorios y joyería seleccionados.', true, 10),
  ('moda-y-vestuario', 'Moda y vestuario', 'Prendas y complementos.', true, 20),
  ('detalles-y-regalos', 'Detalles y regalos', 'Detalles especiales para regalar.', true, 30),
  ('decoracion-y-eventos', 'Decoración y eventos', 'Decoración y artículos para ocasiones especiales.', true, 40),
  ('papeleria', 'Papelería', 'Cuadernos, organización, escritura y accesorios.', true, 50),
  ('manualidades-y-creatividad', 'Manualidades y creatividad', 'Materiales y herramientas creativas.', true, 60)
on conflict (slug) do update
set name = excluded.name,
    description = excluded.description,
    is_active = true,
    sort_order = excluded.sort_order,
    updated_at = now();

-- Enable current subcategories so product publishing is not blocked.
update public.categories
set is_active = true,
    updated_at = now()
where slug in (
  'joyeria-y-accesorios',
  'moda-y-vestuario',
  'detalles-y-regalos',
  'decoracion-y-eventos',
  'papeleria',
  'manualidades-y-creatividad'
);

update public.categories child
set is_active = true,
    updated_at = now()
where child.parent_id in (
  select id from public.categories
  where slug in (
    'joyeria-y-accesorios',
    'moda-y-vestuario',
    'detalles-y-regalos',
    'decoracion-y-eventos',
    'papeleria',
    'manualidades-y-creatividad'
  )
);
