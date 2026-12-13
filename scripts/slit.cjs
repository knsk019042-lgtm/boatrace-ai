// Execute the same inline routines as the research screen against daily API JSON.
const fs=require('node:fs')
const path=require('node:path')
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8')
const lines=html.split('\n')
const selected=['const v5key=', 'const num=', 'const W0=', 'const dot=', 'const v7date=', 'const v7eligible=',
  ...'v15refundNotice v9courses feature order windName v18mean v18band v18profiles v18stats v18adjust v26grad v26dot v21compact'.split(' ').map(k=>'function '+k+'(')]
const source=selected.map(prefix=>lines.find(l=>l.startsWith(prefix))).join('\n')+
  '\n'+html.slice(html.indexOf('// Slit research:'),html.indexOf('// End slit research'))
const api=Function(source+'\nreturn {slitModel,slitRun,v21compact,v18profiles}')()
module.exports=api
if(require.main===module){
  const folder=process.argv[2]
  const days=fs.readdirSync(folder).filter(f=>/^\d{8}\.json$/.test(f))
    .map(f=>f.replace(/^(....)(..)(..)\.json$/,'$1-$2-$3'))
  const fields={}
  function audit(label,ok){
    const a=fields[label]??={n:0,got:0}
    a.n++
    if(ok)a.got++
  }
  const lane=x=>Number.isInteger(x)&&x>=1&&x<=6
  const valid=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
  api.slitRun(days,d=>{
    const data=JSON.parse(fs.readFileSync(path.join(folder,d.replaceAll('-','')+'.json')))
    const races=Object.values(data.programs.stadiums).flatMap(v=>Object.values(v.races||{}))
    for(const r of races){
      audit('決まり手/R',lane(r.result?.technique_number))
      audit('風向/R',valid(r.preview?.wind_direction_number,1,17))
      audit('風速/R',valid(r.preview?.wind_speed,0,100))
      for(let i=1;i<=6;i++){
        const a=r.racers?.[i],p=r.preview?.racers?.[i],b=r.result?.racers?.[i]
        audit('本番ST',valid(b?.start_timing,0,1))
        audit('本番進入',lane(b?.course_number))
        audit('着順',lane(b?.place_number))
        audit('展示ST',valid(p?.start_timing,-1,1))
        audit('展示タイム',valid(p?.exhibition_time,1,20))
        audit('モーター番号',valid(a?.motor_number,1,999))
        audit('モーター2連率',valid(a?.motor_top_2_percent,0,100))
      }
    }
    return api.v21compact(races,d)
  },()=>{},model=>{
    if(process.argv[3])fs.writeFileSync(process.argv[3],require('node:v8').serialize(model.snapshot()),{flag:'wx'})
  }).then(report=>{
    console.log(report)
    console.log('\n公開APIの保存条件適用前　取得 / 欠損')
    for(const [label,{n,got}] of Object.entries(fields)){
      console.log(label,got+'/'+n,(100*got/n).toFixed(2)+'% / '+(100*(n-got)/n).toFixed(2)+'%')
    }
  })
}
