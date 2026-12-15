import {restoreGP} from "./gp-fetch.mjs";
import {splitCatalog,scopeCache} from "./track-scope.mjs";
import { readFile } from "node:fs/promises";
import { collectBuilders } from "./builders.mjs";
import { publish } from "./publish.mjs";
import { PERFORMANCE_POINTS } from "./performance-weighting.mjs";

const cache = JSON.parse(await readFile(".leaderboard-cache.json","utf8"));
const { snapshot } = cache;
for (const row of snapshot.performances) row.points = row.basePoints = PERFORMANCE_POINTS[row.position-1];
if (cache.trackScope?.server!=="master" || process.env.REFRESH_BUILDERS === "1") {
  const response = await fetch("https://api.boatlabs.net/v1/timingsystems/getTracks", {signal:AbortSignal.timeout(20_000)});
  if (!response.ok) throw new Error("BoatLabs track catalog: HTTP "+response.status);
  const selection=splitCatalog(await response.json(),cache.trackScope);
  if(process.env.REFRESH_BUILDERS==="1") cache.builders=await collectBuilders(selection.tracks,cache.builders);
  scopeCache(cache,selection);
} else if (process.env.REFRESH_BUILDER_NAMES === "1") {
  if (!cache.builders?.tracks?.length) {
    console.log("No cached builder catalog yet; waiting for the daily scan.");
    process.exit(0);
  }
  const {tracks,fetchedAt} = cache.builders;
  const catalog = [...tracks,...(cache.builders.unmeasured||[])].map(t=>({command_name:t.command,display_name:t.track,owner:t.owner,total_time_spent:t.ms,difficulty:t.difficulty}));
  const next = await collectBuilders(catalog, cache.builders, fetch, Date.now(), {missingOnly:true});
  if (JSON.stringify(next.profiles) === JSON.stringify(cache.builders.profiles) &&
      next.lookupAfter === (cache.builders.lookupAfter ?? 0)) {
    console.log("No eligible missing builder names; keeping current deployment.");
    process.exit(0);
  }
  cache.builders = {...next,fetchedAt};
}

await restoreGP(cache,false);
await publish(cache);
console.log(`Rebuilt ${snapshot.records} WRs and ${snapshot.placements} placements from cache; no driver leaderboard requests made.`);
