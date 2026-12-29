export const root = "/boatlabs-leaderboards/";
export const origin = "https://saintgeorgeee.github.io";
export const canonicalBase = "https://blstats.pages.dev/";
export const markFile="boatlabs-gold-transparent-192.webp";
export const iconFile="boatlabs-stats-icon-192.webp";
export const logoFile="boatlabs-stats-share-512.webp";
const home=origin+root;
export const brandImage=`<img class="brand-boat" src="${home+markFile}" width="38" height="38" alt="">`;
export const homeButton=`<a class="mark" href="${root}" aria-label="Home">${brandImage}</a>`;
const brand="BoatLabs Stats";
const website={"@type":"WebSite","@id":home+"#website",url:home,name:brand,inLanguage:"en",
  image:{"@type":"ImageObject",url:home+logoFile,width:512,height:512,caption:brand+" logo"}};
export const source = "https://boatlabs.net/tracks";
export const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export const link = (path,label) => `<a href="${root}${path}">${escape(label)}</a>`;
export function navigation(path=""){
  const sections=[["players/","Players"],["tracks/","Tracks"],["events/","Grand Prix"],["about/","Methodology"]];
  return `<nav class="archive" aria-label="Main">${sections.map(([key,label])=>
    `<a href="${root+key}"${path.startsWith(key)?' aria-current="'+(path===key?'page':'location')+'"':''}>${label}</a>`).join(" ")}</nav>`;
}
export const table = (labels,rows) => `<div class="scroll"><table><thead><tr>${labels.map(l=>`<th scope="col">${l}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

export function documentPage({path,title,description,at,html,body,heading,parent,entity,index=true,type="WebPage"}) {
  const url=origin+root+path;
  const isGP=path.startsWith("events/");
  const dataSource=isGP?"https://api.boatlabs.net/v1/timingsystems/getEvents":source;
  const name=path?title+" | "+brand:brand+" | "+title;
  const socialTitle=path?name:brand;
  const socialDescription=path?description:"Every leaderboard you'll ever need of BoatLabs and so much more | Unofficial, community tool";
  const crumbs=[["","BoatLabs"],...(parent?[parent]:[]),[path,heading||title]];
  const schema={"@context":"https://schema.org","@type":type,url,name,description,inLanguage:"en",dateModified:at,
    isBasedOn:dataSource,isPartOf:website,
    mainEntity:entity,
    breadcrumb:path?{"@type":"BreadcrumbList",itemListElement:crumbs.map(([p,n],i)=>({
      "@type":"ListItem",position:i+1,name:n,item:origin+root+p
    }))}:undefined};
  const verification=path?"":[["google-site-verification",process.env.SEARCH_CONSOLE_TOKEN],["msvalidate.01",process.env.BING_TOKEN]]
    .filter(([,token])=>token).map(([name,value])=>`<meta name="${name}" content="${escape(value)}">`).join("");
  const tags=`<title>${escape(name)}</title>
${verification}<link rel="canonical" href="${canonicalBase+path}">
<link rel="icon" type="image/webp" sizes="192x192" href="${home+iconFile}">
<meta name="application-name" content="${brand}">
<meta property="og:image" content="${home+logoFile}">
<meta property="og:image:type" content="image/webp">
<meta property="og:image:width" content="512"><meta property="og:image:height" content="512">
<meta property="og:image:alt" content="${brand} logo">
<meta name="twitter:card" content="summary"><meta name="twitter:image" content="${home+logoFile}">
<meta name="twitter:image:alt" content="${brand} logo">
<meta name="twitter:title" content="${escape(socialTitle)}"><meta name="twitter:description" content="${escape(socialDescription)}">
<meta name="description" content="${escape(description)}">
${index?"":'<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="BoatLabs Stats">
<meta property="og:title" content="${escape(socialTitle)}"><meta property="og:description" content="${escape(socialDescription)}"><meta property="og:url" content="${url}">
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,"\\u003c")}</script>
<style>.archive{display:flex;flex-wrap:wrap;justify-content:center;gap:21px;font-weight:700;font-size:14px;margin:14px 0}.archive a,.detail-title a{color:#253afa;text-decoration:none}a.row,a.mark{text-decoration:none}.row[hidden]{display:none!important}.mark{flex:none}.mark .brand-boat{display:block;width:100%;height:100%;object-fit:contain;float:none;margin:0;border-radius:0}</style>
<style>
body footer,body footer.foot{color:rgb(59 60 81 / 71%);font-size:12px;border-top-color:rgb(59 60 81 / 10%)}
body footer a,body footer.foot a{color:rgb(59 60 81 / 80%);text-decoration:underline;text-decoration-color:rgb(59 60 81 / 30%);text-underline-offset:3px}
body footer a:is(:hover,:focus-visible),body footer.foot a:is(:hover,:focus-visible){color:#253afa;text-decoration-color:currentColor}
</style>
<noscript><style>.tools,#detail{display:none!important}.layout{grid-template-columns:1fr!important;grid-template-rows:1fr!important}</style></noscript>`;
  const theme = `<link rel="stylesheet" href="${root}theme.css?v=4"><script defer src="${root}theme.js?v=3"></script>`;
  const themeBoot = `<script>(()=>{try{let p;try{p=localStorage.getItem("blstats-theme")}catch{}document.documentElement.dataset.theme=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch{document.documentElement.dataset.theme="light"}})()</script>`;
  const appearance = `<details class="theme-settings" hidden><summary aria-label="Appearance" title="Appearance"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="moon-icon" d="M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25Z"/><g class="sun-icon"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></g></svg></summary><div class="theme-options" role="group" aria-label="Color theme"><button type="button" data-theme-option="light" aria-pressed="true">Light</button><button type="button" data-theme-option="dark" aria-pressed="false">Dark</button><button type="button" data-theme-option="system" aria-pressed="false">Browser</button></div></details>`;
  const withAppearance = page => page.replace("<head>", "<head>"+themeBoot).replace(/(<footer[^>]*>)([\s\S]*?)(<\/footer>)/,(_,open,content,close)=>open+'<span class="footer-copy">'+content+'</span>'+appearance+close);

  if(html) return withAppearance(html.replace(/<title>.*?<\/title>|<meta name="description"[^>]*>/gi,"").replace("</head>",()=>tags+theme+"</head>"));
  return withAppearance(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${tags}<link rel="stylesheet" href="${root}stats.css?v=3">${theme}</head><body>
<header><div class="brand">${homeButton}${link("",brand)}</div>${navigation(path)}</header>
<main class="${type==="AboutPage"?"methods":type==="CollectionPage"?"directory":"detail"}">
${parent?`<nav class="crumb" aria-label="Breadcrumb">${link("","Home")} / ${link(...parent)}</nav>`:""}
<div class="page-title"><h1>${escape(heading||title)}</h1>
<p class="stamp">Updated <time datetime="${at}">${at.slice(0,16).replace("T"," ")} UTC</time></p></div>
${body}</main>
<footer>Unofficial community project · Source: <a href="${dataSource}">BoatLabs ${isGP?"events":"tracks"}</a> · ${link("about/","How rankings work")}</footer></body></html>`);
}
