-- Apply only after creating the dedicated scripture-only index.
-- Replace AGAPE_INDEX_TOKEN_SHA256 with the SHA-256 hex digest of a new
-- cryptographically random 32-byte token. Never include the clear token
-- in this migration, a URL, a log, or Git. Store it in the Site's secrets.
-- The invoker RPC retains RLS; anon has no write access or service-role key.
grant select on public.agape_scripture_vectors_v1 to anon;
create policy agape_index_token_read_v1 on public.agape_scripture_vectors_v1
  for select to anon
  using ((select encode(sha256(convert_to(
    coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-agape-index-token', ''),
    'UTF8')), 'hex') = 'AGAPE_INDEX_TOKEN_SHA256'));
grant execute on function public.agape_match_scripture_v1(extensions.vector,integer) to anon;
