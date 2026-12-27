-- Normalizar las descripciones importadas conservando los detalles de origen.
update public.products p
set description = p.name || '. Pieza en ' ||
  lower(substring(p.description from '^[^.]+ de (Oro laminado|Plata 925)')) || '. ' ||
  trim(regexp_replace(regexp_replace(p.description, '^[^.]+[.]\s*', ''),
    'Diseño indicado para (hombre|mujer)[.]', 'Estilo para \1.')),
  updated_at = now()
where p.status='active' and p.image_path like '/images/kintsugi/%'
  and p.description ~ '^[^.]+ de (Oro laminado|Plata 925)';

-- Las medidas que varían se consultan en el selector de variantes.
update public.products p set
  description = trim(regexp_replace(p.description, 'Largo: [^.]+[.]\s*', '', 'g')),
  updated_at=now()
where p.status='active' and p.image_path like '/images/kintsugi/%'
  and exists(select 1 from public.product_variants v where v.product_id=p.id)
  and (select count(distinct substring(q.description from 'Largo: ([^.]+)'))
       from public.products q where q.name=p.name and q.category_id=p.category_id and q.image_path=p.image_path)>1;
