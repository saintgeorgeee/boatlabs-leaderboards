import { grandPrix, trackHistory, GP_POINTS } from "./grand-prix.mjs";
import { addBuilders, publishProfiles } from "./profiles.mjs";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { renderSite } from "./site-template.mjs";
import { renderHomePage } from "./home-template.mjs";
import { renderBuilderPage, renderMostPlayedTracks, builderModes } from "./builders.mjs";
import { PERFORMANCE_POINTS } from "./performance-weighting.mjs";
import { escape as e, documentPage, root, origin, source, table, link, brandImage, iconFile, logoFile } from "./html.mjs";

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
  add("","Minecraft Ice Boat Racing Stats","Minecraft ice boat racing on BoatLabs. World records, TT points, Grand Prix results, player profiles and track stats.",{html:renderHomePage(s,b,gp),type:"CollectionPage"});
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
    const desc=`${t.name} is a BoatLabs track${t.difficulty==="Unknown"?"":" rated "+t.difficulty.toLowerCase()}. ${w?`As of ${day}, ${w.player} holds the WR with a time of ${w.time}.`:"No time was listed when we last checked."}`;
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

  add("about/","About & ranking methods","How BoatLabs Leaderboards counts world records, awards TT and GP points, and ranks track builders.",{
    type:"AboutPage",heading:"Methodology",body:`<nav class="contents" aria-label="On this page"><a href="#records">World records</a><a href="#tt">Time trial points</a><a href="#profiles">Community profiles</a><a href="#gp">Grand Prix</a><a href="#builders">Builder standings</a><a href="#coverage">Coverage and updates</a></nav><article>
<p>BoatLabs Leaderboards is an unofficial site for the BoatLabs ice boat racing community. I used AI to help build the site and write some of the text.</p>
<p>BoatLabs races take place on ice tracks in Minecraft. In time trials, you’re racing the clock. In a Grand Prix, you’re racing other drivers.</p>
<h2 id="records">World records</h2>
<p>We count the fastest time listed on each BoatLabs track as its world record (WR). The green check means BoatLabs has marked the run as verified. We don’t review runs ourselves, and a WR still counts without the check.</p>
<p>Times include milliseconds. For example, 1:02.345 means one minute and 2.345 seconds.</p>
<h2 id="tt">Time trial points</h2>
<p>Finish in the top 20 on an open track and you earn TT points. Your total is the sum across all tracks. A win is worth 100 points, whether the track is easy, hard, popular or rarely played.</p>
<div class="scale">${scale}</div>
<p>We only have the top 20 times for each track. If two players tie for fourth and fifth on a leaderboard, both show up as #5 with shared ranks on.</p>
<p>Turn shared ranks off and the player with more verified WRs comes first on the WR board. On the TT board, more wins break the tie. If it’s still a tie, we sort by name. The homepage shows players in that order.</p>
<h2 id="profiles">Community profiles</h2>
<p>A <strong>racer</strong> has a current top 20 time, a GP start or a qualifying bonus in the archive. A <strong>builder</strong> owns an open track according to BoatLabs. You can be both. Players who don’t appear in those results or track credits won’t have a profile here.</p>
<p>We match accounts by Minecraft UUID when we can. Otherwise we look for a single matching username, ignoring capitalization. Names alone can be misleading: a name change can split one player’s results, and a reused name can mix up two players. A builder ID alone doesn’t confirm who raced.</p>
<p>A dash (—) means the number is missing or doesn’t apply. If a total only covers some tracks, we show how many. We only show an average when we have data for every track.</p>
<h2 id="gp">Grand Prix</h2>
<p>The archive covers finished races in the BoatLabs GrandPrix league. We need one completed final with a single heat, a clear winner and unambiguous finishing positions.</p>
<h3>Starts and finishes</h3>
<p>A start counts once a driver records a race lap. Having a position in the results doesn’t always mean they finished.</p>
<p>We estimate finishes from lap counts and timing data. A driver counts as a finisher if they completed as many laps as the winner or crossed the line at or after the winner’s final crossing. That includes lapped drivers.</p>
<p>A driver marked DNF never counts as a finisher. Only explicit DNFs count as retirements. They count towards starts but not average positions.</p>
<p>If a driver completed fewer laps and we can’t compare the timing data, we leave the finish unknown. For example, 12+ means we can confirm at least 12 finishes. These estimates don’t change race results or points. We leave out timestamps that aren’t elapsed times.</p>
<h3>Race statistics</h3>
<p>Start eighth and finish fifth, and you’ve gained three places. We only calculate this when we know both positions. Pole goes to the only driver starting P1, who isn’t always the fastest qualifier. The fastest lap is the quickest valid race lap above zero. Ties count.</p>
<p>Win rate is wins divided by starts. You need at least 10 starts to appear on that leaderboard. All GP totals cover the races in this archive only.</p>
<h3>GP Points</h3>
<p>The first 10 places score points. A DNF earns no points for position.</p>
<div class="scale">${GP_POINTS.map((v,i)=>`<span>P${i+1} <b>${v}</b></span>`).join("")}</div>
<p>The fastest race lap earns <strong>+3</strong>. The fastest qualifying lap across completed sessions earns <strong>+2</strong>. You can earn both, regardless of where you start or finish. Tied drivers each get the full bonus once per category. You can score in qualifying without starting the race.</p>
<p>Finish first in free practice, qualifying and the race at the same GP for a <strong>Perfect Win (+1)</strong>. We use the official session positions, not the starting grid or a shared fastest time. You don’t need the fastest race lap. Practice alone earns no points. The most you can score in one GP is 31.</p>
<h2 id="builders">Builder standings</h2>
<p>BoatLabs lists a track owner, so that’s who gets the credit here. Other builders may have helped. Finishes count every completed run, even if the same player finishes more than once.</p>
<p><strong>Total playtime</strong> adds up the hours everyone has spent on a builder’s tracks. <strong>Average per track</strong> divides that total by the number of tracks. You need at least three tracks for this ranking. <strong>Most played track</strong> uses just the builder’s busiest track. We rank builders before rounding the hours shown.</p>
<h2 id="coverage">Coverage and updates</h2>
<p>This update includes ${s.records} WRs and ${s.placements} top 20 results across ${s.tracksScanned} open tracks. The numbers come from the public <a href="${source}">BoatLabs track list</a> and each track’s leaderboard. Tracks without a time don’t count towards driver rankings. Playtime was last checked on ${b.fetchedAt.slice(0,10)}.</p>
<p>Every day we check for new tracks and changes in finish counts. If a counter is missing, or a name, time or verification changes without a new finish, we may miss it until the next full scan. That’s usually once a week. Last full scan: ${cache.lastFullScan?.slice(0,10)||"unknown"}.</p>
<p>We also check the <a href="https://api.boatlabs.net/v1/timingsystems/getEvents">GP event list</a> daily. We keep past results, so later corrections may not show up. We group drivers by UUID and match them to profiles as described above.</p>
<p>The date on a page tells you when we checked the data, not when someone set a record.</p></article>`
  });
  const urls=[];
  for(const [path,{html,index}] of pageList){
    assert.equal((html.match(/<h1\b/g)||[]).length,1,path);
    assert(html.includes('rel="canonical" href="'+origin+root+path+'"'));
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema.url,origin+root+path);
    assert.equal(schema.isPartOf.name,"BoatLabs Leaderboards");
    assert.equal(schema.isPartOf.url,origin+root);
    assert.equal(schema.isPartOf.image.url,origin+root+logoFile);
    assert(html.includes(brandImage)&&!html.includes(">BL<"),path);
    const head=html.split("</head>")[0];
    assert(head.includes('<link rel="icon" type="image/webp" sizes="192x192" href="'+origin+root+iconFile+'">'),path);
    assert(head.includes('<meta property="og:image" content="'+origin+root+logoFile+'">'),path);
    for(const [,href] of html.matchAll(/<a\b[^>]* href="([^"]+)"/g)){
      const u=new URL(href,schema.url);
      if(u.origin===origin) assert(u.pathname.startsWith(root)&&pageList.has(u.pathname.slice(root.length)),path+" -> "+href);
    }
    await mkdir("site/"+path,{recursive:true});
    await writeFile("site/"+path+"index.html",html);
    if(index) urls.push("<url><loc>"+schema.url+"</loc></url>");
  }
  await copyFile("scripts/stats.css","site/stats.css");
  for(const file of [iconFile,"boatlabs-favicon-gold-192.webp","boatlabs-favicon-192.webp","boatlabs-logo-512.webp"])await copyFile("scripts/brand/"+file,"site/"+file);
  await writeFile("site/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join("\n")+"</urlset>");
  await writeFile("site/.leaderboard-cache.json",JSON.stringify(cache));
  await writeFile("site/.nojekyll","");
  console.log(`${pageList.size} pages; ${urls.length} sitemap entries; ${people.length} players; ${directory.length} tracks.`);
}
