-- Research branch deployment candidate, NOT applied.
-- A private append-only sidecar; never join it into settlement or fixed-model evaluations.
begin;
create table if not exists sol_free_research.excluded_result_snapshots (
 day date not null, venue integer not null check(venue between 1 and 24),
 race integer not null check(race between 1 and 12),
 close_at timestamptz not null, reason text not null
 check(reason in ('refund/cancel/dead heat','multiple payouts')),
 source_request_id bigint not null, source_received_at timestamptz not null,
 snapshot_key text not null check(snapshot_key ~ '^[0-9a-f]{32}$'),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'
 and coalesce(snapshot->>'scope','')='retrospective-research-only-v1'
 and snapshot->'evaluation_eligible'='false'::jsonb
 and jsonb_typeof(snapshot->'boats')='array' and jsonb_array_length(snapshot->'boats')=6),
 saved_at timestamptz not null default clock_timestamp(),
 primary key(day,venue,race,snapshot_key),
 check(source_received_at>close_at)
);
alter table sol_free_research.excluded_result_snapshots enable row level security;
revoke all on sol_free_research.excluded_result_snapshots from public,anon,authenticated;
create or replace function sol_free_research.capture_excluded_result_snapshots()
returns integer language sql security invoker
set search_path to 'pg_catalog','sol_free_research'
as $function$
with latest as materialized (
 select distinct on (d.day) d.day,q.id,n.created,n.content::jsonb payload
 from sol_free_research.pilot_result_requests q
 join net._http_response n on n.id=q.id
 cross join lateral (select (q.requested_at at time zone 'Asia/Tokyo')::date -
   case when (q.requested_at at time zone 'Asia/Tokyo')::time < time '06:30' then 1 else 0 end as day) d
 where q.http_status=200 and q.detail='parsed' and n.status_code=200
 and d.day between (clock_timestamp() at time zone 'Asia/Tokyo')::date-1 and (clock_timestamp() at time zone 'Asia/Tokyo')::date
 and pg_database_size(current_database())<400000000
 order by d.day,q.id desc
), raw as materialized (
 select l.day,l.id,l.created,x.value src
 from latest l cross join lateral jsonb_each(l.payload#>'{programs,stadiums}') s
 cross join lateral jsonb_each(s.value->'races') x
), parsed as materialized (
 select l.day,p.* from latest l cross join lateral sol_free_research.parse_results(l.payload,l.day) p
 where p.status='excluded' and p.reason in ('refund/cancel/dead heat','multiple payouts')
), candidates as (
 select p.day,p.venue,p.race,p.close_at,p.reason,s.id,s.created,s.src
 from parsed p join sol_free_research.pilot_results r using(day,venue,race)
 join raw s on s.day=p.day and s.src->>'date'=p.day::text
 and s.src->>'stadium_number'=p.venue::text and s.src->>'race_number'=p.race::text
 where r.status='excluded' and r.reason=p.reason and r.close_at=p.close_at
 and s.created>p.close_at and jsonb_typeof(s.src#>'{result,racers}')='object'
 and exists(select 1 from jsonb_each(s.src#>'{result,racers}') b where
    jsonb_typeof(b.value->'start_timing')='number' or b.value->>'place_number' in ('1','2','3'))
), boats as (
 select c.*,k.lane,c.src->'racers'->k.lane::text->>'number' source_id,
 c.src->'result'->'racers'->k.lane::text a
 from candidates c cross join generate_series(1,6) k(lane)
), ready as (
 select day,venue,race,close_at,reason,id,created,
 jsonb_build_object('scope','retrospective-research-only-v1','evaluation_eligible',false,
 'raw_result',src->'result','boats',jsonb_agg(jsonb_build_object('lane',lane,'id',source_id,
 'course',a->'course_number','st',a->'start_timing','place',a->'place_number') order by lane)) as snapshot
 from boats group by day,venue,race,close_at,reason,id,created,src
 having count(*)=6 and count(distinct source_id)=6 and bool_and(coalesce(
 source_id ~ '^[1-9][0-9]{0,8}$' and (a->>'number' is null or a->>'number'=source_id),false))
), keyed as (
 select *,md5(snapshot::text) snapshot_key from ready
), inserted as (
 insert into sol_free_research.excluded_result_snapshots
 (day,venue,race,close_at,reason,source_request_id,source_received_at,snapshot_key,snapshot)
 select day,venue,race,close_at,reason,id,created,snapshot_key,snapshot from keyed
 on conflict(day,venue,race,snapshot_key) do nothing
 returning 1
)
select count(*)::int from inserted;
$function$;
revoke all on function sol_free_research.capture_excluded_result_snapshots() from public,anon,authenticated;
commit;
-- Activation is a separate reviewed step. Do not run this file against production until approved.
-- Existing report/capture functions, schedules and evaluation tables are unchanged.
