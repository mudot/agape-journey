-- Optional Supabase Free project. Contains only vectors from the licensed
-- public Bible. No users, personal queries, histories, devotional text or logs.
create extension if not exists vector with schema extensions;
create table if not exists public.agape_scripture_vectors_v1 (
 id integer primary key,
 chapter text not null,
 start_verse integer not null check(start_verse>0),
 end_verse integer not null check(end_verse>=start_verse),
 embedding extensions.vector(96) not null
);
alter table public.agape_scripture_vectors_v1 enable row level security;
revoke all on public.agape_scripture_vectors_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.agape_scripture_vectors_v1 to service_role;
create index if not exists agape_scripture_vectors_v1_cosine on public.agape_scripture_vectors_v1 using hnsw (embedding extensions.vector_cosine_ops);
create or replace function public.agape_match_scripture_v1(query_embedding extensions.vector(96),match_count integer default 8)
returns table(chapter text,"start" integer,"end" integer,score double precision)
language sql stable security invoker set search_path=public,extensions
as $$
 select v.chapter,v.start_verse,v.end_verse,1-(v.embedding <=> query_embedding) as score
 from public.agape_scripture_vectors_v1 v
 order by v.embedding <=> query_embedding limit least(greatest(match_count,1),12)
$$;
revoke all on function public.agape_match_scripture_v1(extensions.vector,integer) from public,anon,authenticated;
grant execute on function public.agape_match_scripture_v1(extensions.vector,integer) to service_role;
