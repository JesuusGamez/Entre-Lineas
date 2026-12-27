create table public.foundation_settings (
 id integer primary key default 1 check (id=1),
 enabled boolean not null default true,
 donation_instructions text not null default '',
 updated_at timestamptz not null default now()
);
insert into public.foundation_settings(id,enabled) values(1,true);
create table public.foundation_posts (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 body text not null,
 media_url text,
 media_type text check(media_type in ('image','video')),
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.foundation_donations (
 id uuid primary key default gen_random_uuid(),
 donor_name text not null,
 email text not null default '',
 amount numeric(12,2) not null check(amount>0),
 reference text not null default '',
 public_name boolean not null default false,
 status text not null default 'pending' check(status in ('pending','confirmed','rejected')),
 created_at timestamptz not null default now(),
 confirmed_at timestamptz
);
create table public.foundation_expenses (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 description text not null default '',
 amount numeric(12,2) not null check(amount>0),
 evidence_url text,
 evidence_type text check(evidence_type in ('image','video')),
 created_at timestamptz not null default now()
);
alter table public.foundation_settings enable row level security;
alter table public.foundation_posts enable row level security;
alter table public.foundation_donations enable row level security;
alter table public.foundation_expenses enable row level security;
grant select on public.foundation_settings,public.foundation_posts,public.foundation_expenses to anon,authenticated;
grant insert on public.foundation_donations to anon,authenticated;
grant select,insert,update,delete on public.foundation_settings,public.foundation_posts,public.foundation_donations,public.foundation_expenses to authenticated;
create policy foundation_settings_read on public.foundation_settings for select using (true);
create policy foundation_settings_admin on public.foundation_settings for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy foundation_posts_read on public.foundation_posts for select using (published and exists(select 1 from public.foundation_settings where enabled));
create policy foundation_posts_admin on public.foundation_posts for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy foundation_donations_submit on public.foundation_donations for insert to anon,authenticated with check (status='pending' and confirmed_at is null and exists(select 1 from public.foundation_settings where enabled));
create policy foundation_donations_admin on public.foundation_donations for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy foundation_expenses_read on public.foundation_expenses for select using (exists(select 1 from public.foundation_settings where enabled));
create policy foundation_expenses_admin on public.foundation_expenses for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create function public.foundation_public_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'raised',coalesce((select sum(amount) from public.foundation_donations where status='confirmed'),0),
  'spent',coalesce((select sum(amount) from public.foundation_expenses),0),
  'donations',coalesce((select jsonb_agg(to_jsonb(d)) from
   (select donor_name,amount,confirmed_at from public.foundation_donations where status='confirmed' and public_name order by confirmed_at desc limit 100) d),'[]'::jsonb)
 );
$$;
revoke all on function public.foundation_public_summary() from public;
grant execute on function public.foundation_public_summary() to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('foundation-media','foundation-media',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']);
create policy foundation_media_read on storage.objects for select using (bucket_id='foundation-media');
create policy foundation_media_insert on storage.objects for insert to authenticated with check (bucket_id='foundation-media' and (select private.is_admin()));
create policy foundation_media_delete on storage.objects for delete to authenticated using (bucket_id='foundation-media' and (select private.is_admin()));
