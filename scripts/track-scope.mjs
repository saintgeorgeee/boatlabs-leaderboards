// Only the primary server contributes to public track statistics.
export function splitCatalog(catalog, previous={}) {
  const rows=Array.isArray(catalog)?catalog:catalog?.tracks;
  if(!Array.isArray(rows)) throw Error("Missing track catalog");
  const open=rows.filter(t=>t?.command_name && t.open!==false);
  if(open.some(t=>!t.server)) throw Error("Missing server field in track catalog");
  const tracks=open.filter(t=>t.server==="master");
  if(!tracks.length) throw Error("No master tracks; keeping prior snapshot");
  const ids=new Set(previous.excludedIds);
  const names=new Set(previous.excludedCommands);
  for(const t of open){
    if(t.server==="master") continue;
    if(t.id!=null) ids.add(String(t.id));
    names.add(t.command_name.toLowerCase());
  }
  for(const t of tracks){
    if(t.id!=null) ids.delete(String(t.id));
    names.delete(t.command_name.toLowerCase());
  }
  console.log("Track scope: "+tracks.length+" master; excluded "+(open.length-tracks.length)+" other tracks");
  return {tracks,scope:{server:"master",excludedIds:[...ids],excludedCommands:[...names]}};
}

export function scopeCache(cache,{tracks,scope}){
  const allowed=new Map(tracks.map(t=>[t.command_name,t.id]));
  const keep=r=>allowed.has(r.commandName) && (r.trackId==null || allowed.get(r.commandName)==null ||
    String(r.trackId)===String(allowed.get(r.commandName)) || r.trackId===r.commandName);
  const s=cache.snapshot, b=cache.builders;
  s.winners=s.winners.filter(keep);
  s.performances=s.performances.filter(keep);
  s.records=s.winners.length;
  s.placements=s.performances.length;
  cache.trackFinishes=Object.fromEntries(Object.entries(cache.trackFinishes).filter(([k])=>allowed.has(k)));
  s.tracksScanned=Object.keys(cache.trackFinishes).length;
  for(const key of ["tracks","unmeasured"]) b[key]=(b[key]||[]).filter(t=>allowed.has(t.command));
  if(!s.records||!b.tracks.length) throw Error("Empty master snapshot");
  cache.trackScope=scope;
}

export function excludedRace(scope){
  const ids=new Set(scope?.excludedIds),names=new Set(scope?.excludedCommands);
  return race=>ids.has(String(race.trackId)) || names.has(race.track?.toLowerCase());
}
