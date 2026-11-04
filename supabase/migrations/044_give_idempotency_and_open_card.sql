-- Give-a-card hardening and the Open card (client feedback, 21 Oct).
--
-- idempotency_key: a key the app creates once per "send" tap. If the same key is sent again (a retry
-- after a timeout, a double tap), the server returns the first result instead of creating a duplicate.
-- custom_title / custom_sentence: the Open card has no fixed quality, so the giver writes their own.

alter table public.recognition_events
  add column if not exists idempotency_key text,
  add column if not exists custom_title text check (custom_title is null or char_length(custom_title) <= 80),
  add column if not exists custom_sentence text check (custom_sentence is null or char_length(custom_sentence) <= 400);

create unique index if not exists recognition_events_giver_idempotency_idx
  on public.recognition_events (giver_user_id, idempotency_key)
  where idempotency_key is not null;
