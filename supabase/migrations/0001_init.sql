create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (char_length(username) between 2 and 50),
  display_name text not null default '' check (char_length(display_name) <= 70),
  avatar_url text,
  created_at timestamptz not null default now()
);
create table public.tracks_cache (
  id text primary key check (id ~ '^(audius|jamendo|itunes|musicbrainz):[A-Za-z0-9.-]{1,64}$'),
  provider text not null check (provider in ('audius','jamendo','itunes','musicbrainz')),
  payload jsonb not null check (octet_length(payload::text) <= 16384 and jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  check (split_part(id, ':', 1) = provider and payload->>'id' = id and payload->>'provider' = provider)
);
create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  cover_url text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  track_id text not null references public.tracks_cache(id),
  position integer not null check (position >= 0),
  added_at timestamptz not null default now(),
  unique (playlist_id, track_id)
);
create table public.liked_tracks (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  track_id text not null references public.tracks_cache(id),
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
create table public.followed_artists (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  artist_id text not null,
  artist_snapshot jsonb not null check (octet_length(artist_snapshot::text) <= 16384),
  created_at timestamptz not null default now(),
  primary key (user_id,artist_id)
);
create table public.saved_albums (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  album_id text not null,
  album_snapshot jsonb not null check (octet_length(album_snapshot::text) <= 16384),
  created_at timestamptz not null default now(),
  primary key (user_id,album_id)
);
create table public.listening_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  track_id text not null references public.tracks_cache(id),
  played_at timestamptz not null default now(),
  duration_played_ms integer not null check (duration_played_ms between 0 and 86400000)
);
create table public.user_settings (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark','light')),
  audio_quality text not null default 'standard' check (audio_quality in ('standard','high')),
  crossfade_seconds integer not null default 0 check (crossfade_seconds between 0 and 12)
);
create table public.recent_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  query text not null check (char_length(trim(query)) between 2 and 100),
  created_at timestamptz not null default now(),
  unique(user_id,query)
);

create index playlists_owner_recent_idx on public.playlists(owner_id,updated_at desc);
create index playlist_tracks_order_idx on public.playlist_tracks(playlist_id,position);
create index playlist_tracks_track_idx on public.playlist_tracks(track_id);
create index liked_tracks_track_idx on public.liked_tracks(track_id);
create index listening_history_track_idx on public.listening_history(track_id);
create index listening_history_user_date_idx on public.listening_history(user_id,played_at desc);

alter table public.profiles enable row level security;
alter table public.tracks_cache enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;
alter table public.liked_tracks enable row level security;
alter table public.followed_artists enable row level security;
alter table public.saved_albums enable row level security;
alter table public.listening_history enable row level security;
alter table public.user_settings enable row level security;
alter table public.recent_searches enable row level security;

create policy profile_read on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy profile_write on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy playlist_read on public.playlists for select using (is_public or owner_id=(select auth.uid()));
create policy playlist_insert on public.playlists for insert to authenticated with check (owner_id=(select auth.uid()));
create policy playlist_update on public.playlists for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy playlist_delete on public.playlists for delete to authenticated using (owner_id=(select auth.uid()));
create policy playlist_track_read on public.playlist_tracks for select using (exists (
  select 1 from public.playlists p where p.id=playlist_id and (p.is_public or p.owner_id=(select auth.uid()))
));
create policy playlist_track_write on public.playlist_tracks for all to authenticated using (exists (
  select 1 from public.playlists p where p.id=playlist_id and p.owner_id=(select auth.uid())
)) with check (exists (
  select 1 from public.playlists p where p.id=playlist_id and p.owner_id=(select auth.uid())
));

do $$
declare tab text;
begin
  foreach tab in array array['liked_tracks','followed_artists','saved_albums','listening_history','user_settings','recent_searches'] loop
    execute format('create policy owner_only on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))', tab);
  end loop;
end $$;

create policy snapshot_playlist_read on public.tracks_cache for select using (
  exists(select 1 from public.playlist_tracks pt where pt.track_id=tracks_cache.id)
);
create policy snapshot_library_read on public.tracks_cache for select to authenticated using (
  exists(select 1 from public.liked_tracks l where l.track_id=tracks_cache.id and l.user_id=(select auth.uid()))
  or exists(select 1 from public.listening_history h where h.track_id=tracks_cache.id and h.user_id=(select auth.uid()))
);

-- Use a narrowly scoped write so PostgreSQL need not expose an unreferenced
-- snapshot to the caller during ON CONFLICT handling.
create function public.record_track_snapshot(snapshot jsonb) returns void language plpgsql security definer
set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign-in required' using errcode='42501'; end if;
  if not (snapshot ?& array['id','provider','title','artists','durationMs','artworkUrl','playbackType','sourceUrl'])
    or jsonb_typeof(snapshot->'artists') <> 'array'
    or jsonb_typeof(snapshot->'durationMs') <> 'number'
    or jsonb_typeof(snapshot->'artworkUrl') <> 'object' then raise exception 'Invalid track snapshot'; end if;
  insert into public.tracks_cache(id,provider,payload)
    values (snapshot->>'id',snapshot->>'provider',snapshot) on conflict (id) do nothing;
end $$;
revoke all on function public.record_track_snapshot(jsonb) from public,anon;
grant execute on function public.record_track_snapshot(jsonb) to authenticated;

grant select on public.tracks_cache,public.playlists,public.playlist_tracks to anon,authenticated;
grant select,update on public.profiles to authenticated;
grant insert,update,delete on public.playlists,public.playlist_tracks to authenticated;
grant select,insert,update,delete on public.liked_tracks,public.followed_artists,public.saved_albums,
  public.listening_history,public.user_settings,public.recent_searches to authenticated;
revoke insert,update,delete on public.tracks_cache from anon,authenticated;

create function public.create_profile() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, left(coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1),''),70));
  return new;
end $$;
revoke all on function public.create_profile() from public, anon, authenticated;
create trigger on_auth_user_signup after insert on auth.users for each row execute function public.create_profile();

create function public.touch_playlist() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at=now();
  return new;
end $$;
create trigger on_playlist_update before update on public.playlists for each row execute function public.touch_playlist();

create function public.change_playlist_track(p_id uuid,t_id text,operation text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.playlists where id=p_id and owner_id=(select auth.uid()) for update;
  if not found then raise exception 'Playlist is unavailable' using errcode='42501'; end if;
  if operation='add' then
    insert into public.playlist_tracks (playlist_id,track_id,position)
      values (p_id,t_id,coalesce((select max(position)+1 from public.playlist_tracks where playlist_id=p_id),0))
      on conflict (playlist_id,track_id) do nothing;
  elsif operation='remove' then
    delete from public.playlist_tracks where playlist_id=p_id and track_id=t_id;
  else
    raise exception 'Unknown operation';
  end if;
  update public.playlists set updated_at=now() where id=p_id;
end $$;
revoke all on function public.change_playlist_track(uuid,text,text) from public,anon;
grant execute on function public.change_playlist_track(uuid,text,text) to authenticated;

create function public.reorder_playlist(p_id uuid, order_ids text[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.playlists where id=p_id and owner_id=(select auth.uid()) for update;
  if not found then raise exception 'Playlist is unavailable' using errcode='42501'; end if;
  if (select count(*) from public.playlist_tracks where playlist_id=p_id) <> cardinality(order_ids)
    or (select count(distinct value) from unnest(order_ids) as value) <> cardinality(order_ids)
    or exists (select 1 from unnest(order_ids) value where not exists(
      select 1 from public.playlist_tracks where playlist_id=p_id and track_id=value
    )) then raise exception 'Playlist changed. Refresh and try again.'; end if;
  update public.playlist_tracks pt set position=(list.ordinality-1)::integer
    from unnest(order_ids) with ordinality as list(track_id,ordinality)
    where pt.playlist_id=p_id and pt.track_id=list.track_id;
  update public.playlists set updated_at=now() where id=p_id;
end $$;
revoke all on function public.reorder_playlist(uuid,text[]) from public,anon;
grant execute on function public.reorder_playlist(uuid,text[]) to authenticated;

create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign-in required' using errcode='42501'; end if;
  -- Uploaded assets must be removed via the Storage API before deleting their owner.
  if exists (select 1 from storage.objects where owner_id=uid::text and bucket_id in ('avatars','playlist-covers')) then
    raise exception 'Remove uploaded media before deleting the account';
  end if;
  delete from auth.users where id=uid;
end $$;
revoke all on function public.delete_my_account() from public,anon;
grant execute on function public.delete_my_account() to authenticated;

create table public.provider_throttle (provider text primary key, last_at timestamptz not null);
alter table public.provider_throttle enable row level security;
revoke all on public.provider_throttle from anon,authenticated;
create function public.claim_musicbrainz_slot() returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.provider_throttle(provider,last_at) values ('musicbrainz',clock_timestamp())
  on conflict(provider) do update set last_at=clock_timestamp()
  where public.provider_throttle.last_at <= clock_timestamp()-interval '1100 milliseconds';
  return found;
end $$;
revoke all on function public.claim_musicbrainz_slot() from public,anon,authenticated;
grant execute on function public.claim_musicbrainz_slot() to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']),
       ('playlist-covers','playlist-covers',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy user_media_read on storage.objects for select to authenticated using (
  bucket_id in ('avatars','playlist-covers') and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy user_media_insert on storage.objects for insert to authenticated with check (
  bucket_id in ('avatars','playlist-covers') and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy user_media_update on storage.objects for update to authenticated using (
  bucket_id in ('avatars','playlist-covers') and (storage.foldername(name))[1]=(select auth.uid())::text
) with check (
  bucket_id in ('avatars','playlist-covers') and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy user_media_delete on storage.objects for delete to authenticated using (
  bucket_id in ('avatars','playlist-covers') and (storage.foldername(name))[1]=(select auth.uid())::text
);
alter publication supabase_realtime add table public.playlists, public.playlist_tracks;
