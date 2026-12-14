import {practiceSeed} from "./gp-practice-seed.mjs";
import {setTimeout as delay} from "node:timers/promises";
import {readFile,writeFile} from "node:fs/promises";
import {gunzipSync,gzipSync} from "node:zlib";

const base="https://api.boatlabs.net/v1/timingsystems/";
async function request(path){
  const res=await fetch(base+path,{signal:AbortSignal.timeout(20000),headers:{"User-Agent":"BoatLabs-Leaderboards/1.0 (Grand Prix archive)"}});
  if(res.status!==200) throw Object.assign(Error("HTTP "+res.status),{status:res.status});
  return res.json();
}

export function practiceLeader(rounds){
  const practice=rounds.filter(r=>r.type==="PRACTICE"&&r.state==="FINISHED");
  if(practice.length!==1||practice[0].heats?.length!==1)return null;
  const heat=practice[0].heats[0];
  const leaders=heat.driver_details?.filter(d=>d.position===1);
  if(heat.state!=="FINISHED"||leaders?.length!==1||!leaders[0].uuid)return null;
  const {uuid,laps}=leaders[0];
  const time=Math.min(...(laps||[]).map(l=>l.time).filter(n=>Number.isSafeInteger(n)&&n>0));
  return Number.isFinite(time)?{uuid,time}:null;
}

// Retain public session results only, never sign-ups or server settings.
function compact(a,event){
  if(a.id!==event.id||a.state!=="FINISHED"||!Array.isArray(a.rounds)) throw Error("Incomplete event");
  const rounds=a.rounds.filter(r=>["FINAL","QUALIFICATION"].includes(r.type)).map(r=>({
    type:r.type,state:r.state,label:r.label,index:r.round_index,
    results:r.results?.map(({name,uuid,result})=>({name,uuid,result})),
    heats:r.heats?.map(h=>({label:h.label,state:h.state,drivers:h.driver_details?.map(d=>({
      name:d.name,uuid:d.uuid,pos:d.position,grid:d.start_position,dnf:d.dnf,lastPass:d.total_time,
      laps:d.laps?.map(l=>[l.time,l.pitStop?1:0,l.isFastest?1:0])
    }))}))
  }));
  return {id:a.id,name:a.name,date:event.race_date??a.date,track:event.track??a.track_name,
    trackId:a.raced_track_id??a.track_id,season:a.season,practice:practiceLeader(a.rounds),rounds};
}

export async function collectGP(previous={},limit=12,read=request,save=async()=>{}){
  const {events}=await read("getEvents");
  const list=events.filter(e=>e.league==="GrandPrix"&&e.state==="FINISHED"&&!e.track_hidden&&Number.isSafeInteger(e.id))
    .sort((a,b)=>b.date-a.date);
  if(!list.length||list.length<(previous.total||0)*0.9)throw Error("Unexpected Grand Prix catalog size");
  const races={...previous.races};
  const targets=list.filter(e=>!races[e.id]).slice(0,limit);
  if(!targets.length && list[0].id!==previous.checked)targets.push(list[0]);
  const data={races,total:list.length,checked:previous.checked,checkedAt:new Date().toISOString()};
  let next=0,done=0,stop=false,failed=0;
  async function worker(){
    while(!stop && next<targets.length){
      const e=targets[next++];
      try{
        const race=compact(await read("getEvent/"+e.id),e);
        races[e.id]=race;
        if(!targets.some(t=>!previous.races?.[t.id]) && e.id===list[0].id)data.checked=e.id;
        if(++done%100===0){console.log(done+" GPs cached");await save(data)}
      }catch(error){
        console.warn("GP "+e.id+": "+error.message);
        if([401,403,429,503].includes(error.status)||++failed>=5)stop=true;
      }
      await delay(350);
    }
  }
  await Promise.all([worker(),worker()]);
  console.log("GPs: "+Object.keys(races).length+" cached, "+list.length+" in catalog; "+next+" details requested");
  await save(data);
  return data;
}

if(process.argv[2]==="--bootstrap"){
  const save=data=>writeFile("gp-import.json.gz",gzipSync(JSON.stringify(data)));
  await collectGP({},800,request,save);
}

export async function restoreGP(cache,refresh=false){
  if(!cache.gp?.races)cache.gp=JSON.parse(gunzipSync(await readFile("gp-import.json.gz")));
  if(Object.keys(cache.gp.races).length<600)throw Error("GP history missing or incomplete");
  cache.gp.checkedAt??="2026-12-14T14:08:35Z"; // Original archive import
  for(const race of Object.values(cache.gp.races)){
    if(!Object.hasOwn(race,"practice")&&practiceSeed[race.id])race.practice=practiceSeed[race.id];
  }
  if(refresh){
    try{
      cache.gp=await collectGP(cache.gp);
    }catch(error){
      console.warn("Keeping archived GP data:",error.message);
    }
  }
  await writeFile("gp-import.json.gz",gzipSync(JSON.stringify(cache.gp)));
}
