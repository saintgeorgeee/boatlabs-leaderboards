import { mkdir, writeFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { renderSite } from "./site-template.mjs";
import { renderHomePage } from "./home-template.mjs";
import { renderBuilderPage, renderMostPlayedTracks, builderModes } from "./builders.mjs";
import { PERFORMANCE_POINTS } from "./performance-weighting.mjs";
import { escape as e, documentPage, root, origin, source, table, link } from "./html.mjs";

const scale=PERFORMANCE_POINTS.map((v,i)=>`<span>P${i+1} <b>${v}</b></span>`).join("");
const slug=s=>s.toLowerCase().replace(/[^a-z0-9_-]+/g,"-")||"unknown";
const hours=ms=>ms==null?"—":(ms/3600000).toFixed(2);
const rank=r=>r?"#"+r:"—";
const alpha=(a,b)=>a.name.localeCompare(b.name);
const group=(rows,key)=> {
  const groups=new Map();
  for(const r of rows){
    if(!groups.has(r[key])) groups.set(r[key],[]);
    groups.get(r[key]).push(r);
  }
  return groups;
};

function ranked(players,wr){
  const list=players.filter(p=>!wr||p.wins).map(p=>({
    name:p.name,path:root+p.path,primary:wr?p.wins:p.points,secondary:wr?p.verified:p.rows.length,
    wins:p.wins,records:p.rows.filter(r=>!wr||r.position===1).map(({track,path,position,time,verified,points,difficulty})=>
      ({track,path,position,time,verified,points,difficulty:wr?difficulty:undefined}))
  })).sort((a,b)=>b.primary-a.primary||(wr?b.secondary-a.secondary:b.wins-a.wins)||alpha(a,b));
  // Shared ranks use the final position occupied by the tied group.
  for(let i=list.length-1;i>=0;i--){
    list[i].rank=list[i+1]?.primary===list[i].primary?list[i+1].rank:i+1;
  }
  return list;
}

export async function publish(cache){
  const {snapshot:s,builders:b}=cache;
  assert(b.tracks.length && s.performances.length && !s.failed);
  const at=s.fetchedAt, day=at.slice(0,10);
  const pageList=new Map();
  function add(path,title,description,options){
    assert(!pageList.has(path) && /^([a-z0-9_-]+\/)*$/.test(path),path);
    const html=documentPage({path,title,description,at,...options});
    pageList.set(path,{html,index:options.index!==false});
  }

  const byTrack=group(s.performances,"commandName");
  const tracks=new Map(b.tracks.map(t=>[t.command,{...t}]));
  for(const command of Object.keys(cache.trackFinishes)) {
    if(!tracks.has(command)) tracks.set(command,{command,track:command});
  }
  const registry=cache.trackPaths??={};
  const used=new Set(Object.values(registry));
  for(const t of tracks.values()){
    t.rows=(byTrack.get(t.command)||[]).sort((a,b)=>a.position-b.position);
    const first=t.rows[0];
    const id=typeof first?.trackId==="number"?"id:"+first.trackId:"command:"+t.command;
    const fallback="command:"+t.command;
    if(!registry[id]){
      let path=registry[fallback]||"tracks/"+slug(t.command)+"/";
      if(!registry[fallback]) for(let n=2;used.has(path);n++) path="tracks/"+slug(t.command)+"-"+n+"/";
      registry[id]=path;
      used.add(path);
    }
    t.path=registry[id];
    t.name=t.track;
    t.difficulty ||= first?.difficulty || "Unknown";
    t.ownerName=b.profiles[t.owner]?.name;
    t.wr=first?.position===1?first:null;
    for(const r of t.rows){
      assert.equal(r.points,PERFORMANCE_POINTS[r.position-1]);
    }
  }
  const rows=s.performances.map(r=>({...r,path:root+tracks.get(r.commandName).path}));
  const players=[...group(rows,"player")].map(([name,rows])=>({
    name,rows,path:"players/"+slug(name)+"/",
    points:rows.reduce((n,r)=>n+r.points,0),
    wins:rows.filter(r=>r.position===1).length,
    verified:rows.filter(r=>r.position===1&&r.verified).length
  }));
  // Never infer identity from a builder name. Keep the first URL for a confirmed UUID.
  const handles=cache.playerPaths??={};
  const taken=new Set(Object.values(handles));
  const ids=new Map();
  for(const p of players){
    const unique=new Set(p.rows.map(r=>r.uuid).filter(Boolean));
    if(unique.size===1){
      p.uuid=[...unique][0];
      ids.set(p.uuid,(ids.get(p.uuid)||0)+1);
    }
  }
  const activePaths=new Set();
  players.sort((a,b)=>Number(!!handles["uuid:"+b.uuid])-Number(!!handles["uuid:"+a.uuid]));
  for(const p of players){
    const key="name:"+p.name;
    const stable=p.uuid && ids.get(p.uuid)===1?"uuid:"+p.uuid:null;
    const found=stable && handles[stable];
    if(found) p.path=found;
    else if(handles[key]) p.path=handles[key];
    else for(let n=2;taken.has(p.path);n++) p.path="players/"+slug(p.name)+"-"+n+"/";
    if(activePaths.has(p.path)) {
      for(let n=2;taken.has(p.path);n++) p.path="players/"+slug(p.name)+"-"+n+"/";
    }
    activePaths.add(p.path);
    taken.add(p.path);
    handles[key]=p.path;
    if(stable) handles[stable]=p.path;
  }
  const wr=ranked(players,true), tt=ranked(players,false);
  const names=new Map(players.map(p=>[p.name,p]));
  for(const p of wr) names.get(p.name).wr=p.rank;
  for(const p of tt) names.get(p.name).tt=p.rank;
  assert.equal(s.records,s.winners.length);
  assert.equal(s.placements,rows.length);
  assert.equal(s.records,players.reduce((n,p)=>n+p.wins,0));
  for(const w of s.winners){
    const r=tracks.get(w.commandName).wr;
    assert(r.player===w.player && r.time===w.time && r.verified===w.verified);
  }
  const directory=[...tracks.values()].sort(alpha);
  const catalog={...b,tracks:b.tracks.map(t=>({...t,path:root+tracks.get(t.command).path}))};
  add("","Minecraft Ice Boat Racing","Compare BoatLabs world records, time trial points, track playtime and builders. Browse player profiles and individual track times.",{html:renderHomePage(s,b),type:"CollectionPage"});
  for(const [key,list,title,desc] of [
    ["wr",wr,"World record leaderboard","World records and verified wins by player"],
    ["tt",tt,"TT points leaderboard","Time trial points from top 20 finishes by player"]
  ]) add(key+"/",title,desc+" across "+s.tracksScanned+" BoatLabs tracks.",{html:renderSite(s,list,key==="wr",scale),type:"CollectionPage"});
  for(const mode of builderModes) add(mode.slug+"/","Builders: "+mode.label,"BoatLabs builders ranked by "+mode.label.toLowerCase()+" across open tracks with recorded playtime.",{at:b.fetchedAt,html:renderBuilderPage(catalog,mode),type:"CollectionPage"});
  add("tracks-most-played/","Most played tracks","BoatLabs tracks ranked by hours played, with difficulty and builder credits.",{at:b.fetchedAt,html:renderMostPlayedTracks(catalog),type:"CollectionPage"});

  add("players/","Ice boat racers","Find BoatLabs racers by Minecraft username, TT rank, points and world records.",{
    type:"CollectionPage",body:`<p>${players.length} usernames in the current ${link("tt/","TT points")} standings. Ranks include ties.</p>`+
    table(["Player","TT rank","Points","WRs"],players.sort(alpha).map(p=>[link(p.path,p.name),rank(p.tt),p.points,p.wins]))
  });
  const playerLink=name=>names.has(name)?link(names.get(name).path,name):e(name);
  add("tracks/","Ice boat tracks","Explore BoatLabs tracks by name, builder and current world record.",{
    type:"CollectionPage",body:`<p>${directory.length} tracks · ${link("tracks-most-played/","Sort by played hours")}</p>`+
    table(["Track","Builder","WR holder","Time"],directory.map(t=>[link(t.path,t.name),e(t.ownerName||"—"),t.wr?playerLink(t.wr.player):"—",e(t.wr?.time||"—")]))
  });

  const history=cache.playerHistory??={};
  for(const p of players){
    const log=history[p.path]??=[];
    const stats=[day,p.tt,p.points,p.wr||null,p.wins,p.verified];
    if(log.at(-1)?.[0]===day) log.pop();
    log.push(stats);
    const previous=log.at(-2);
    const delta=previous?previous[1]-p.tt:0;
    const desc=`As of ${day}, ${p.name} ranks #${p.tt} in BoatLabs time trials with ${p.points} TT points and holds ${p.wins} world record${p.wins===1?"":"s"} (${p.verified} verified).`;
    const results=p.rows.sort((a,b)=>a.position-b.position||a.track.localeCompare(b.track)).map(r=>[
      link(tracks.get(r.commandName).path,r.track),"P"+r.position,e(r.time)+(r.verified?' <b title="Verified">✓</b>':""),r.points
    ]);
    const trend=previous?`<h2>Recent snapshots</h2><p>TT rank since ${previous[0]}: ${delta>0?"up "+delta:delta<0?"down "+(-delta):"unchanged"}.</p>`+
      table(["UTC day","TT rank","Points","WR rank","WRs"],log.slice(-30).reverse().map(([d,tt,pts,wr,w])=>[d,rank(tt),pts,rank(wr),w])):"";
    add(p.path,p.name+" – Ice boat racing stats",desc,{
      heading:p.name,parent:["players/","Players"],index:p.rows.length>=2||p.rows[0].position<=3,
      entity:{"@type":"Thing",name:p.name,description:"Minecraft username in the BoatLabs time trial standings"},
      body:`<img width="64" height="64" src="https://minotar.net/helm/${encodeURIComponent(p.name)}/64" alt="" onerror="this.onerror=null;this.src='https://mc-heads.net/avatar/${encodeURIComponent(p.name)}/64'">
<p>${e(desc)}</p><p>${link("wr/","WR rank")} ${rank(p.wr)} · ${link("tt/","TT rank")} ${rank(p.tt)}</p>
<h2>Top 20 finishes · ${p.rows.length}</h2>${table(["Track","Place","Time","TT pts"],results)}<p><b>✓</b> Verified by source flag</p>${trend}`
    });
  }
  for(const t of directory){
    const w=t.wr;
    const desc=`${t.name} (${t.difficulty}) on BoatLabs. ${w?`${w.player} holds the world record at ${w.time} as of ${day}.`:"No recorded top time in this snapshot."}`;
    const times=t.rows.map(r=>[playerLink(r.player),"P"+r.position,e(r.time),r.verified?"Yes":"—",r.points]);
    const official=source+"/"+encodeURIComponent(t.command);
    add(t.path,t.name+(t.command===t.name?"":" ("+t.command+")")+" – Track times",desc,{
      heading:t.name,parent:["tracks/","Tracks"],index:!!w,
      entity:{"@type":"Thing",name:t.name,alternateName:t.command,url:official},
      body:`<p>${e(desc)}</p>
<p>${t.name!==t.command?"Command: "+e(t.command)+" · ":""}Builder: ${e(t.ownerName||"Unavailable")} · ${link("tracks-most-played/","Played hours")}: ${hours(t.ms)}</p>
<p><a href="${official}">Original BoatLabs track ↗</a> · ${link("wr/","World records")} · ${link("tt/","TT points")}</p>
${times.length?"<h2>Time trial results · Top 20</h2>"+table(["Player","Place","Time","Verified","TT pts"],times):""}`
    });
  }

  add("about/","About & ranking methods","How BoatLabs Leaderboards calculates world records, TT points, verified results and builder playtime from public track data.",{
    type:"AboutPage",body:`<p>BoatLabs Leaderboards is an independent community project, not an official BoatLabs service. In Minecraft ice boat racing, players steer boats over ice and compete for the fastest time on each course.</p>
<h2>World records</h2><p>The first entry on a BoatLabs track is its world record (WR) here. A verified WR is a first-place time with the source’s verified flag set. We do not judge runs. An unmarked time still counts. Times show seconds with milliseconds, with minutes before a colon for longer runs.</p>
<h2>Time trial points</h2><p>We add points for each top 20 placement across open tracks. No difficulty or playtime multiplier applies. Results outside the top 20 are not available here.</p><div class="scale">${scale}</div>
<p>Shared rank uses the last position in a tie: two racers tied for positions 4 and 5 both show #5. With sharing off, equal WR totals are ordered by verified wins, equal TT totals by wins, then by name. Home previews show list order.</p>
<h2>Builder standings</h2><p>We credit the owner listed by BoatLabs, not every collaborator. Total hours sum all recorded playtime across their tracks. Average divides that total by track count (minimum three). Top track counts only their most played course. Ranking uses unrounded values.</p>
<h2>Coverage and updates</h2><p>${s.records} WRs and ${s.placements} results across ${s.tracksScanned} open tracks. Source: <a href="${source}">BoatLabs</a>, via its public TimingSystems catalog and track leaderboards. Playtime snapshot: ${b.fetchedAt.slice(0,10)}. Tracks without recorded times contribute no driver results.</p>
<p>The daily job checks new tracks and changes in finish counts. Missing counters, corrections, name changes and verification updates can lag until the next full scan (normally weekly). Last full scan: ${cache.lastFullScan?.slice(0,10)||"unknown"}. The snapshot date is not a record date.</p>
<p>Player history shows up to 30 observed UTC dates per profile, not lifetime totals. Where a racer UUID is unavailable, a name change can split results and a reused name may combine accounts. Builder UUIDs do not establish racer identity. Missing dates do not imply zero points.</p>`
  });
  const urls=[];
  for(const [path,{html,index}] of pageList){
    assert.equal((html.match(/<h1\b/g)||[]).length,1,path);
    assert(html.includes('rel="canonical" href="'+origin+root+path+'"'));
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema.url,origin+root+path);
    for(const [,href] of html.matchAll(/<a\b[^>]* href="([^"]+)"/g)){
      const u=new URL(href,schema.url);
      if(u.origin===origin) assert(u.pathname.startsWith(root)&&pageList.has(u.pathname.slice(root.length)),path+" -> "+href);
    }
    await mkdir("site/"+path,{recursive:true});
    await writeFile("site/"+path+"index.html",html);
    if(index) urls.push("<url><loc>"+schema.url+"</loc></url>");
  }
  await copyFile("scripts/stats.css","site/stats.css");
  await writeFile("site/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join("\n")+"</urlset>");
  await writeFile("site/.leaderboard-cache.json",JSON.stringify(cache));
  await writeFile("site/.nojekyll","");
  console.log(`${pageList.size} pages; ${urls.length} sitemap entries; ${players.length} players; ${directory.length} tracks.`);
}
