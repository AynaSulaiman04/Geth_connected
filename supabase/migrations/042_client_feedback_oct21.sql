-- Client feedback (21 Oct): additive changes for the app and the Superadmin.
-- Every change has a default so existing users and companies keep today's behaviour.

-- 1. Language per user. Notifications, push and emails are written in this language.
alter table public.profiles
  add column if not exists locale text not null default 'nl';

alter table public.profiles
  drop constraint if exists profiles_locale_check;

alter table public.profiles
  add constraint profiles_locale_check check (locale in ('nl', 'en'));

-- 2. Personal details: nationality and full address (city already exists).
alter table public.profile_personal_details
  add column if not exists nationality text check (nationality is null or char_length(nationality) <= 80),
  add column if not exists street text check (street is null or char_length(street) <= 120),
  add column if not exists postal_code text check (postal_code is null or char_length(postal_code) <= 16),
  add column if not exists country text check (country is null or char_length(country) <= 80);

-- 3. Card release mode per company: every card at once, or one C per month.
alter table public.companies
  add column if not exists card_release_mode text not null default 'monthly';

alter table public.companies
  drop constraint if exists companies_card_release_mode_check;

alter table public.companies
  add constraint companies_card_release_mode_check check (card_release_mode in ('all', 'monthly'));

-- 4. Certificate is a premium feature: off by default, switched on per company by Superadmin.
alter table public.companies
  alter column enabled_insight_features
  set default '{"growthTimeline": true, "hiddenPatterns": true, "milestones": true, "masterInsight": true, "certificate": false}'::jsonb;

update public.companies
set enabled_insight_features = enabled_insight_features || '{"certificate": false}'::jsonb
where not (enabled_insight_features ? 'certificate');

-- 5. Two more editable AI prompts: a short summary for the home card and a longer story for the Insight page.
alter table public.ai_master_prompt_settings
  drop constraint if exists ai_master_prompt_settings_insight_type_check;

alter table public.ai_master_prompt_settings
  add constraint ai_master_prompt_settings_insight_type_check
  check (insight_type in ('growth_timeline', 'hidden_patterns', 'master_prompt', 'summary_prompt', 'story_prompt'));
