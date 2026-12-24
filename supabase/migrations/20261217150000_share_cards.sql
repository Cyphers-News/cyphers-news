-- =====================================================================
-- Share cards: a calculator match or a Log entry sent into a chat, a
-- group chat or a lodge, shown there as a card
--
-- What it adds, and nothing else:
--   share_cards        one row per card, tied to the message it rides on
--                      (a chat or group message, or a lodge post). Deleting
--                      the message deletes its card.
--   share_card_send    the only way to make one. It checks the card, sends
--                      a plain-text version of it through the SAME function
--                      a typed message goes through (chat_send, chat_group_send
--                      or forum_post), so every existing check still applies
--                      (friends only, blocks, banned accounts, the chat rules,
--                      the pace and repeat limits, lodge @here limits), then
--                      keeps the card beside that message.
--   share_card_clean   rebuilds a card from known fields only, with every
--                      length and number range checked; anything else is
--                      refused. Not callable by members.
--   share_card_text    the plain-text version, for the message body: what
--                      the calculator's own chat tabs and ciphers.news show,
--                      and what the site shows if a card cannot be drawn.
--                      Not callable by members.
--
-- No existing table, function or grant is changed, so the live calculators
-- (ciphers.news and the calculator's chat tabs) are not touched: they read
-- the message body as usual and never see share_cards.
--
-- Who can read a card: the same people who can read its message. For a
-- chat or group message that is public.chat_can_read_message (the rule the
-- messages table itself uses, 20261217000000_chat_read_privacy.sql); for a
-- lodge post, any signed-in member, as for forum_messages. Members cannot
-- write to the table directly.
--
-- Numbers are not trusted for display: the site works each match out again
-- with its own cipher engine and marks a card whose number does not add up.
--
-- Refusals by the chat rules on the card's own words are kept in
-- moderation_events (answered as a row, not raised), with the same "30
-- refused in an hour" stop as 20261217140000_refusals_logged.sql.
--
-- Undo (nothing else depends on these):
--   drop function if exists public.share_card_send(text, uuid, jsonb);
--   drop function if exists public.share_card_text(jsonb);
--   drop function if exists public.share_card_clean(jsonb);
--   drop table if exists public.share_cards;
-- =====================================================================

-- the functions this leans on must be live, with these arguments
do $$
declare
  need text[] := array[
    'public.chat_send(uuid,text,uuid)',
    'public.chat_group_send(uuid,text,uuid)',
    'public.forum_post(uuid,text,uuid,uuid[])',
    'public.mod_check(text)',
    'public.account_check(uuid)',
    'public.chat_can_read_message(uuid)'
  ];
  f text;
begin
  foreach f in array need loop
    if to_regprocedure(f) is null then
      raise exception 'Share cards need % and it is not there. Nothing was changed.', f;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------

create table public.share_cards (
  id               uuid primary key default gen_random_uuid(),
  message_id       uuid unique references public.messages (id) on delete cascade,
  forum_message_id uuid unique references public.forum_messages (id) on delete cascade,
  sender_id        uuid not null references auth.users (id) on delete cascade,
  card             jsonb not null,
  created_at       timestamptz not null default now(),
  constraint share_cards_one_message check (num_nonnulls(message_id, forum_message_id) = 1),
  constraint share_cards_kind check (card ->> 'kind' in ('match', 'log')),
  constraint share_cards_size check (pg_column_size(card) <= 4096)
);

create index share_cards_sender on public.share_cards (sender_id);

comment on table public.share_cards is
  'A card (a calculator match or a Log entry) riding on a chat, group or lodge message. Made only by share_card_send; readable by whoever can read its message.';

alter table public.share_cards enable row level security;

-- new tables get every privilege for anon and authenticated by default: take them all back first
revoke all on table public.share_cards from public, anon, authenticated;
grant select on table public.share_cards to authenticated;

create policy share_cards_select on public.share_cards
  for select to authenticated
  using (
    (message_id is not null and public.chat_can_read_message(message_id))
    or forum_message_id is not null
  );

-- no insert, update or delete policy: share_card_send is the only way in

-- ---------------------------------------------------------------------
-- 2. share_card_clean: a card rebuilt from known fields, or refused
-- ---------------------------------------------------------------------
--
-- match: { kind: "match", cipher, mode: off|full|reduced, value, phrases: [1..8] }
--   cipher   1-60 characters, the calculator's name for it
--   value    a whole number, 0 to 999,999,999
--   phrases  the phrase worked out first, then the others with the same
--            number in that cipher; each 1-80 characters
-- log:   { kind: "log", entry, what, n?, at, where?, note? }
--   entry    clock|number|date|phrase|dream|note
--   what     1-200 characters
--   n        a whole number, 0 to 9,999,999,999, or left out
--   at       YYYY-MM-DD or YYYY-MM-DDTHH:MM, a real date
--   where    up to 120 characters, or left out
--   note     up to 280 characters, or left out
-- Every text is made one line: runs of spaces, line breaks and control
-- characters become one space.

create function public.share_card_clean(c jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  k      text;
  t      text;
  m      text;
  v      numeric;
  el     jsonb;
  p      text;
  list   jsonb := '[]'::jsonb;
  e      text;
  w      text;
  n      numeric;
  at     text;
  wh     text;
  nt     text;
begin
  if c is null or jsonb_typeof(c) <> 'object' then
    raise exception 'That card is not right';
  end if;
  k := c ->> 'kind';

  if k = 'match' then
    t := btrim(regexp_replace(coalesce(c ->> 'cipher', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
    if char_length(t) not between 1 and 60 then raise exception 'That card is not right'; end if;
    m := coalesce(c ->> 'mode', 'reduced');
    if m not in ('off', 'full', 'reduced') then raise exception 'That card is not right'; end if;
    if jsonb_typeof(c -> 'value') is distinct from 'number' then raise exception 'That card is not right'; end if;
    v := (c ->> 'value')::numeric;
    if v <> trunc(v) or v < 0 or v > 999999999 then raise exception 'That card is not right'; end if;
    if jsonb_typeof(c -> 'phrases') is distinct from 'array'
       or jsonb_array_length(c -> 'phrases') not between 1 and 8 then
      raise exception 'That card is not right';
    end if;
    for el in select x from jsonb_array_elements(c -> 'phrases') as a(x) loop
      if jsonb_typeof(el) <> 'string' then raise exception 'That card is not right'; end if;
      p := btrim(regexp_replace(el #>> '{}', '[[:space:][:cntrl:]]+', ' ', 'g'));
      if char_length(p) not between 1 and 80 then raise exception 'That card is not right'; end if;
      list := list || to_jsonb(p);
    end loop;
    return jsonb_build_object('kind', 'match', 'cipher', t, 'mode', m, 'value', v::bigint, 'phrases', list);

  elsif k = 'log' then
    e := c ->> 'entry';
    if e is null or e not in ('clock', 'number', 'date', 'phrase', 'dream', 'note') then
      raise exception 'That card is not right';
    end if;
    w := btrim(regexp_replace(coalesce(c ->> 'what', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
    if char_length(w) not between 1 and 200 then raise exception 'That card is not right'; end if;
    if c -> 'n' is not null and jsonb_typeof(c -> 'n') <> 'null' then
      if jsonb_typeof(c -> 'n') <> 'number' then raise exception 'That card is not right'; end if;
      n := (c ->> 'n')::numeric;
      if n <> trunc(n) or n < 0 or n > 9999999999 then raise exception 'That card is not right'; end if;
    end if;
    at := coalesce(c ->> 'at', '');
    if at !~ '^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$' then raise exception 'That card is not right'; end if;
    begin
      perform to_date(left(at, 10), 'YYYY-MM-DD');
      if to_char(to_date(left(at, 10), 'YYYY-MM-DD'), 'YYYY-MM-DD') <> left(at, 10) then
        raise exception 'bad date';
      end if;
      if char_length(at) = 16 and (substr(at, 12, 2)::int > 23 or substr(at, 15, 2)::int > 59) then
        raise exception 'bad time';
      end if;
    exception when others then
      raise exception 'That card is not right';
    end;
    wh := nullif(btrim(regexp_replace(coalesce(c ->> 'where', ''), '[[:space:][:cntrl:]]+', ' ', 'g')), '');
    if char_length(wh) > 120 then raise exception 'That card is not right'; end if;
    nt := nullif(btrim(regexp_replace(coalesce(c ->> 'note', ''), '[[:space:][:cntrl:]]+', ' ', 'g')), '');
    if char_length(nt) > 280 then raise exception 'That card is not right'; end if;
    return jsonb_strip_nulls(jsonb_build_object(
      'kind', 'log', 'entry', e, 'what', w, 'n', n::bigint, 'at', at, 'where', wh, 'note', nt));
  end if;

  raise exception 'That card is not right';
end;
$$;

-- ---------------------------------------------------------------------
-- 3. share_card_text: the plain-text version, for the message body
-- ---------------------------------------------------------------------
--
-- At most 480 characters (the chat's limit is 500), cut with an ellipsis.
-- An @ becomes a full-width ＠, so a phrase can never ping a lodge with
-- @here or look like a mention.

create function public.share_card_text(c jsonb)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  s     text;
  label text;
  d     date;
begin
  if c ->> 'kind' = 'match' then
    s := 'Match · ' || (c ->> 'value') || ' in ' || (c ->> 'cipher') || ': '
      || (select string_agg('"' || (x #>> '{}') || '"', ' = ' order by i)
          from jsonb_array_elements(c -> 'phrases') with ordinality as a(x, i));
  elsif c ->> 'kind' = 'log' then
    label := case c ->> 'entry'
      when 'clock' then 'Clock' when 'number' then 'Number' when 'date' then 'Date'
      when 'phrase' then 'Phrase' when 'dream' then 'Dream' else 'Note' end;
    d := to_date(left(c ->> 'at', 10), 'YYYY-MM-DD');
    s := 'From my Log · ' || label || ': ' || (c ->> 'what')
      || ' · ' || to_char(d, 'Dy FMDD Mon YYYY')
      || case when char_length(c ->> 'at') = 16 then ' ' || right(c ->> 'at', 5) else '' end
      || coalesce(' · ' || (c ->> 'where'), '')
      || coalesce(E'\n' || (c ->> 'note'), '');
  else
    raise exception 'That card is not right';
  end if;
  s := replace(s, '@', '＠');
  if char_length(s) > 480 then
    s := left(s, 479) || '…';
  end if;
  return s;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. share_card_send: check the card, send its text the usual way, keep it
-- ---------------------------------------------------------------------
--
-- dest    'chat'  target = the friend's member id (as chat_send)
--         'group' target = the group chat's id (as chat_group_send)
--         'lodge' target = the lodge's id (as forum_post)
-- Answers (made_id, refused): the new message's id, or null and why the
-- card's words were refused by the chat rules. Anything else that stops it
-- (not friends, blocked, too fast, a bad card) is an error, as for a typed
-- message.

create function public.share_card_send(dest text, target uuid, card jsonb)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me    uuid := auth.uid();
  c     jsonb;
  body  text;
  piece text;
  chk   record;
  mid   uuid;
  why   text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if target is null or dest is null or dest not in ('chat', 'group', 'lodge') then
    raise exception 'Pick where to send it';
  end if;
  perform public.account_check(me);

  c := public.share_card_clean(card);

  -- a member with 30 refusals in the last hour, on any path, is stopped
  -- here without a log row, so the log grows by about 30 rows an hour at most
  if (select count(*) from public.moderation_events e
       where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  -- every word on the card meets the chat rules, the parts the short text
  -- leaves out included
  for piece in
    select x #>> '{}' from jsonb_array_elements(coalesce(c -> 'phrases', '[]'::jsonb)) as a(x)
    union all select c ->> 'cipher'
    union all select c ->> 'what'
    union all select c ->> 'where'
    union all select c ->> 'note'
  loop
    continue when piece is null;
    select * into chk from public.mod_check(piece);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', char_length(piece));
      return query select null::uuid, ('Not sent: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
      return;
    end if;
  end loop;

  body := public.share_card_text(c);

  if dest = 'chat' then
    select s.id into mid from public.chat_send(target, body, null) as s;
  elsif dest = 'group' then
    select s.id, s.refused into mid, why from public.chat_group_send(target, body, null) as s;
    if why is not null then
      return query select null::uuid, why;
      return;
    end if;
  else
    select s.id into mid from public.forum_post(target, body, null, null) as s;
  end if;

  if mid is null then raise exception 'That did not send. Try again'; end if;

  insert into public.share_cards (message_id, forum_message_id, sender_id, card)
  values (
    case when dest = 'lodge' then null else mid end,
    case when dest = 'lodge' then mid else null end,
    me,
    c
  );

  return query select mid, null::text;
end;
$$;

-- functions are executable by everyone by default: take that back, then
-- let signed-in members call the one they need
revoke all on function public.share_card_clean(jsonb) from public, anon, authenticated;
revoke all on function public.share_card_text(jsonb) from public, anon, authenticated;
revoke all on function public.share_card_send(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.share_card_send(text, uuid, jsonb) to authenticated;
