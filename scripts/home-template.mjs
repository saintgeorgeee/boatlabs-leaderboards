import { brandImage, navigation } from "./html.mjs";
import { builderPreviews } from "./builders.mjs";

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

export function previewRow(player, index, label, snapshotTimestamp) {
  const name = escapeHtml(player.name);
  return `<div class="preview-row"><span class="rank">${index + 1}</span><img src="https://minotar.net/helm/${encodeURIComponent(player.name)}/32?cache=${encodeURIComponent(snapshotTimestamp)}" onerror="this.onerror=null;this.src='https://mc-heads.net/avatar/${encodeURIComponent(player.name)}/32'" alt=""><span class="name">${name}</span><strong>${player.value} ${label}</strong></div>`;
}

export function renderHomePage(snapshot, builders, gp="") {
  const updated = new Date(snapshot.fetchedAt).toLocaleString("en-GB", { timeZone:"UTC", dateStyle: "medium", timeStyle: "short" });
  const wr = [...snapshot.winners.reduce((map, record) => {
    const player = map.get(record.player) || { name: record.player, value: 0, verified: 0 };
    player.value += 1;
    player.verified += Number(Boolean(record.verified));
    map.set(record.player, player);
    return map;
  }, new Map()).values()].sort((a, b) => b.value - a.value || b.verified - a.verified || a.name.localeCompare(b.name)).slice(0, 3);
  const performance = [...snapshot.performances.reduce((map, record) => {
    const player = map.get(record.player) || { name: record.player, value: 0, wins: 0 };
    player.value += record.points;
    player.wins += Number(record.position === 1);
    map.set(record.player, player);
    return map;
  }, new Map()).values()].sort((a, b) => b.value - a.value || b.wins - a.wins || a.name.localeCompare(b.name)).slice(0, 3);
  const cards = builderPreviews(builders);
  const card = (slug, title, rows) => `<a class="choice" href="./${slug}/"><h3>${title}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg></h3><div class="preview">${rows}</div></a>`;
  const podium = (players, unit) => players.map((player,i)=>previewRow(player,i,unit,snapshot.fetchedAt)).join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>BoatLabs Stats</title>
  <style>
    :root{color-scheme:light;--gold:#253afa;--line:#dfdfed;--muted:#59596b}
    *{box-sizing:border-box}
    body{margin:0;background:#fff9e9;color:#111325;font:14px/1.4 Inter,system-ui,sans-serif}
    .shell{width:min(1080px,94%);margin:auto;padding-bottom:24px}
    header,.brand,.section-head,h3{display:flex;align-items:center;justify-content:space-between;gap:10px}
    header{padding:18px 0;border-bottom:1px solid var(--line)}
    h1,h2,h3{margin:0}
    .brand{font-size:20px;letter-spacing:-.04em}
    .mark{width:38px;height:38px}
    .shell .archive{margin:0;gap:22px;font-size:13px;font-weight:600}
    a{text-decoration:none;color:inherit}
    .shell .archive a{color:#333348}
    .shell .archive a:hover,.choice:hover h3{color:var(--gold)}
    a:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
    .checkpoint-banner{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 18px;margin:20px 0 3px;padding:14px 18px;background:#253afa;color:#fff;border:1.7px solid #111325;border-radius:16px;box-shadow:0 3px #111325;transition:transform .16s,box-shadow .16s}
    .checkpoint-banner:hover{transform:translateY(-2px);box-shadow:0 5px #111325}
    .checkpoint-banner:active{transform:translateY(2px);box-shadow:0 1px #111325}
    .checkpoint-banner strong{font-size:clamp(22px,3vw,30px);letter-spacing:-.05em;line-height:1.1;font-weight:840;white-space:normal;color:#e5ff83}
    .checkpoint-banner span{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700}
    .checkpoint-banner svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2.4}
    @media(max-width:640px){.checkpoint-banner{margin-top:16px;padding:12px 14px;gap:6px 12px}.checkpoint-banner span{font-size:13px}}
    @media(prefers-reduced-motion:reduce){.checkpoint-banner{transition:none}.checkpoint-banner:hover,.checkpoint-banner:active{transform:none}}
    .section-head{margin:23px 0 9px}
    h2{color:var(--muted);font-size:12px;letter-spacing:.13em;text-transform:uppercase}
    .section-head a{color:var(--gold);font-size:13px;font-weight:600}
    .section-head a:hover{text-decoration:underline}
    .choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
    .builders{grid-template-columns:repeat(3,minmax(0,1fr))}
    .choice{padding:0 16px 6px;background:#ffffff;border:1px solid var(--line);border-radius:9px;transition:border-color .15s,background .15s}
    .choice:hover{border-color:#111325;background:#ffffff}
    h3{font-size:17px;letter-spacing:-.025em;padding:11px 0;border-bottom:1px solid var(--line)}
    h3 span{color:var(--gold);font-size:16px}
    .preview-row{display:grid;grid-template-columns:16px 25px minmax(0,1fr) auto;align-items:center;gap:9px;min-height:38px;font-size:13px}
    .preview-row+.preview-row{border-top:1px solid #ececf1}
    .rank{font-weight:750;color:var(--gold);text-align:center}
    .preview-row:nth-child(2) .rank{color:#696a78}
    .preview-row:nth-child(3) .rank{color:#696a78}
    .preview-row img{width:25px;height:25px;image-rendering:pixelated;background:#eeeff6;border-radius:4px}
    .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
    .name small{font-weight:400}
    strong{font-variant-numeric:tabular-nums;white-space:nowrap}
    footer{margin-top:20px;color:var(--muted);font-size:12px;text-align:right}
    @media(max-width:960px){.builders{grid-template-columns:1fr}}
    @media(max-width:740px){
      header{flex-direction:column;align-items:flex-start;padding:12px 0 0;gap:2px}
      .shell .archive{width:100%;justify-content:space-between;gap:4px}
      .archive a{padding:11px 0}
    }
    @media(max-width:640px){
      .shell{width:calc(100% - 28px)}
      .brand{font-size:18px}
      .mark{width:32px;height:32px}
      .choices{grid-template-columns:1fr;gap:9px}
      .section-head{margin:17px 0 7px;min-height:26px}
      .section-head a{padding:4px 0}
      .choice{padding:0 12px 4px}
      h3{font-size:16px;padding:8px 0}
      .preview-row{min-height:34px;gap:7px}
      footer{text-align:center}
    }
  </style>
</head>
<body class="home">
  <div class="shell">
    <header>
      <h1 class="brand"><span class="mark">${brandImage}</span><span>BoatLabs <em>Stats</em></span></h1>
      ${navigation()}
    </header>
    <a class="checkpoint-banner" href="./2026/"><strong>2026 IS HERE!</strong><span>Find your Checkpoint <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg></span></a>
    <main>
      <section>
        <div class="section-head"><h2>Time Trials</h2></div>
        <div class="choices">
          ${card("wr","World Records",podium(wr,"WR"))}
          ${card("tt","TT Points",podium(performance,"pts"))}
        </div>
      </section>
      ${gp ? `<section>
        <div class="section-head"><h2>Grand Prix</h2><a href="./events/">Race archive · ${gp.raceCount} races →</a></div>
        <div class="choices">
          ${card("events/wins","GP Wins",gp.wins)}
          ${card("events/points","GP Points",gp.points)}
        </div>
      </section>` : ""}
      ${cards.length ? `<section>
        <div class="section-head"><h2>Builders</h2><a href="./tracks-most-played/">All tracks by playtime →</a></div>
        <div class="choices builders">${cards.map(c=>card(c.slug,c.label,c.rows)).join("")}</div>
      </section>` : ""}
    </main>
    <footer>Driver snapshot · ${updated} UTC · ${snapshot.tracksScanned} tracks</footer>
  </div>
</body>
</html>`;
}
