import { career } from "./grand-prix.mjs";
import { builderModes, rankBuilders } from "./builders.mjs";
import { escape as e, link, table, origin, root } from "./html.mjs";

const number = n => n.toLocaleString("en-US");
const hours = n => n == null ? "—" : (n/3600000).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const rank = n => n ? "#"+n : "—";
const valid = n => Number.isSafeInteger(n) && n>=0;
const role = p => p.builder ? (p.tt||p.gp) ? "Racer & Builder" : "Builder" : "Racer";

export function addBuilders(cache, tracks, racers, activePaths, taken) {
  const b=cache.builders;
  const owners=new Map();
  for(const t of tracks.values()){
    const n=cache.trackFinishes[t.command];
    t.finishes=valid(n)?n:null;
    if(!t.ownerName) continue;
    if(!owners.has(t.owner)) owners.set(t.owner,{id:t.owner,name:t.ownerName,tracks:[],ranks:[]});
    owners.get(t.owner).tracks.push(t);
  }
  for(const mode of builderModes){
    for(const row of rankBuilders(b,mode)){
      owners.get(row.id)?.ranks.push(link(mode.slug+"/",mode.nav+" #"+row.rank));
    }
  }
  const people=[...racers], paths=cache.builderPaths??={};
  for(const owner of owners.values()){
    const lower=owner.name.toLowerCase();
    const matches=racers.filter(p=>p.uuid===owner.id);
    // Without racer UUIDs, only join unique current names, never fuzzy aliases.
    const candidates=racers.filter(p=>p.name.toLowerCase()===lower);
    const uniqueName=[...owners.values()].filter(o=>o.name.toLowerCase()===lower).length===1;
    let member=matches.length===1 ? matches[0] : null;
    if(!matches.length && uniqueName && candidates.length===1 && !candidates[0].rows.some(r=>r.uuid)){
      member=candidates[0];
    }
    if(!member || member.builder){
      const base="players/"+lower.replace(/[^a-z0-9_-]+/g,"-");
      let path=paths[owner.id]||base+"/";
      if(activePaths.has(path)||(!paths[owner.id]&&taken.has(path))) path=base+"-"+owner.id+"/";
      member={name:owner.name,path,rows:[]};
      people.push(member);
      activePaths.add(path);
    }
    paths[owner.id]=member.path;
    member.builder=owner;
    owner.tracks.sort((a,b)=>(b.ms??-1)-(a.ms??-1)||a.name.localeCompare(b.name));
    for(const t of owner.tracks) t.ownerPath=member.path;
  }
  return people.sort((a,b)=>a.name.localeCompare(b.name));
}

function aggregate(tracks,key,format){
  const known=tracks.filter(t=>valid(t[key]));
  if(!known.length) return "—";
  const sum=known.reduce((n,t)=>n+t[key],0);
  return format(sum)+(known.length===tracks.length?"":` <small>(${known.length}/${tracks.length} tracks)</small>`);
}

const cards=items=>`<dl class="facts">${items.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

function builderPanel(b,at){
  const tracks=b.tracks, best=tracks[0];
  const played=tracks.filter(t=>valid(t.ms));
  const avg=played.length===tracks.length?hours(played.reduce((s,t)=>s+t.ms,0)/tracks.length):"—";
  const facts=[
    ["Hours played",aggregate(tracks,"ms",hours)],
    ["Avg hours / track",avg],
    ["Finishes",aggregate(tracks,"finishes",number)]
  ];
  return `<section id="built"><h2>Tracks built</h2>
  ${cards(facts)}
  ${b.ranks.length?`<p class="ranks">${b.ranks.join(" · ")}</p>`:""}
  ${played.length===tracks.length && tracks.length>1?`<p class="ranks">Most played: ${link(best.path,best.name)} · ${hours(best.ms)} h</p>`:""}
  <details><summary>Built tracks · ${tracks.length}</summary>
  ${table(["Track","Difficulty","Hours","Finishes"],tracks.map(t=>[
    link(t.path,t.name),e(t.difficulty),hours(t.ms),t.finishes==null?"—":number(t.finishes)
  ]))}
  <p class="stamp">Open tracks credited to ${e(b.name)} · Playtime as of ${at.slice(0,10)}. Finishes count runs by all players, not unique racers.</p></details></section>`;
}

function racingPanel(p,tracks,log,day){
  if(log.at(-1)?.[0]===day) log.pop();
  log.push([day,p.tt,p.points,p.wr||null,p.wins,p.verified]);
  const previous=log.at(-2);
  const delta=previous?previous[1]-p.tt:0;
  const results=[...p.rows].sort((a,b)=>a.position-b.position||a.track.localeCompare(b.track)).map(r=>[
    link(tracks.get(r.commandName).path,r.track),"P"+r.position,e(r.time)+(r.verified?' <b title="Verified">✓</b>':""),r.points
  ]);
  const trend=previous?`<details><summary>Recent snapshots · ${Math.min(log.length,30)}</summary><p class="ranks">TT rank since ${previous[0]}: ${delta>0?"up "+delta:delta<0?"down "+(-delta):"unchanged"}.</p>`+
    table(["UTC day","TT rank","Points","WR rank","WRs"],log.slice(-30).reverse().map(([d,tt,pts,wr,w])=>[d,rank(tt),pts,rank(wr),w]))+"</details>":"";
  return `<section id="time-trials"><h2>Time trials</h2>
  ${cards([
    [link("tt/","TT rank"),rank(p.tt)],["TT points",number(p.points)],["Podiums",p.rows.filter(r=>r.position<=3).length],
    [link("wr/","WR rank"),rank(p.wr)],["World records",p.wins],["Verified WRs",p.verified]
  ])}
  <details><summary>Top 20 finishes · ${results.length}</summary>
  ${table(["Track","Place","Time","TT pts"],results)}<p class="stamp"><b>✓</b> Verified by BoatLabs</p></details>
  ${trend}</section>`;
}

function profileFilters(){
  return `<form id="member-filters" hidden role="search">
    <input type="search" aria-label="Search members" placeholder="Search username" autocomplete="off">
    <select aria-label="Filter by role"><option value="">All roles</option><option>Racer</option><option>Builder</option><option value="Racer &amp; Builder">Both roles</option></select>
  </form>`;
}
const searchScript=`<p id="no-results" role="status" hidden>No matching members.</p><script>
  const form=document.getElementById("member-filters");
  const entries=[...document.querySelectorAll("tbody tr")].map(row=>({
    row,name:row.querySelector("a").textContent.toLowerCase(),role:row.querySelector(".role").textContent
  }));
  function filter(){
    const query=form.elements[0].value.trim().toLowerCase(),role=form.elements[1].value;
    let any=false;
    for(const entry of entries){
      entry.row.hidden=!entry.name.includes(query)||!entry.role.includes(role);
      any ||= !entry.row.hidden;
    }
    document.getElementById("no-results").hidden=any;
  }
  form.hidden=false;
  form.oninput=filter;
  form.onsubmit=event=>event.preventDefault();
  filter();
</script>`;

export function publishProfiles(add,cache,people,tracks){
  const day=cache.snapshot.fetchedAt.slice(0,10), at=cache.builders.fetchedAt;
  const history=cache.playerHistory??={};
  add("players/","Players – Racers and builders","Browse BoatLabs Minecraft ice boat racers and track builders by username, role, time trial rank, points, world records and tracks built.",{
    type:"CollectionPage",body:`<p>${people.length} members · ${people.filter(p=>p.tt||p.gp).length} racers · ${people.filter(p=>p.builder).length} builders</p>
    <p class="stamp">Roles reflect top 20 finishes, Grand Prix starts or qualifying bonuses and open track credits. A dash means not listed.</p>${profileFilters()}`+
    table(["Player","TT rank","Points","WRs","Built"],people.map(p=>[link(p.path,p.name)+`<small class="role">${e(role(p))}</small>`,rank(p.tt),p.points??"—",p.wins??"—",p.builder?.tracks.length??"—"]))+searchScript
  });
  for(const p of people){
    const b=p.builder,n=b?.tracks.length;
    const racing=p.tt?`${p.name} ranks #${p.tt} in BoatLabs time trials with ${number(p.points)} TT points and ${p.wins} world record${p.wins===1?"":"s"}.`:"";
    const building=b?`${p.name} is credited with ${n} open BoatLabs track${n===1?"":"s"}, ${n===1?b.tracks[0].name:"including "+b.tracks[0].name}.`:"";
    const gp=p.gp?.finishes?`${p.name} has ${p.gp.starts} recorded Grand Prix start${p.gp.starts===1?"":"s"}, ${p.gp.finishes}${p.gp.unknown?"+":""} finishes and ${p.gp.wins} wins, with ${p.gp.points} GP points.`:"";
    const intro=[building,racing,gp].filter(Boolean).join(" ");
    const desc=intro||`${p.name} · BoatLabs Grand Prix · ${p.gp.starts} starts · ${p.gp.unknown?"Finish count unavailable":"0 finishes"}.`;
    const avatar="https://minotar.net/helm/"+encodeURIComponent(p.name)+"/64";
    const entity={"@type":"Thing",name:p.name,description:role(p)+" · "+desc,url:origin+root+p.path,image:avatar,
      subjectOf:b?.tracks.map(t=>({"@type":"WebPage",name:t.name,url:origin+root+t.path}))};
    add(p.path,p.name+" – "+role(p),desc,{
      heading:p.name,parent:["players/","Players"],index:!!b||p.gp?.starts>=2||p.gp?.podiums>0||p.rows.length>=2||p.rows[0]?.position<=3,
      entity,at:p.tt||p.gp?cache.snapshot.fetchedAt:at,
      body:`<img width="64" height="64" src="${avatar}" alt="" onerror="this.onerror=null;this.src='https://mc-heads.net/avatar/${encodeURIComponent(p.name)}/64'">
      <strong class="roles">${e(role(p))}</strong>${intro?`<p>${e(intro)}</p>`:""}
      <div class="profile-stats">
      ${p.tt?racingPanel(p,tracks,history[p.path]??=[],day):""}
      ${p.gp?career(p.gp):""}
      ${b?builderPanel(b,at):""}
      </div>`
    });
  }
}
