-- Bandejas de Pasabocas y Antojos proporcionadas por la tienda.
do $$
declare
  category_uuid uuid;
  dedito_uuid uuid;
begin
  select id into strict category_uuid from public.categories where slug='pasabocas-y-antojos' and parent_id is null;
  insert into public.products(category_id,slug,name,description,price,currency,stock,unlimited_stock,image_path,status)
  values
    (category_uuid,'bandeja-deditos-20','Bandeja de deditos · 20 unidades','Bandeja de 20 deditos. Elige la presentación de queso o de queso con bocadillo.',12000,'COP',0,true,'/images/pasabocas/deditos.jpeg','active'),
    (category_uuid,'ojos-de-buey-30','Ojos de buey · 30 unidades','Bandeja de 30 ojos de buey.',15000,'COP',0,true,'/images/pasabocas/ojos-de-buey.jpeg','active'),
    (category_uuid,'empanaditas-carne-molida-20','Empanaditas de carne molida · 20 unidades','Bandeja de 20 empanaditas rellenas de carne molida.',15000,'COP',0,true,'/images/pasabocas/empanaditas.jpeg','active'),
    (category_uuid,'dumplings-carne-molida','Dumplings de carne molida','Bandeja de dumplings rellenos de carne molida.',15000,'COP',0,true,'/images/pasabocas/dumplings.jpeg','active')
  on conflict (slug) do nothing;
  select id into strict dedito_uuid from public.products where slug='bandeja-deditos-20';
  insert into public.product_variants(product_id,name,stock,price,sort_order)
  values (dedito_uuid,'Queso',0,12000,0),(dedito_uuid,'Queso con bocadillo',0,15000,1)
  on conflict (product_id,name) do nothing;
end $$;
