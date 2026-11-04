-- Account deletion keeps recognition history for team statistics. When a person is deleted, the
-- cards they received stay (receiver becomes null) instead of cascading away. The giver link already
-- uses `on delete set null`, so given cards behave the same way.
alter table public.recognition_events
  alter column receiver_user_id drop not null;

alter table public.recognition_events
  drop constraint if exists recognition_events_receiver_user_id_fkey;

alter table public.recognition_events
  add constraint recognition_events_receiver_user_id_fkey
  foreign key (receiver_user_id) references public.profiles(id) on delete set null;

-- Lets the mobile app store the language the user picked (NL/EN). Notifications are written in it.
create or replace function public.update_own_locale(locale_input text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if locale_input not in ('nl', 'en') then
    raise exception 'invalid_locale';
  end if;

  update public.profiles
  set locale = locale_input
  where id = auth.uid();
end;
$$;

revoke all on function public.update_own_locale(text) from public;
grant execute on function public.update_own_locale(text) to authenticated;
