-- Read-only verification using the same extraction and deduplication key.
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
), replay as (
 select day,venue,race,snapshot_key from keyed union all select day,venue,race,snapshot_key from keyed
)
select (select count(*) from keyed) candidate_races,
(select count(*) from replay) replay_inputs,
(select count(distinct (day,venue,race,snapshot_key)) from replay) distinct_snapshots,
(select count(*) from keyed cross join lateral jsonb_array_elements(snapshot->'boats') b where jsonb_typeof(b->'st')='number') numeric_st,
(select count(*) from keyed cross join lateral jsonb_array_elements(snapshot->'boats') b where jsonb_typeof(b->'st')='number' and (b->>'st')::numeric<0) negative_st,
(select count(*) from keyed cross join lateral jsonb_array_elements(snapshot->'boats') b where b->>'st' is null) missing_st,
(select count(*) from keyed where snapshot->>'evaluation_eligible'<>'false') evaluation_leaks;
