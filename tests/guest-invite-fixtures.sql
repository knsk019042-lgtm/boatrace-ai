\set ON_ERROR_STOP on
-- These fixtures belong ONLY in a disposable CI PostgreSQL database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema sol_free_research;
create table sol_free_research.report_owner(owner_id uuid primary key);
create table sol_free_research.pilot_results(day date,venue int,race int,close_at timestamptz,status text,primary key(day,venue,race));
create table sol_free_research.pilot_observations(day date,venue int,race int,close_at timestamptz,observed_at timestamptz,saved_at timestamptz,audit jsonb,primary key(day,venue,race));
insert into sol_free_research.report_owner values('11111111-1111-4111-8111-111111111111');
insert into sol_free_research.pilot_results
select (now() at time zone 'Asia/Tokyo')::date,1,i,now()+case when i=2 then interval '-1 minute' else interval '5 minutes' end,case when i=3 then 'cancelled' else 'waiting' end from generate_series(1,4)i;
insert into sol_free_research.pilot_observations
select day,venue,race,close_at,now()-interval '30 seconds',now()-interval '29 seconds','{"main":["1-2-3","1-2-4","1-3-2","1-3-4"],"hole":[],"stResearch":{"boats":[{"lane":1,"course":1,"predicted":0.13,"id":"PRIVATE-FIXTURE","n":20,"method":"history"}]},"private":"PRIVATE-FIXTURE"}'::jsonb
from sol_free_research.pilot_results where race in (1,2,3);
