-- Research only. No production writes; preserve signed ST and NULL values.
-- Historical example. Depends on temporary HTTP response retention.
with latest as materialized (
 select q.id,n.created,n.content::jsonb payload
 from sol_free_research.pilot_result_requests q join net._http_response n on n.id=q.id
 where q.http_status=200 and q.detail='parsed' and n.status_code=200
 and ((q.requested_at at time zone 'Asia/Tokyo')::date - case when (q.requested_at at time zone 'Asia/Tokyo')::time < time '06:30' then 1 else 0 end)=date '2026-12-26'
 order by q.id desc limit 1
), raw as (
 select l.id,l.created,x.value race from latest l
 cross join lateral jsonb_each(l.payload#>'{programs,stadiums}') s cross join lateral jsonb_each(s.value->'races') x
), candidates as (
 select r.day,r.venue,r.race,r.close_at,r.reason,s.id,s.created,s.race src
 from sol_free_research.pilot_results r join raw s on s.race->>'date'=r.day::text and s.race->>'stadium_number'=r.venue::text and s.race->>'race_number'=r.race::text
 where r.day=date '2026-12-26' and r.status='excluded' and r.reason='refund/cancel/dead heat'
 and s.created>r.close_at and s.race->>'closed_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}(:[0-9]{2})?$'
 and ((s.race->>'closed_at')::timestamp at time zone 'Asia/Tokyo')=r.close_at
 and jsonb_typeof(s.race#>'{result,racers}')='object'
), boats as (
 select c.*,k.lane,c.src->'racers'->k.lane::text->>'number' source_id,c.src->'result'->'racers'->k.lane::text a
 from candidates c cross join generate_series(1,6) k(lane)
)
select day,venue,race,close_at,reason,id as source_request_id,created as source_received_at,
 src#>>'{result,remarks}' remarks,src#>'{result,refunds}' refunds,src#>'{result,technique_number}' technique,
 false as evaluation_eligible,'retrospective-research-only-v1' as scope,
 jsonb_agg(jsonb_build_object('lane',lane,'id',source_id,'course',a->'course_number','st',a->'start_timing','place',a->'place_number') order by lane) boats
 from boats group by day,venue,race,close_at,reason,id,created,src
 having count(*)=6 and count(distinct source_id)=6 and bool_and(coalesce(source_id ~ '^[1-9][0-9]{0,8}$' and (a->>'number' is null or a->>'number'=source_id),false))
 order by venue,race;
