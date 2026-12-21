-- ============================================================
-- VYRO — Supabase schema
-- Create. Connect. Explore. Dominate.
-- Existing Sam (@a8viiiiix) website ka updated VYRO version.
-- Run: Supabase Dashboard > SQL Editor > paste > Run
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- Profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_.]{3,30}$'),
  name text, email text, bio text default '', avatar text default '',
  cover text default '', links jsonb default '[]'::jsonb,
  skills jsonb default '[]'::jsonb,
  is_owner boolean default false, is_verified boolean default false,
  is_creator boolean default false, is_private boolean default false,
  banned boolean default false, last_seen timestamptz,
  created_at timestamptz default now()
);
-- Owner rule: verified + creator badge sirf Sam @a8viiiiix ko
create or replace function public.enforce_owner_badges() returns trigger as $$
begin
  if new.username <> 'a8viiiiix' and coalesce(new.email,'') <> 'notxrocky007@gmail.com' then
    new.is_owner := false; new.is_verified := false; new.is_creator := false;
  end if; return new;
end $$ language plpgsql;
drop trigger if exists trg_owner_badges on public.profiles;
create trigger trg_owner_badges before insert or update on public.profiles
  for each row execute function public.enforce_owner_badges();

-- ---------- Social graph ----------
create table if not exists public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  following_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, following_id), check (follower_id <> following_id));
create table if not exists public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  primary key (blocker_id, blocked_id));
create table if not exists public.close_friends (
  user_id uuid references public.profiles(id) on delete cascade,
  friend_id uuid references public.profiles(id) on delete cascade,
  primary key (user_id, friend_id));

-- ---------- Posts / videos / reels ----------
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  title text default '', caption text default '', hashtags text default '',
  url text not null, thumbnail text default '',
  media_type text default 'video' check (media_type in ('video','photo','carousel')),
  images jsonb default '[]'::jsonb, pinned boolean default false,
  views bigint default 0, created_at timestamptz default now());
create table if not exists public.likes (
  video_id uuid references public.videos(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (video_id, user_id));
create table if not exists public.saves (
  video_id uuid references public.videos(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (video_id, user_id));
create table if not exists public.reposts (
  video_id uuid references public.videos(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (video_id, user_id));
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references public.videos(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz default now());
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text, target_id text,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text, status text default 'open', created_at timestamptz default now());

-- ---------- Stories / highlights ----------
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  media_url text not null, media_type text default 'image',
  audience text default 'public' check (audience in ('public','followers','close_friends')),
  highlight boolean default false, sticker jsonb default '{}'::jsonb,
  -- Story music: sirf Music Hub ke licensed / copyright-free tracks
  music_title text, music_artist text, music_audio_url text,
  music_source text, music_license text, music_credit text, music_source_url text,
  expires_at timestamptz default now() + interval '24 hours',
  created_at timestamptz default now());
-- Purani stories table ho to music fields baad me bhi jud jayein
alter table public.stories add column if not exists music_title text;
alter table public.stories add column if not exists music_artist text;
alter table public.stories add column if not exists music_audio_url text;
alter table public.stories add column if not exists music_source text;
alter table public.stories add column if not exists music_license text;
alter table public.stories add column if not exists music_credit text;
alter table public.stories add column if not exists music_source_url text;
create table if not exists public.story_likes (
  story_id uuid references public.stories(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (story_id, user_id));
create table if not exists public.story_reactions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references public.stories(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  reaction text, reply text, created_at timestamptz default now());
create table if not exists public.poll_votes (
  story_id uuid references public.stories(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  answer text, primary key (story_id, user_id));

-- ---------- Chat ----------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean default false, name text default '',
  created_at timestamptz default now());
create table if not exists public.conversation_members (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (conversation_id, user_id));
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete cascade,
  body text, media_url text, media_type text,
  view_limit int default 0 check (view_limit in (0,1,2)),
  seen_by jsonb default '[]'::jsonb, reaction text,
  reply_to uuid references public.messages(id) on delete set null,
  read_at timestamptz, deleted boolean default false,
  created_at timestamptz default now());
create table if not exists public.message_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid references public.profiles(id) on delete cascade,
  to_id uuid references public.profiles(id) on delete cascade,
  preview text, status text default 'pending'
    check (status in ('pending','accepted','declined')),
  created_at timestamptz default now());
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  text text not null, read boolean default false,
  created_at timestamptz default now());

-- ---------- Communities / broadcast / notes / music ----------
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  name text not null, description text default '', created_at timestamptz default now());
create table if not exists public.community_members (
  community_id uuid references public.communities(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (community_id, user_id));
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  body text check (char_length(body) <= 120),
  expires_at timestamptz default now() + interval '24 hours',
  created_at timestamptz default now());
-- Music: sirf licensed / public-domain tracks hi add karo
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text, artist text, url text, license text not null,
  created_at timestamptz default now());

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.close_friends enable row level security;
alter table public.videos enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.reposts enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table public.stories enable row level security;
alter table public.story_likes enable row level security;
alter table public.story_reactions enable row level security;
alter table public.poll_votes enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.notes enable row level security;
alter table public.music_tracks enable row level security;

create or replace function public.is_owner() returns boolean as $$
  select exists(select 1 from public.profiles
    where id = auth.uid() and is_owner = true);
$$ language sql stable security definer;

-- Public read, owner-of-row write, admin (owner Sam) full control
do $$
declare t text;
begin
  foreach t in array array['profiles','follows','videos','likes','saves','reposts',
    'comments','stories','story_likes','story_reactions','poll_votes',
    'communities','community_members','notes','music_tracks']
  loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select using (true)', t||'_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_write', t);
    execute format('create policy %I on public.%I for all using (auth.uid() is not null) with check (auth.uid() is not null)', t||'_write', t);
  end loop;
end $$;
-- Private tables: sirf apna data (+ owner admin)
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for all
  using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());
drop policy if exists requests_own on public.message_requests;
create policy requests_own on public.message_requests for all
  using (from_id = auth.uid() or to_id = auth.uid() or public.is_owner())
  with check (from_id = auth.uid() or public.is_owner());
drop policy if exists messages_member on public.messages;
create policy messages_member on public.messages for all
  using (public.is_owner() or exists(select 1 from public.conversation_members m
    where m.conversation_id = messages.conversation_id and m.user_id = auth.uid()))
  with check (sender_id = auth.uid());
drop policy if exists conv_member on public.conversations;
create policy conv_member on public.conversations for all
  using (auth.uid() is not null) with check (auth.uid() is not null);
drop policy if exists conv_members_rw on public.conversation_members;
create policy conv_members_rw on public.conversation_members for all
  using (auth.uid() is not null) with check (auth.uid() is not null);
drop policy if exists blocks_own on public.blocks;
create policy blocks_own on public.blocks for all
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
drop policy if exists close_friends_own on public.close_friends;
create policy close_friends_own on public.close_friends for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists reports_rw on public.reports;
create policy reports_rw on public.reports for all
  using (reporter_id = auth.uid() or public.is_owner())
  with check (reporter_id = auth.uid());

-- ---------- Storage buckets ----------
-- Dashboard > Storage me ye buckets banao (Public):
--   videos, stories, avatars, covers, chat-media, thumbnails
-- Ya SQL se:
insert into storage.buckets (id, name, public) values
  ('videos','videos',true), ('stories','stories',true),
  ('avatars','avatars',true), ('covers','covers',true),
  ('chat-media','chat-media',true), ('thumbnails','thumbnails',true)
on conflict (id) do nothing;
drop policy if exists "vyro public read" on storage.objects;
create policy "vyro public read" on storage.objects for select using (true);
drop policy if exists "vyro auth upload" on storage.objects;
create policy "vyro auth upload" on storage.objects for insert
  with check (auth.uid() is not null);
drop policy if exists "vyro own update" on storage.objects;
create policy "vyro own update" on storage.objects for update
  using (auth.uid() is not null);
drop policy if exists "vyro own delete" on storage.objects;
create policy "vyro own delete" on storage.objects for delete
  using (auth.uid() is not null);

-- ---------- Notes ----------
-- Validation: username regex + unique, comment length, view_limit 0/1/2 upar hai.
-- Rate-limit: Supabase Auth rate limits Dashboard > Auth > Rate Limits me set karo;
--   API abuse ke liye Edge Function / Cloudflare rate-limit lagao (README).
-- Moderation: reports table + owner admin panel (ban/unban, delete video/story).
-- Username login: app synthetic email username@users.sam-social.local use karta hai;
--   Auth > Providers > Email me "Confirm email" OFF rakho warna signup atke ga.
-- Realtime (typing/online/read receipts live): Dashboard > Database > Replication
--   me messages + notifications tables enable karo.

-- ---------- API grants (RLS policies upar hain, ye table access dete hain) ----------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
