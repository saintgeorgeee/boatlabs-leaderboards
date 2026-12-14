import {renderSite} from "./site-template.mjs";
import {previewRow} from "./home-template.mjs";
import {escape as e,link,table,root} from "./html.mjs";

const positive=n=>Number.isSafeInteger(n)&&n>0;
const key=s=>String(s||"").replaceAll("-","").toLowerCase();
const date=r=>new Date(r.date*1000).toISOString().slice(0,10);
const racePath=r=>"events/"+r.id+"/";
const fmt=n=>positive(n)?Math.floor(n/60000)+":"+String(Math.floor(n/1000)%60).padStart(2,"0")+"."+String(n%1000).padStart(3,"0"):"—";
const place=n=>positive(n)?"P"+n:"—";
const avg=ns=>ns.length?(ns.reduce((a,b)=>a+b,0)/ns.length).toFixed(1):"—";
const meanGain=rows=>avg(rows.filter(d=>d.grid&&d.finish).map(d=>d.grid-d.finish));
const result=d=>d.qualOnly?"Qualifying only":d.dnf?"DNF":place(d.finish);
const driverLink=p=>link(p.path,p.name);
export const GP_POINTS=[25,18,15,12,10,8,6,4,2,1];
const gpScale=GP_POINTS.map((n,i)=>`<span>P${i+1} <b>${n}</b></span>`).join("")+'<span>Fastest race lap +3</span><span>Fastest qualifying time +2</span><span>Perfect Win +1 · P1 in free practice, qualifying and race</span><span>Time bonuses count even outside the top 10, including ties. No separate practice points.</span>';
const withHead=p=>{
  const name=encodeURIComponent(p.name);
  return `<a class="gp-driver" href="${root}${p.path}"><img width="28" height="28" loading="lazy" decoding="async" src="https://minotar.net/helm/${name}/32" onerror="this.onerror=null;this.src='https://mc-heads.net/avatar/${name}/32'" alt=""><span>${e(p.name)}</span></a>`;
};
const labels={wins:"Wins",points:"GP Points",podiums:"Podiums",poles:"Pole positions",fastest:"Fastest laps",starts:"Starts",rate:"Win rate"};
const board=k=>"events/"+k+"/";
const tabs=()=>`<nav class="gp-nav">${link("events/","Race archive")}${Object.entries(labels).map(([k,v])=>link(board(k),v)).join("")}</nav>`;
export const finishText=p=>p.unknown?(p.finishes?p.finishes+"+":"—"):String(p.finishes);
const {rate,...counts}=labels;
const facts=p=>`<dl class="facts">${Object.entries({...counts,finishes:"Finishes",rate}).map(([k,v])=>`<div><dt>${v}</dt><dd>${k==="finishes"?finishText(p):k==="rate"?(p.starts?p.rate.toFixed(1)+"%":"—"):p[k]}</dd></div>`).join("")}</dl>`;
const times=d=>d.laps?.map(l=>l[0]).filter(positive)||[];

// Last pass is sometimes a Unix timestamp, sometimes elapsed milliseconds.
function clock(t){
  if(!positive(t))return null;
  if(t<86400000)return "duration";
  if(t>=1e12&&t<1e13)return "epoch";
  return null;
}
export function completion(d,winner){
  if(d.dnf)return false;
  if(!positive(d.count)||!positive(winner.count))return null;
  if(d.count>=winner.count)return true;
  for(const field of ["lastPass","rawTime"]){
    if(clock(d[field])&&clock(d[field])===clock(winner[field]))return d[field]>=winner[field];
  }
  return null;
}

export function classify(race){
  const finals=race.rounds.filter(r=>r.type==="FINAL"&&r.state==="FINISHED");
  if(finals.length!==1||finals[0].heats?.length!==1)return null;
  const final=finals[0],heat=final.heats[0];
  const rows=[],ids=new Set();
  for(const d of heat.drivers||[]){
    const id=key(d.uuid);
    if(!d.name||!id||ids.has(id))return null;
    const record=final.results?.find(r=>key(r.uuid)===id)?.result;
    const laps=times(d);
    if(!laps.length&&!positive(record?.laps))continue;
    ids.add(id);
    const dnf=!!(d.dnf||record?.dnf);
    const finish=dnf?null:positive(d.pos)?d.pos:null;
    rows.push({id,name:d.name,finish,lastPass:d.lastPass,rawTime:record?.time,grid:positive(d.grid)?d.grid:null,dnf,
      best:laps.length?Math.min(...laps):null,laps:d.laps||[],time:positive(record?.time)&&record.time<86400000?record.time:null,count:record?.laps??laps.length});
  }
  const positions=rows.map(d=>d.finish).filter(Boolean);
  if(heat.state!=="FINISHED"||!positions.includes(1)||new Set(positions).size!==positions.length)return null;
  const best=Math.min(...rows.map(d=>d.best||Infinity));
  const winner=rows.find(d=>d.finish===1);
  const poles=rows.filter(d=>d.grid===1);
  for(const d of rows){
    d.completed=completion(d,winner);
    d.pole=poles.length===1&&d.grid===1;
    d.fastest=d.best===best;
    d.points=(GP_POINTS[d.finish-1]??0)+(d.fastest?3:0);
  }
  return rows.sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity)||b.count-a.count);
}

// Award the qualifying bonus by UUID, independent of start grid and race participation.
export function scoreGP(race){
  const rows=classify(race);
  if(!rows)return null;
  const entries=race.rounds.filter(r=>r.type==="QUALIFICATION"&&r.state==="FINISHED")
    .flatMap(r=>r.results||[]).filter(x=>positive(x.result?.best_lap));
  const best=Math.min(...entries.map(x=>x.result.best_lap));
  const scorers=new Map(rows.map(d=>[d.id,d]));
  for(const entry of entries){
    const id=key(entry.uuid);
    if(!id||!entry.name||entry.result.best_lap!==best)continue;
    const d=scorers.get(id)??{id,name:entry.name,qualOnly:true,points:0};
    if(d.qualifying)continue;
    d.qualifying=best;
    d.points+=2;
    scorers.set(id,d);
  }
  // A tied fastest lap or a grid P1 is not necessarily a classified session win.
  const winner=rows[0];
  const sessions=race.rounds.filter(r=>r.type==="QUALIFICATION"&&r.state==="FINISHED");
  const heats=sessions.length===1?sessions[0].heats:[];
  const first=heats?.length===1&&heats[0].state==="FINISHED"
    ?heats[0].drivers?.filter(d=>d.pos===1&&times(d).length):[];
  if(first?.length===1&&key(first[0].uuid)===winner.id&&
     key(race.practice?.uuid)===winner.id&&positive(race.practice.time)){
    winner.perfect=true;
    winner.points++;
  }
  return {rows,scorers:[...scorers.values()]};
}
const bonus=d=>[d.fastest?"Fastest lap +3":"",d.qualifying?"Qualifying +2":"",d.perfect?"Perfect Win +1":""].filter(Boolean).join(" · ");

function summaries(drivers){
  for(const p of drivers){
    p.starts=p.runs.filter(d=>!d.qualOnly).length;
    p.finishes=p.runs.filter(d=>d.completed===true).length;
    p.unknown=p.runs.filter(d=>d.completed===null).length;
    p.points=p.runs.reduce((sum,d)=>sum+d.points,0);
    p.wins=p.runs.filter(d=>d.finish===1).length;
    p.perfect=p.runs.filter(d=>d.perfect).length;
    p.podiums=p.runs.filter(d=>d.finish&&d.finish<=3).length;
    p.poles=p.runs.filter(d=>d.pole).length;
    p.fastest=p.runs.filter(d=>d.fastest).length;
    p.rate=p.starts?100*p.wins/p.starts:null;
    p.dnfs=p.runs.filter(d=>d.dnf).length;
  }
}

export function career(p){
  const note=p.unknown?`<small class="role">Finish status unavailable for ${p.unknown} of ${p.starts} starts.</small>`:"";
  if(!p.finishes)return `<section class="gp-compact"><h2>Grand Prix</h2><p>Starts: ${p.starts} · Finishes: ${finishText(p)}${note}</p></section>`;
  return `<section><h2>Grand Prix</h2>${facts(p)}${note}<small class="role">${link("about/","How finishes are estimated")}</small>
  <p>${p.perfect?`<b>Perfect Wins: ${p.perfect}</b> · `:""}${p.dnfs?p.dnfs+" flagged DNF · ":""}Average listed position ${avg(p.runs.map(d=>d.finish).filter(Boolean))} · Average positions gained ${meanGain(p.runs)}</p>
  <details class="gp-history"><summary>GP history · ${p.runs.length}</summary>${table(["Date","Track","Grid","Result","GP pts","Best lap"],p.runs.map(d=>[
    link(racePath(d.race),date(d.race)),e(d.race.track),place(d.grid),result(d)+(d.qualOnly||d.dnf?"":`<small class="role">${d.completed===null?"Unknown":d.completed?"Finished":"Not finished"}</small>`),d.points+(bonus(d)?`<small class="role">${bonus(d)}</small>`:""),fmt(d.best)
  ]))}</details><p class="stamp">${link("events/","All Grand Prix")} · ${link("about/","Coverage & counting rules")}</p></section>`;
}

export function trackHistory(races){
  if(!races?.length)return "";
  const best=races.flatMap(r=>r.rows).filter(d=>d.best).sort((a,b)=>a.best-b.best)[0];
  return `<h2>Grand Prix · ${races.length}</h2>
  ${best?`<p>Fastest recorded GP lap: ${fmt(best.best)} · ${driverLink(best.driver)}</p>`:""}
  ${table(["Event","Winner","Time"],races.map(r=>[link(racePath(r),r.name),driverLink(r.rows[0].driver),fmt(r.rows[0].time)]))}`;
}

function raceBody(r,drivers){
  const q=r.rounds.filter(x=>x.type==="QUALIFICATION"&&x.state==="FINISHED");
  const pace=r.rows.filter(d=>d.laps.length).map(d=>{
    const fastest=d.best;
    return `<details><summary>${e(d.name)} · ${fmt(fastest)}</summary><div class="splits">${d.laps.map(([ms,pit],i)=>
      `<span>${i+1} ${ms===fastest?"<b>"+fmt(ms)+"</b>":fmt(ms)}${pit?" PIT":""}</span>`).join("")}</div></details>`;
  }).join("");
  return `<p>${date(r)} · ${r.course?link(r.course.path,r.course.name):e(r.track)} · ${r.rows.length} classified starts</p>
  <p class="stamp">${[["Fastest race lap +3","fastest","best"],["Fastest qualifying time +2","qualifying","qualifying"]].map(([label,flag,time])=>{
    const winners=r.scorers.filter(d=>d[flag]);
    return winners.length?`<b>${label}</b> · ${winners.map(d=>driverLink(d.driver)).join(", ")} · ${fmt(winners[0][time])}`:"";
  }).filter(Boolean).join("<br>")}</p>
  ${r.rows[0].perfect?`<p class="stamp"><b>Perfect Win +1</b> · ${driverLink(r.rows[0].driver)} · Free practice P1 (${fmt(r.practice.time)}), qualifying P1 and race P1</p>`:""}
  <h2>Race results</h2>${table(["Pos","Driver","Grid","Laps","Time","Best lap","GP pts"],r.rows.map(d=>[
    result(d),driverLink(d.driver),place(d.grid),d.count,d.dnf?"—":fmt(d.time),d.fastest?"<b>"+fmt(d.best)+"</b>":fmt(d.best),d.points
  ]))}<p class="stamp">Only explicit DNFs are marked. Time covers recorded laps, not necessarily full race distance. Green marks the fastest recorded lap. Grid is the starting position.</p>
  ${q.map(round=>round.heats?.filter(h=>h.drivers?.length).map(h=>`<details><summary>${e(round.label||"Qualifying")} · ${e(h.label||"Results")}</summary>${table(["Place","Driver","Best lap"],[...h.drivers].sort((a,b)=>a.pos-b.pos).map(d=>{
    const p=drivers.get(key(d.uuid)),laps=times(d);
    return [place(d.pos),p?driverLink(p):e(d.name||"—"),laps.length?fmt(Math.min(...laps)):"—"];
  }))}</details>`).join("")).join("")}
  ${pace?"<h2>Lap times</h2>"+pace:""}<p><a href="https://api.boatlabs.net/v1/timingsystems/getEvent/${r.id}">BoatLabs event data ↗</a></p>`;
}

const filters=`<form id="member-filters" hidden role="search"><input type="search" placeholder="Search events, tracks or winners" aria-label="Search events, tracks or winners"><select aria-label="Year"><option value="">All years</option></select></form>`;
const filterScript=`<p hidden id="none">No matching races.</p><script>
const form=document.querySelector("form"),[input,year]=form.elements;
const entries=[...document.querySelectorAll("tbody tr")].map(row=>({row,text:row.innerText.toLowerCase(),year:row.cells[0].textContent.slice(0,4)}));
if(!year.hidden)for(const y of new Set(entries.map(x=>x.year)))year.add(new Option(y,y));
form.hidden=false;form.onsubmit=e=>e.preventDefault();
form.oninput=()=>{
 let any=false;
 for(const x of entries){
  x.row.hidden=(year.value&&x.year!==year.value)||!x.text.includes(input.value.trim().toLowerCase());
  any ||= !x.row.hidden;
 }
 document.getElementById("none").hidden=any;
};
</script>`;

export function grandPrix(add,cache,people,tracks){
  if(!cache.gp)throw Error("Missing GP cache");
  const drivers=new Map(), races=[];
  for(const raw of Object.values(cache.gp.races).sort((a,b)=>b.date-a.date||b.id-a.id)){
    const scored=scoreGP(raw);
    if(!scored)continue;
    const {rows,scorers}=scored;
    const course=(positive(raw.trackId)&&tracks.get(cache.snapshot.performances.find(x=>x.trackId===raw.trackId)?.commandName))||tracks.get(raw.track);
    const r={...raw,rows,scorers,course};
    races.push(r);
    if(course)(course.gps??=[]).push(r);
    for(const d of scorers){
      const p=drivers.get(d.id)??{id:d.id,name:d.name,runs:[]};
      drivers.set(d.id,p);
      d.race=r;d.driver=p;p.runs.push(d);
    }
  }
  if(races.length<cache.gp.total*0.85)throw Error("No usable GP results");
  const all=[...drivers.values()];
  summaries(all);
  const known=new Map(),byName=new Map(),used=new Set(people.map(p=>p.path));
  const gpPaths=cache.gpPaths??={};
  for(const p of people){
    const id=p.uuid||p.builder?.id;
    if(id)known.set(id,p);
    byName.set(p.name.toLowerCase(),p);
  }
  const names=new Set(),duplicates=new Set();
  for(const p of all){
    const n=p.name.toLowerCase();
    if(names.has(n))duplicates.add(n);
    names.add(n);
  }
  for(const p of all){
    const n=p.name.toLowerCase(),candidate=byName.get(n);
    let member=known.get(p.id);
    if(!member&&!duplicates.has(n)&&candidate&&!candidate.builder&&!candidate.rows.some(x=>x.uuid))member=candidate;
    if(!member||member.gp){
      const slug=n.replace(/[^a-z0-9_-]+/g,"-")||"driver";
      let path=gpPaths[p.id]||"players/"+slug+"/";
      if(used.has(path))path="players/"+slug+"-"+p.id+"/";
      member={name:p.name,rows:[],path};
      people.push(member);used.add(path);
    }
    member.gp=p;
    p.path=gpPaths[p.id]=member.path;
  }
  people.sort((a,b)=>a.name.localeCompare(b.name));
  const parent=["events/","Grand Prix"];
  const coverage=`<p class="stamp">${races.length} of ${cache.gp.total} finished Grand Prix included · ${link("about/","Counting rules")} · GP data checked ${cache.gp.checkedAt.slice(0,10)} UTC</p>`;
  add("events/","Grand Prix archive","BoatLabs Grand Prix results, winners, qualifying and individual lap times by track and year.",{
    type:"CollectionPage",body:tabs()+coverage+filters+table(["Date","Event","Track","Winner"],races.map(r=>[
      date(r),link(racePath(r),r.name),r.course?link(r.course.path,r.course.name):e(r.track),driverLink(r.rows[0].driver)
    ]))+filterScript
  });
  for(const r of races){
    const desc=`${r.rows[0].name} won ${r.name} on ${r.track} on ${date(r)}. BoatLabs race results and lap times.`;
    add(racePath(r),r.name+" · "+r.track,desc,{heading:r.name,parent,body:`<section class="gp-results">${raceBody(r,drivers)}</section>`});
  }

  const previews={};
  for(const [k,label] of Object.entries(labels)){
    const list=all.filter(p=>k==="rate"?p.starts>=10:p[k]>0).sort((a,b)=>b[k]-a[k]||b.starts-a.starts||a.name.localeCompare(b.name));
    if(k==="wins"||k==="points"){
      previews[k]=list.slice(0,3).map((p,i)=>previewRow({name:p.name,value:p[k]},i,k==="wins"?"wins":"pts",cache.snapshot.fetchedAt)).join("");
      const wins=k==="wins";
      let shared;
      const players=list.map((p,i)=>{
        if(!i||list[i-1][k]!==p[k])shared=i+1;
        return {name:p.name,path:root+p.path,rank:shared,primary:p[k],secondary:p.starts,
          records:p.runs.filter(d=>wins?d.finish===1:d.points>0).map(d=>({
            track:d.race.course?.name||d.race.track,path:root+racePath(d.race),
            time:date(d.race),position:d.finish,points:d.points,result:result(d),bonus:bonus(d)
          }))};
      });
      add(board(k),"Grand Prix · "+label,"BoatLabs Grand Prix drivers ranked by "+label.toLowerCase()+" across archived races.",{
        parent,type:"CollectionPage",at:cache.gp.checkedAt,
        html:renderSite({fetchedAt:cache.gp.checkedAt,races:races.length},players,wins,gpScale,true)
      });
      continue;
    }
    let rank;
    const rows=list.map((p,i)=>{
      if(!i||list[i-1][k]!==p[k])rank=i+1;
      return ["#"+rank,withHead(p),k==="rate"?p.rate.toFixed(1)+"%":p[k],k==="starts"?p.wins:p.starts];
    });
    add(board(k),"Grand Prix · "+label,"BoatLabs Grand Prix drivers ranked by "+label.toLowerCase()+" across archived races.",{
      parent,type:"CollectionPage",body:tabs()+coverage+(k==="rate"?"<p>Minimum 10 starts.</p>":"")+filters.replaceAll("events, tracks or winners","driver").replace("<select","<select hidden")+'<section class="gp-board">'+table(["Rank","Driver",label,k==="starts"?"Wins":"Starts"],rows)+'</section>'+filterScript.replace("No matching races.","No matching drivers.")
    });
  }
  console.log(`GP: ${races.length} races · ${all.length} drivers · ${races.filter(r=>!r.course).length} unlinked tracks`);
  return `<h2 class="group-title">Grand Prix</h2><section class="choices">
  <a class="choice" href="./events/wins/"><span class="tag">GRAND PRIX WINS</span><h3>Current leaders</h3><div class="preview">${previews.wins}</div><span class="arrow">View full leaderboard →</span></a>
  <a class="choice performance" href="./events/points/"><span class="tag">GP POINTS LEADERBOARD</span><h3>Current leaders</h3><div class="preview">${previews.points}</div><span class="arrow">View full leaderboard →</span></a></section>
  <a href="./events/" style="display:flex;justify-content:space-between;margin-top:12px;padding:13px 18px;font-size:13px;font-weight:700;border-radius:12px;border:1px solid var(--line);background:#10161f;color:var(--gold);text-decoration:none">Grand Prix archive <span>${races.length} races →</span></a>`;
}
