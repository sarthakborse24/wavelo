-- Seed shared public catalog metadata without creating accounts or storing media.
insert into public.tracks_cache(id,provider,payload) values (
  'audius:V66vyPP','audius',
  '{"id":"audius:V66vyPP","provider":"audius","title":"Xsetra - Fragments","artists":[{"id":"audius:V66vyPP-artist","name":"Xsetra"}],"durationMs":212000,"artworkUrl":{"sm":"","md":"","lg":""},"streamUrl":"https://api.audius.co/v1/tracks/V66vyPP/stream?app_name=Wavelo","playbackType":"full","genres":["Drum & Bass"],"sourceUrl":"https://audius.co/Xsetra/xsetra-fragments"}'
) on conflict (id) do nothing;
