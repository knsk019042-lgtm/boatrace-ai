"""Concurrent tests against the disposable GitHub Actions fixture ONLY."""
import concurrent.futures as cf
import json, os, subprocess, time, statistics
from threading import Barrier

assert os.environ.get("PGDATABASE") == "guest_fixture", "fixture only"
assert os.environ.get("PGHOST") == "localhost", "local fixture only"
OWNER="11111111-1111-4111-8111-111111111111"
def sql(query):
    p=subprocess.run(["psql","-X","-Atq","-v","ON_ERROR_STOP=1","-c",query],
                     text=True,capture_output=True,timeout=20,check=True)
    return p.stdout.strip()
assert sql("select current_database()")=="guest_fixture"
assert sql("select count(*) from sol_guest_private.invites")=="0"
sql("""truncate sol_free_research.pilot_results,sol_free_research.pilot_observations;
insert into sol_free_research.pilot_results
select (now() at time zone 'Asia/Tokyo')::date,v,r,now()+interval '5 minutes','waiting'
from generate_series(1,24)v cross join generate_series(1,12)r;
insert into sol_free_research.pilot_observations
select day,venue,race,close_at,now()-interval '20 seconds',now()-interval '19 seconds',
jsonb_build_object('main',jsonb_build_array('1-2-3','1-2-4','1-3-2','1-3-4'),'hole','[]'::jsonb,
'stResearch',jsonb_build_object('boats',(select jsonb_agg(jsonb_build_object('lane',i,'course',i,'predicted',0.13,'private','fixture-only')) from generate_series(1,6)i)))
from sol_free_research.pilot_results;""")
def token(i): return format(i,"064x")
def device(i): return format(10000+i,"064x")
def call(q):
    start=time.monotonic()
    result=json.loads(sql("set role service_role; select "+q))
    return result,(time.monotonic()-start)*1000
def parallel(ids, fn):
    barrier=Barrier(len(ids))
    def task(i):
        barrier.wait(timeout=15)
        return i,fn(i)
    with cf.ThreadPoolExecutor(max_workers=len(ids)) as ex:
        return list(ex.map(task,ids))
issued=parallel(list(range(1,36)),lambda i:call("public.sol_guest_issue('%s','%s','fixture-%d')"%(OWNER,token(i),i)))
valid=[i for i,(r,_) in issued if r["status"]=="ok"]
assert len(valid)==30, len(valid)
assert sum(r["status"]=="limit" for _,(r,_) in issued)==5
latencies=[]
expiries={}
for wave in range(10):
    opened=parallel(valid,lambda i:call("public.sol_guest_open('%s','%s')"%(token(i),device(i))))
    for i,(r,ms) in opened:
        assert r["status"]=="ok",r["status"]
        assert len(r["races"])==288, len(r["races"])
        assert "fixture-only" not in json.dumps(r)
        if wave==0: expiries[i]=r["expires_at"]
        else: assert r["expires_at"]==expiries[i]
        latencies.append(ms)
assert sql("select count(*) from sol_guest_private.invites where activated_at is not null")=="30"
p95=sorted(latencies)[int(.95*len(latencies))-1]
print(f"35 concurrent issuance attempts: 30 accepted, 5 rejected")
print(f"30 simultaneous clients x 10 rounds: {len(latencies)} successful opens; 288 race records per response")
print(f"Local fixture DB + psql startup latency ms: median={statistics.median(latencies):.1f}, p95={p95:.1f}, max={max(latencies):.1f}")
print("Not a production Supabase/Vercel throughput or quota measurement.")
