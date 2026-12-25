-- Guest-only invitation service. Run separately from the main app rollout.
-- No changes to existing predictions or stored research records.
begin;
create schema if not exists sol_guest_private;
revoke all on schema sol_guest_private from public,anon,authenticated;
grant usage on schema sol_guest_private to service_role;
create table sol_guest_private.invites(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 device_hash text check(device_hash ~ '^[a-f0-9]{64} not null default clock_timestamp(),
 activated_at timestamptz,
 expires_at timestamptz,
 revoked_at timestamptz,
 check((activated_at is null and expires_at is null and device_hash is null) or (activated_at is not null and device_hash is not null and expires_at=activated_at+interval '168 hours'))
);
alter table sol_guest_private.invites enable row level security;
revoke all on sol_guest_private.invites from public,anon,authenticated;
grant select,insert,update on sol_guest_private.invites to service_role;
grant usage on schema sol_free_research to service_role;
grant select(owner_id) on sol_free_research.report_owner to service_role;
grant select(day,venue,race,close_at,status) on sol_free_research.pilot_results to service_role;
grant select(day,venue,race,close_at,observed_at,saved_at,audit) on sol_free_research.pilot_observations to service_role;

create function public.sol_guest_issue(p_owner uuid,p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare row sol_guest_private.invites%rowtype;
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden'); end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;
 -- Prevent concurrent issuance from bypassing the cap.
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 if (select count(*) from sol_guest_private.invites where owner_id=p_owner and revoked_at is null and (expires_at is null or expires_at>clock_timestamp()))>=30 then return jsonb_build_object('status','limit');end if;
 insert into sol_guest_private.invites(owner_id,token_hash) values(p_owner,p_hash) returning * into row;
 return jsonb_build_object('status','ok','id',row.id,'created_at',row.created_at);
end $$;

create function public.sol_guest_revoke(p_owner uuid,p_id uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 update sol_guest_private.invites set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=p_id and owner_id=p_owner;
 return jsonb_build_object('status',case when found then 'ok' else 'invalid' end);
end $$;

create function public.sol_guest_list(p_owner uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 return jsonb_build_object('status','ok','invites',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select id,created_at,activated_at,expires_at,revoked_at from sol_guest_private.invites where owner_id=p_owner order by created_at desc limit 50)t),'[]'::jsonb));
end $$;

create function public.sol_guest_open(p_hash text,p_device_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare i sol_guest_private.invites%rowtype; n timestamptz; races jsonb;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64} from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours',device_hash=p_device_hash where id=i.id returning * into i;
 elsif i.device_hash is distinct from p_device_hash then
  return jsonb_build_object('status','device_mismatch');
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
),
 created_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz,
 expires_at timestamptz,
 revoked_at timestamptz,
 check((activated_at is null and expires_at is null) or (activated_at is not null and expires_at=activated_at+interval '168 hours'))
);
alter table sol_guest_private.invites enable row level security;
revoke all on sol_guest_private.invites from public,anon,authenticated;
grant select,insert,update on sol_guest_private.invites to service_role;
grant usage on schema sol_free_research to service_role;
grant select(owner_id) on sol_free_research.report_owner to service_role;
grant select(day,venue,race,close_at,status) on sol_free_research.pilot_results to service_role;
grant select(day,venue,race,close_at,observed_at,saved_at,audit) on sol_free_research.pilot_observations to service_role;

create function public.sol_guest_issue(p_owner uuid,p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare row sol_guest_private.invites%rowtype;
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden'); end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;
 -- Prevent concurrent issuance from bypassing the cap.
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 if (select count(*) from sol_guest_private.invites where owner_id=p_owner and revoked_at is null and (expires_at is null or expires_at>clock_timestamp()))>=30 then return jsonb_build_object('status','limit');end if;
 insert into sol_guest_private.invites(owner_id,token_hash) values(p_owner,p_hash) returning * into row;
 return jsonb_build_object('status','ok','id',row.id,'created_at',row.created_at);
end $$;

create function public.sol_guest_revoke(p_owner uuid,p_id uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 update sol_guest_private.invites set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=p_id and owner_id=p_owner;
 return jsonb_build_object('status',case when found then 'ok' else 'invalid' end);
end $$;

create function public.sol_guest_list(p_owner uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 return jsonb_build_object('status','ok','invites',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select id,created_at,activated_at,expires_at,revoked_at from sol_guest_private.invites where owner_id=p_owner order by created_at desc limit 50)t),'[]'::jsonb));
end $$;

create function public.sol_guest_open(p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare i sol_guest_private.invites%rowtype; n timestamptz; races jsonb;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid');end if;
 select * into i from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours' where id=i.id returning * into i;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
 or p_device_hash is null or p_device_hash !~ '^[a-f0-9]{64} from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours' where id=i.id returning * into i;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
),
 created_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz,
 expires_at timestamptz,
 revoked_at timestamptz,
 check((activated_at is null and expires_at is null) or (activated_at is not null and expires_at=activated_at+interval '168 hours'))
);
alter table sol_guest_private.invites enable row level security;
revoke all on sol_guest_private.invites from public,anon,authenticated;
grant select,insert,update on sol_guest_private.invites to service_role;
grant usage on schema sol_free_research to service_role;
grant select(owner_id) on sol_free_research.report_owner to service_role;
grant select(day,venue,race,close_at,status) on sol_free_research.pilot_results to service_role;
grant select(day,venue,race,close_at,observed_at,saved_at,audit) on sol_free_research.pilot_observations to service_role;

create function public.sol_guest_issue(p_owner uuid,p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare row sol_guest_private.invites%rowtype;
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden'); end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;
 -- Prevent concurrent issuance from bypassing the cap.
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 if (select count(*) from sol_guest_private.invites where owner_id=p_owner and revoked_at is null and (expires_at is null or expires_at>clock_timestamp()))>=30 then return jsonb_build_object('status','limit');end if;
 insert into sol_guest_private.invites(owner_id,token_hash) values(p_owner,p_hash) returning * into row;
 return jsonb_build_object('status','ok','id',row.id,'created_at',row.created_at);
end $$;

create function public.sol_guest_revoke(p_owner uuid,p_id uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 update sol_guest_private.invites set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=p_id and owner_id=p_owner;
 return jsonb_build_object('status',case when found then 'ok' else 'invalid' end);
end $$;

create function public.sol_guest_list(p_owner uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 return jsonb_build_object('status','ok','invites',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select id,created_at,activated_at,expires_at,revoked_at from sol_guest_private.invites where owner_id=p_owner order by created_at desc limit 50)t),'[]'::jsonb));
end $$;

create function public.sol_guest_open(p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare i sol_guest_private.invites%rowtype; n timestamptz; races jsonb;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid');end if;
 select * into i from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours' where id=i.id returning * into i;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
 then return jsonb_build_object('status','invalid');end if;
 select * into i from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours' where id=i.id returning * into i;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
),
 created_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz,
 expires_at timestamptz,
 revoked_at timestamptz,
 check((activated_at is null and expires_at is null) or (activated_at is not null and expires_at=activated_at+interval '168 hours'))
);
alter table sol_guest_private.invites enable row level security;
revoke all on sol_guest_private.invites from public,anon,authenticated;
grant select,insert,update on sol_guest_private.invites to service_role;
grant usage on schema sol_free_research to service_role;
grant select(owner_id) on sol_free_research.report_owner to service_role;
grant select(day,venue,race,close_at,status) on sol_free_research.pilot_results to service_role;
grant select(day,venue,race,close_at,observed_at,saved_at,audit) on sol_free_research.pilot_observations to service_role;

create function public.sol_guest_issue(p_owner uuid,p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare row sol_guest_private.invites%rowtype;
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden'); end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;
 -- Prevent concurrent issuance from bypassing the cap.
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 if (select count(*) from sol_guest_private.invites where owner_id=p_owner and revoked_at is null and (expires_at is null or expires_at>clock_timestamp()))>=30 then return jsonb_build_object('status','limit');end if;
 insert into sol_guest_private.invites(owner_id,token_hash) values(p_owner,p_hash) returning * into row;
 return jsonb_build_object('status','ok','id',row.id,'created_at',row.created_at);
end $$;

create function public.sol_guest_revoke(p_owner uuid,p_id uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 update sol_guest_private.invites set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=p_id and owner_id=p_owner;
 return jsonb_build_object('status',case when found then 'ok' else 'invalid' end);
end $$;

create function public.sol_guest_list(p_owner uuid) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not exists(select 1 from sol_free_research.report_owner where owner_id=p_owner) then return jsonb_build_object('status','forbidden');end if;
 return jsonb_build_object('status','ok','invites',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select id,created_at,activated_at,expires_at,revoked_at from sol_guest_private.invites where owner_id=p_owner order by created_at desc limit 50)t),'[]'::jsonb));
end $$;

create function public.sol_guest_open(p_hash text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare i sol_guest_private.invites%rowtype; n timestamptz; races jsonb;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid');end if;
 select * into i from sol_guest_private.invites where token_hash=p_hash for update;
 if not found then return jsonb_build_object('status','invalid');end if;
 n:=clock_timestamp();
 if i.revoked_at is not null then return jsonb_build_object('status','revoked');end if;
 if i.expires_at is not null and i.expires_at<=n then return jsonb_build_object('status','expired');end if;
 if i.activated_at is null then
  update sol_guest_private.invites set activated_at=n,expires_at=n+interval '168 hours' where id=i.id returning * into i;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('venue',r.venue,'race',r.race,'close_at',r.close_at,
 'main',o.audit->'main','hole',o.audit->'hole',
 'slit',case when jsonb_typeof(o.audit#>'{stResearch,boats}')='array' then
 (select jsonb_agg(jsonb_build_object('lane',b->'lane','course',b->'course','predicted',b->'predicted') order by b->>'course')
 from jsonb_array_elements(o.audit#>'{stResearch,boats}') b) else null end) order by r.close_at,r.venue,r.race),'[]'::jsonb) into races
 from sol_free_research.pilot_results r
 left join sol_free_research.pilot_observations o on o.day=r.day and o.venue=r.venue and o.race=r.race and o.close_at=r.close_at and o.observed_at<=n and o.saved_at<=n and o.close_at-o.observed_at between interval '0 seconds' and interval '7 minutes'
 where r.day=(n at time zone 'Asia/Tokyo')::date and r.status='waiting' and r.close_at>n;
 return jsonb_build_object('status','ok','server_now',n,'expires_at',i.expires_at,'races',races);
end $$;
revoke all on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) from public,anon,authenticated;
grant execute on function public.sol_guest_issue(uuid,text),public.sol_guest_list(uuid),public.sol_guest_revoke(uuid,uuid),public.sol_guest_open(text,text) to service_role;
commit;
