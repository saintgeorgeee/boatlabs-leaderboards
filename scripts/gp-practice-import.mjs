import {gunzipSync} from "node:zlib";
import {readFile,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";
import {classify} from "./grand-prix.mjs";
const {races}=JSON.parse(gunzipSync(await readFile("gp-import.json.gz")));
const results={};
for(const race of Object.values(races).reverse()){
  if(Object.hasOwn(race,"practice"))continue;
  const winner=classify(race)?.[0];
  const pole=race.rounds.find(r=>r.type==="QUALIFICATION"&&r.state==="FINISHED")?.heats[0]?.drivers.find(d=>d.pos===1);
  if(!winner||pole?.uuid.replaceAll("-","")!==winner.id)continue;
  const res=await fetch("https://api.boatlabs.net/v1/timingsystems/getEvent/"+race.id,{signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error("HTTP "+res.status);
  const a=await res.json();
  if(a.id!==race.id)throw Error("ID mismatch");
  results[a.id]=a.rounds.filter(r=>!["FINAL","QUALIFICATION"].includes(r.type)).map(r=>({
    type:r.type,label:r.label,state:r.state,first:r.results?.[0],
    heats:r.heats?.map(h=>({state:h.state,leaders:h.driver_details?.filter(d=>d.position===1).map(d=>({name:d.name,uuid:d.uuid,time:Math.min(...d.laps.map(l=>l.time).filter(n=>n>0))}))}))
  }));
  const n=Object.keys(results).length;
  if(n<=2||n%50===0)console.log(n,a.id,JSON.stringify(results[a.id]).slice(0,600));
  await writeFile("practice.json",JSON.stringify(results));
  await wait(400);
}
