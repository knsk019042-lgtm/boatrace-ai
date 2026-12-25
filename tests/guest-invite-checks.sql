\set ON_ERROR_STOP on
-- Run against the fresh fixture DB after guest-invite.sql.
begin;
do $$
declare owner uuid:='11111111-1111-4111-8111-111111111111'; outsider uuid:='22222222-2222-4222-8222-222222222222'; a jsonb; b jsonb; first_id uuid; expiry timestamptz; h text; device text:=repeat('a',64); i int;
begin
 if has_schema_privilege('anon','sol_guest_private','usage') or has_schema_privilege('authenticated','sol_guest_private','usage') then raise exception 'private schema exposed';end if;
 if has_function_privilege('anon','public.sol_guest_open(text,text)','execute') or has_function_privilege('authenticated','public.sol_guest_issue(uuid,text,text)','execute') or has_function_privilege('authenticated','public.sol_guest_list(uuid)','execute') or has_function_privilege('authenticated','public.sol_guest_revoke(uuid,uuid)','execute') then raise exception 'RPC exposed';end if;
 if has_table_privilege('service_role','sol_free_research.pilot_observations','update') or has_table_privilege('service_role','sol_free_research.pilot_results','update') then raise exception 'research writes permitted';end if;
end $$;
set local role service_role;
do $$
declare owner uuid:='11111111-1111-4111-8111-111111111111'; outsider uuid:='22222222-2222-4222-8222-222222222222'; a jsonb; b jsonb; first_id uuid; expiry timestamptz; h text; device text:=repeat('a',64); i int;
begin
 if public.sol_guest_issue(outsider,repeat('f',64),'outsider')->>'status' <> 'forbidden' then raise exception 'nonowner issued invite';end if;
 if public.sol_guest_list(outsider)->>'status' <> 'forbidden' then raise exception 'nonowner list';end if;
 if public.sol_guest_open('bad',device)->>'status' <> 'invalid' then raise exception 'invalid token accepted';end if;
 for i in 1..30 loop
  h:=lpad(to_hex(i),64,'0');
  a:=public.sol_guest_issue(owner,h,'guest-'||i);
  if a->>'status' <> 'ok' then raise exception 'issue % failed: %',i,a;end if;
  if i=1 then first_id:=(a->>'id')::uuid;end if;
 end loop;
 if public.sol_guest_issue(owner,lpad(to_hex(31),64,'0'),'guest-31')->>'status' <> 'limit' then raise exception '31st invite accepted';end if;
 a:=public.sol_guest_list(owner);
 if jsonb_array_length(a->'invites')<>30 or a::text like '%token_hash%' or a::text like '%device_hash%' then raise exception 'bad list';end if;
 h:=lpad(to_hex(1),64,'0');
 a:=public.sol_guest_open(h,device);
 if a->>'status'<>'ok' then raise exception 'activation failed';end if;
 expiry:=(a->>'expires_at')::timestamptz;
 if expiry-(a->>'server_now')::timestamptz <> interval '168 hours' then raise exception 'wrong duration';end if;
 b:=public.sol_guest_open(h,device);
 if b->>'status'<>'ok' or (b->>'expires_at')::timestamptz<>expiry then raise exception 'reopen extended expiry';end if;
 if public.sol_guest_open(h,repeat('b',64))->>'status'<>'device_mismatch' then raise exception 'other device accepted';end if;
 if jsonb_array_length(a->'races')<>2 or a::text like '%PRIVATE-FIXTURE%' then raise exception 'race filtering or private metadata leak: %',a;end if;
 if public.sol_guest_revoke(outsider,first_id)->>'status'<>'forbidden' then raise exception 'nonowner revoked';end if;
 if public.sol_guest_revoke(owner,first_id)->>'status'<>'ok' or public.sol_guest_open(h,device)->>'status'<>'revoked' then raise exception 'revoke failed';end if;
 if public.sol_guest_open(lpad(to_hex(2),64,'0'),device)->>'status'<>'ok' then raise exception 'other guest affected';end if;
 if public.sol_guest_issue(owner,lpad(to_hex(31),64,'0'),'replacement')->>'status'<>'ok' then raise exception 'capacity not released';end if;
 update sol_guest_private.invites set activated_at=transaction_timestamp()-interval '169 hours',expires_at=transaction_timestamp()-interval '1 hour' where token_hash=lpad(to_hex(2),64,'0');
 if public.sol_guest_open(lpad(to_hex(2),64,'0'),device)->>'status'<>'expired' then raise exception 'expired invite accepted';end if;
 if public.sol_guest_issue(owner,lpad(to_hex(32),64,'0'),'after expiry')->>'status'<>'ok' then raise exception 'expiry did not free slot';end if;
 for i in 33..87 loop
  insert into sol_guest_private.invites(owner_id,label,token_hash,revoked_at) values(owner,'old-'||i,lpad(to_hex(i),64,'0'),clock_timestamp());
 end loop;
 a:=public.sol_guest_list(owner);
 if (select count(*) from jsonb_array_elements(a->'invites') r where r->>'revoked_at' is null and (r->>'expires_at' is null or (r->>'expires_at')::timestamptz>clock_timestamp()))<>30 then raise exception 'active invites hidden by history';end if;
end $$;
-- Set both timestamps from a single expression to satisfy exact duration check.
rollback;
