import { grandPrix, trackHistory, GP_POINTS } from "./grand-prix.mjs";
import { addBuilders, publishProfiles } from "./profiles.mjs";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { renderSite } from "./site-template.mjs";
import { renderHomePage } from "./home-template.mjs";
import { renderBuilderPage, renderMostPlayedTracks, builderModes } from "./builders.mjs";
import { PERFORMANCE_POINTS } from "./performance-weighting.mjs";
import { escape as e, documentPage, root, origin, source, table, link, brandImage, iconFile, logoFile, markFile, canonicalBase } from "./html.mjs";

const scale=PERFORMANCE_POINTS.map((v,i)=>`<span>P${i+1} <b>${v}</b></span>`).join("");
const slug=s=>s.toLowerCase().replace(/[^a-z0-9_-]+/g,"-")||"unknown";
const hours=ms=>ms==null?"—":(ms/3600000).toFixed(2);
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
  const tracks=new Map([...b.tracks,...(b.unmeasured||[])].map(t=>[t.command,{...t}]));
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
  const people=addBuilders(cache,tracks,players,activePaths,taken);
  const gp=grandPrix(add,cache,people,tracks);
  const ownerLink=t=>t.ownerPath?link(t.ownerPath,t.ownerName):"—";
  const catalog={...b,ownerPaths:cache.builderPaths,tracks:b.tracks.map(t=>({...t,path:root+tracks.get(t.command).path}))};
  add("","Minecraft Ice Boat Racing Stats","Your home for BoatLabs ice boat racing stats. Explore world records, time trials, Grand Prix results, builder rankings and player profiles.",{html:renderHomePage(s,b,gp),type:"CollectionPage"});
  for(const [key,list,title,desc] of [
    ["wr",wr,"World record leaderboard","World records and verified wins by player"],
    ["tt",tt,"TT points leaderboard","Time trial points from top 20 finishes by player"]
  ]) add(key+"/",title,desc+" across "+s.tracksScanned+" BoatLabs tracks.",{html:renderSite(s,list,key==="wr",scale),type:"CollectionPage"});
  for(const mode of builderModes) add(mode.slug+"/","Builders: "+mode.label,"BoatLabs builders ranked by "+mode.label.toLowerCase()+" across open tracks with recorded playtime.",{at:b.fetchedAt,html:renderBuilderPage(catalog,mode),type:"CollectionPage"});
  add("tracks-most-played/","Most played tracks","BoatLabs tracks ranked by hours played, with difficulty and builder credits.",{at:b.fetchedAt,html:renderMostPlayedTracks(catalog),type:"CollectionPage"});

  publishProfiles(add,cache,people,tracks);
  const playerLink=name=>names.has(name)?link(names.get(name).path,name):e(name);
  add("tracks/","Ice boat tracks","BoatLabs tracks, who built them and who holds each world record.",{
    type:"CollectionPage",heading:"Tracks",body:`<p class="counts">${directory.length} tracks · ${link("tracks-most-played/","All tracks by playtime →")}</p>
    <form id="member-filters" hidden role="search"><input type="search" aria-label="Search tracks, builders or WR holders" placeholder="Search tracks, builders or WR holders"></form>`+
    table(["Track","Builder","WR holder","Time"],directory.map(t=>[link(t.path,t.name),ownerLink(t),t.wr?playerLink(t.wr.player):"—",e(t.wr?.time||"—")]))+
    `<p id="no-results" role="status" hidden>No matching tracks.</p><script>
    const form=document.querySelector('#member-filters'),input=form.querySelector('input');
    const tracks=Array.from(document.querySelectorAll('tbody tr'),row=>[row,Array.from(row.cells,c=>c.textContent).slice(0,3).join(' ').toLowerCase()]);
    form.hidden=false;
    form.onsubmit=e=>e.preventDefault();
    input.oninput=()=>{
      const query=input.value.trim().toLowerCase();
      let matches=0;
      for(const [row,text] of tracks){row.hidden=!text.includes(query);if(!row.hidden)matches++}
      document.querySelector('#no-results').hidden=matches>0;
    };
    input.oninput();
    </script>`
  });

  for(const t of directory){
    const w=t.wr;
    const desc=`${t.name} (${t.difficulty}) on BoatLabs. ${w?`${w.player} holds the world record at ${w.time} as of ${day}.`:"No time is listed for this track."}`;
    const times=t.rows.map(r=>[playerLink(r.player),"P"+r.position,e(r.time),r.verified?"Yes":"—",r.points]);
    const official=source+"/"+encodeURIComponent(t.command);
    add(t.path,t.name+(t.command===t.name?"":" ("+t.command+")")+" – Track times",desc,{
      heading:t.name,parent:["tracks/","Tracks"],index:!!w,
      entity:{"@type":"Thing",name:t.name,alternateName:t.command,url:official},
      body:`<p>${e(desc)}</p>
<p>${t.name!==t.command?"Command: "+e(t.command)+" · ":""}Builder: ${ownerLink(t)} · ${link("tracks-most-played/","Played hours")}: ${hours(t.ms)} · Finishes: ${t.finishes?.toLocaleString("en-US")??"—"}</p>
<p><a href="${official}">Original BoatLabs track ↗</a> · ${link("wr/","World records")} · ${link("tt/","TT points")}</p>
${times.length?"<h2>Time trial results · Top 20</h2>"+table(["Player","Place","Time","Verified","TT pts"],times):""}${trackHistory(t.gps)}`
    });
  }

  add("about/","About & ranking methods","How BoatLabs Stats counts world records, awards TT and GP points, and ranks track builders.",{
    type:"AboutPage",heading:"Methodology",body:`<nav class="contents" aria-label="On this page"><a href="#records">World records</a><a href="#tt">Time trial points</a><a href="#profiles">Community profiles</a><a href="#gp">Grand Prix</a><a href="#builders">Builder standings</a><a href="#coverage">Coverage and updates</a></nav><article>
<p>BoatLabs Stats is an independent community project, not an official BoatLabs service. This project was made with the use of AI.</p>
<h2 id="records">World records</h2>
<p>The first time listed on each BoatLabs track counts as its world record (WR). A green check indicates that BoatLabs has verified the run. Both verified and unverified records count towards the WR leaderboard.</p>
<p>Times are shown to the nearest millisecond.</p>
<h2 id="tt">Time trial points</h2>
<p>TT points are awarded for top 20 finishes on open tracks. Each driver’s total is the sum of their points across all tracks. Track difficulty and playtime do not affect scoring. Results outside the top 20 are unavailable.</p>
<div class="scale">${scale}</div>
<p>Tied players share the last position in their group. For example, two players tied for fourth and fifth both rank fifth.</p>
<p>With shared ranks disabled, verified records break ties on the WR leaderboard and wins break ties on the TT leaderboard. Remaining ties are sorted by username. Homepage previews follow this order.</p>
<h2 id="profiles">Community profiles</h2>
<p>Profiles list a player as a <strong>racer</strong> if they have a current top 20 time, an archived GP start or a qualifying bonus. A <strong>builder</strong> is the listed owner of an open track. These roles reflect the available data, not the full BoatLabs membership.</p>
<p>Profiles are matched by Minecraft UUID where available. Otherwise, a unique username match is used, ignoring capitalization. Name changes may split results across profiles, and reused names may combine results from different accounts. A builder UUID alone does not confirm a racer’s identity.</p>
<p>A dash (—) indicates missing or inapplicable data. Partial totals show the number of tracks with available data. Averages require data for every track.</p>
<h2 id="gp">Grand Prix</h2>
<p>The archive includes finished events in the BoatLabs GrandPrix league with one completed final, a single heat, a winner and unambiguous finishing positions.</p>
<h3>Starts and finishes</h3>
<p>A start requires at least one recorded race lap. A listed position alone does not confirm a finish.</p>
<p>Finish counts are estimates based on laps and timing data. Drivers count as finishers if they complete the winner’s distance or cross the line at or after the winner’s final crossing. This includes lapped drivers.</p>
<p>A driver marked DNF never counts as a finisher. Only explicit DNFs count as retirements. They count towards starts but not average positions.</p>
<p>If a driver completes fewer laps and the timing data cannot be compared, the finish status remains unknown. A plus sign marks a minimum confirmed count, such as 12+ finishes. These estimates do not affect results or points. Timestamps are not displayed as elapsed times.</p>
<h3>Race statistics</h3>
<p>Positions gained equals starting position minus finishing position. Both positions must be available. Pole goes to the sole driver starting P1, not necessarily the fastest qualifier. The lowest positive race lap time counts as the fastest lap, including ties.</p>
<p>Win rate is the number of wins divided by starts. The leaderboard requires at least 10 starts. GP totals cover archived races only.</p>
<h3>GP Points</h3>
<p>The first 10 places score points. A DNF earns no points for position.</p>
<div class="scale">${GP_POINTS.map((v,i)=>`<span>P${i+1} <b>${v}</b></span>`).join("")}</div>
<p>The fastest race lap earns <strong>+3</strong> points. The fastest lap across completed qualifying sessions earns <strong>+2</strong>. Both bonuses apply regardless of grid or finishing position. Tied drivers receive the full bonus once per category. A qualifying bonus alone does not count as a start.</p>
<p>A <strong>Perfect Win (+1)</strong> requires first place in free practice, qualifying and the race at the same GP. Session results determine first place, not grid position or a tied lap time. The fastest race lap is not required. Practice alone awards no points. The maximum is 31 points per GP.</p>
<h2 id="builders">Builder standings</h2>
<p>Each track is credited to the owner listed by BoatLabs. Other contributors may not appear in the data. Finishes include repeat runs by the same player.</p>
<p><strong>Total playtime</strong> combines all hours played on a builder’s tracks. <strong>Average per track</strong> divides that total by the number of tracks and requires at least three tracks. <strong>Most played track</strong> ranks each builder by their single most played track. Rankings use unrounded values.</p>
<h2 id="coverage">Coverage and updates</h2>
<p>Track rankings cover the main BoatLabs server only. Event Server tracks are excluded.</p>
<p>This update includes ${s.records} WRs and ${s.placements} top 20 results across ${s.tracksScanned} open tracks. The numbers come from the public <a href="${source}">BoatLabs track list</a> and each track’s leaderboard. Tracks without a time don’t count towards driver rankings. Playtime was last checked on ${b.fetchedAt.slice(0,10)}.</p>
<p>Daily updates check for new tracks and changes in finish counts. Missing counters, corrections, name changes and verification updates may not appear until the next full scan, normally once a week. Last full scan: ${cache.lastFullScan?.slice(0,10)||"unknown"}.</p>
<p>The <a href="https://api.boatlabs.net/v1/timingsystems/getEvents">GP event list</a> is checked daily. Archived results may not reflect later corrections. Results are grouped by driver UUID and linked to profiles using the same matching rules described above.</p>
<p>The update date refers to the data collection, not the date a record was set.</p></article>`
  });
  const urls=[];
  const staticPages=new Set(["2026/","2026/awards/"]);
  for(const [path,{html,index}] of pageList){
    assert.equal((html.match(/<h1\b/g)||[]).length,1,path);
    assert(html.includes('rel="canonical" href="'+canonicalBase+path+'"'),path);
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema.url,origin+root+path);
    assert.equal(schema.isPartOf.name,"BoatLabs Stats");
    assert.equal(schema.isPartOf.url,origin+root);
    assert.equal(schema.isPartOf.image.url,origin+root+logoFile);
    assert(html.includes(brandImage)&&!html.includes(">BL<"),path);
    const head=html.split("</head>")[0];
    assert(head.includes('<link rel="icon" type="image/webp" sizes="192x192" href="'+origin+root+iconFile+'">'),path);
    assert(head.includes('<meta property="og:image" content="'+origin+root+logoFile+'">'),path);
    for(const [,href] of html.matchAll(/<a\b[^>]* href="([^"]+)"/g)){
      const u=new URL(href,schema.url);
      if(u.origin===origin) {
        const target=u.pathname.slice(root.length);
        assert(u.pathname.startsWith(root)&&(pageList.has(target)||staticPages.has(target)),path+" -> "+href);
      }
    }
    await mkdir("site/"+path,{recursive:true});
    await writeFile("site/"+path+"index.html",html);
    if(index) urls.push("<url><loc>"+schema.url+"</loc></url>");
  }
  // Frozen annual report and awards, linked from the home and excluded from the sitemap.
  await mkdir("site/2026", {recursive:true});
  for (const asset of ["index.html","style.css","story.js","skinview3d.js","skinview3d.LICENSE","report.json"]) {
    await copyFile("scripts/2026/"+asset, "site/2026/"+asset);
  }
  await mkdir("site/2026/awards", {recursive:true});
  for (const asset of ["index.html","awards.css","awards.js"]) {
    await copyFile("scripts/2026/awards/"+asset, "site/2026/awards/"+asset);
  }
  await copyFile("scripts/theme.css","site/theme.css");
  await copyFile("scripts/theme.js","site/theme.js");
  await copyFile("scripts/stats.css","site/stats.css");
  for(const file of [iconFile,logoFile,markFile,"boatlabs-favicon-gold-192.webp","boatlabs-favicon-192.webp","boatlabs-logo-512.webp"])await copyFile("scripts/brand/"+file,"site/"+file);
  await writeFile("site/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join("\n")+"</urlset>");
  await writeFile("site/.leaderboard-cache.json",JSON.stringify(cache));
  await writeFile("site/.nojekyll","");
  console.log(`${pageList.size} pages; ${urls.length} sitemap entries; ${people.length} players; ${directory.length} tracks.`);
}
