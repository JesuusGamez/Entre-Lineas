-- The owner asked to launch every category already shown on the home page.
-- New categories keep the admin-selected availability default; only current rows change here.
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

-- Also enable currently configured subcategories so product publishing is not blocked.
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
