insert into public.home_slides(title,image_url,sort_order,is_active)
select 'Conoce a Moca, la mascota de Entre Líneas.', '/images/moca/moca-banner.webp',
       (select coalesce(max(sort_order),-1)+1 from public.home_slides), true
where not exists(select 1 from public.home_slides where image_url='/images/moca/moca-banner.webp');
