'use strict';
const $ = id => document.getElementById(id);
const home=$('home'), story=$('story'), slide=$('slide'), query=$('query'), matches=$('matches');
let data, names=[], results=[], selected=-1, player='', driver, page=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let elapsed=0, paused=reduced, last=0, raf;
const duration=[8500,9500,12500,9500,10500,11500,Infinity];
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const nick = s => s.length>22 ? s.slice(0,8)+'…' : s;
const plural=(n,word)=>n+' '+word+(n===1?'':'s');

const paper='#fff9e9', ink='#111325', blue='#253afa', lime='#d3ff48', pink='#ff98c2';
const themes=[
 [paper,ink,blue,lime], [blue,paper,lime,ink], [lime,ink,blue,paper],
 [ink,paper,pink,blue], [pink,ink,blue,lime], ['#ff623c',ink,paper,pink],
 [blue,paper,pink,lime], [paper,ink,blue,lime]
];
// Continuous banks of racing lines, with a chequered sector at each turn.
function paint(){
 const canvas=$('art'), w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2);
 canvas.width=w*dpr;canvas.height=h*dpr;
 const c=canvas.getContext('2d'), [bg,fg,accent,flash]=themes[page+1];
 document.documentElement.style.setProperty('--bg',bg);document.documentElement.style.setProperty('--fg',fg);
 c.scale(dpr,dpr);
 const mobile=w<780, landing=page<0;
 document.documentElement.style.setProperty('--light',[blue,lime,blue,pink,ink,ink,lime,blue][page+1]);
 const size=Math.min(w,h*1.35);
 for(let side=0;side<2;side++){
  c.save();
  if(side){c.translate(w,h);c.rotate(Math.PI)}
  if(page>=0 && page%2===0){c.translate(w,0);c.scale(-1,1)}
  const depth=landing ? (mobile ? .29 : .34) : .24;
  const a=landing ? 0 : -.04;
  const path=new Path2D();
  path.moveTo(-w*.26,h*(depth+.06+a));
  path.bezierCurveTo(.12*w,h*(depth+.22+a),w*.15,h*(depth-.09+a),w*.31,h*(depth-.15+a));
  path.bezierCurveTo(w*.49,h*(depth-.24+a),w*.69,h*(depth+.06+a),w*.86,h*(-.18+a));
  const unit=Math.min(size*.032,h*.026)*(landing?1:mobile?.52:.7);
  const stripe=(n,col,dash=[],off=0)=>{
    c.strokeStyle=col;c.lineWidth=n*unit;c.setLineDash(dash);c.lineDashOffset=off;c.stroke(path)
  };
  const main=side?flash:accent;
  stripe(11,main);stripe(10.3,bg);stripe(9.6,main);stripe(8.9,bg);stripe(8.2,main);
  stripe(6.6,bg);stripe(6,main);stripe(3.2,bg);stripe(2.6,main);
  stripe(1.95,side?accent:fg,[unit,unit]);stripe(.67,main);stripe(.65,side?accent:fg,[unit,unit],unit);
  c.restore();
 }
 if(!landing){
   // Fade the curves before the text column. Keep the centre clear on phones.
   const clear=Math.min(335,w*.43);
   const edge=Math.max(.02,.5-clear/w);
   const mask=c.createLinearGradient(0,0,w,0);
   for(const [x,opacity] of [[0,1],[edge*.40,.95],[edge,0],[1-edge,0],[1-edge*.40,.95],[1,1]]){
    mask.addColorStop(x,'rgba(0,0,0,'+opacity+')');
   }
   c.globalCompositeOperation='destination-in';
   c.fillStyle=mask;c.fillRect(0,0,w,h);
 }
}
const white=paper,muted='#e0e5ff';
const logo=new Image();
logo.src='../boatlabs-gold-transparent-192.webp';
function urls(name,side){
 const id=encodeURIComponent(name);
 return ['https://mc-heads.net/body/'+id+'/400/'+side,
         'https://minotar.net/armor/body/'+id+'/256.png'];
}
const models=new Map();
function model(name,side){
 const key=name+':'+side;
 if(!models.has(key))models.set(key,(async()=>{
  for(const url of urls(name,side)){
   const img=new Image();
   img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
   img.src=url;
   try{
    await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(reject,4500))]);
    if(img.naturalHeight>0)return img;
   }catch{}
  }
  return null;
 })());
 return models.get(key);
}
function warm(){
 model(player,'right');
 for(const item of [driver.buddy,driver.love,driver.twin])if(item)model(item[0],'left');
}
function placeSkins(){
 for(const box of slide.querySelectorAll('.skin')){
  const {name,side}=box.dataset;
  const show=img=>{
   img.alt=nick(name);img.draggable=false;box.replaceChildren(img);
  };
  model(name,side).then(img=>{
   if(!box.isConnected)return;
   if(img){show(img.cloneNode());return}
   // Some hosts allow embedding but not canvas export.
   const plain=new Image();plain.referrerPolicy='no-referrer';
   plain.onload=()=>show(plain);
   plain.onerror=()=>{box.classList.add('missing');box.textContent=nick(name)};
   plain.src=urls(name,side)[0]
  });
 }
}
function hideList(){
 matches.hidden=true;query.setAttribute('aria-expanded','false');
 query.removeAttribute('aria-activedescendant');selected=-1;results=[];
}
function suggest(){
 hideList();$('status').textContent='';
 const q=query.value.trim().toLowerCase();
 if(!q||!data)return;
 results=names.filter(n=>n.toLowerCase().includes(q)).sort((a,b)=>a.toLowerCase().indexOf(q)-b.toLowerCase().indexOf(q)||a.length-b.length).slice(0,5);
 if(!results.length){$('status').textContent='No match. You need a Top 20 on at least 5 tracks.';return}
 matches.replaceChildren(...results.map((name,i)=>{
  const el=document.createElement('div');el.id='name'+i;el.role='option';el.textContent=name;
  el.onmousedown=e=>e.preventDefault();el.onclick=()=>openPlayer(name);return el
 }));
 matches.hidden=false;query.setAttribute('aria-expanded','true');
}
query.oninput=suggest;query.onfocus=suggest;
document.addEventListener('pointerdown',e=>{if(!$('search').contains(e.target))hideList()});
query.onkeydown=e=>{
 if(e.key==='Escape'){hideList();return}
 if(!['ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();if(!results.length)suggest();if(!results.length)return;
 selected=(selected+(e.key==='ArrowDown'?1:selected===-1?0:-1)+results.length)%results.length;
 [...matches.children].forEach((el,i)=>el.setAttribute('aria-selected',i===selected));
 query.setAttribute('aria-activedescendant','name'+selected);matches.children[selected].scrollIntoView({block:'nearest'});
};
$('search').onsubmit=e=>{
 e.preventDefault();if(!data)return;
 const q=query.value.trim().toLowerCase();if(!q){query.focus();return}
 const match=results[selected]||names.find(n=>n.toLowerCase()===q);
 if(match)openPlayer(match);else{suggest();if(results.length===1)openPlayer(results[0])}
};
function openPlayer(name){
 location.hash=encodeURIComponent(name);
}
function route(){
 if(!data)return;
 let name;try{name=decodeURIComponent(location.hash.slice(1))}catch{name=''}
 player=names.find(n=>n.toLowerCase()===name.toLowerCase());
 home.hidden=!!player;story.hidden=!player;
 cancelAnimationFrame(raf);hideList();query.blur();query.value='';$('status').textContent='';
 if(!player){page=-1;paint();if(name)$('status').textContent='Player unavailable. Try another name.';return}
 driver=data.drivers[player];warm();paused=reduced;
 $('who').textContent=nick(player);
 show(0);
}
function topPercent(){return Math.ceil(driver.rank/data.total*1000)/10}
function fit(){
 const t=slide.querySelector('h2:not(.big)');
 if(!t)return;
 t.style.fontSize='';t.style.whiteSpace='nowrap';
 const px=parseFloat(getComputedStyle(t).fontSize);
 t.style.fontSize=Math.min(px,px*(slide.clientWidth-10)/Math.max(t.scrollWidth,t.clientWidth))+'px';
}
function content(i){
 const {rank,results,tracks,buddy,love,twin}=driver;
 const person=s=>esc(nick(s));
 const title=s=>'<h1>'+s+'</h1>';
 const name=s=>'<h2>'+person(s)+'</h2>';
 const line=s=>'<p>'+s+'</p>';
 const skin=(s,side)=>'<div class="skin" data-name="'+esc(s)+'" data-side="'+side+'"></div>';
 const stage=(other,compact=false)=>'<div class="stage'+(compact?' compact':'')+'">'+skin(player,'right')+(other?skin(other,'left'):'')+'</div>';
 switch(i){
 case 0:return title('Your TT standing')+stage()+'<h2 class="big">#'+rank+'</h2>'+line('That puts you in the <strong>top '+topPercent()+'%</strong> of '+data.total+' drivers.');
 case 1:return title('Your results')+stage(null,true)+'<div class="grid">'+['World record','Podium','Top 10','Top 20'].map((v,j)=>'<span><b>'+results[j]+'</b>'+v+(results[j]===1?'':'s')+'</span>').join('')+'</div>';
 case 2:return title('Your most fought tracks')+stage(null,true)+'<div class="rows">'+tracks.map(([track,pos,time])=>'<div class="line"><b>'+esc(track)+'</b><span><strong>P'+pos+'</strong> &nbsp; '+esc(time)+'</span></div>').join('')+'</div>';
 case 3:return title('Your leaderboard buddy')+(buddy?stage(buddy[0])+name(buddy[0])+line('You both made the Top 20 on <strong>'+plural(buddy[1],'track')+'</strong>.'):stage()+line('You had the track to yourself.'));
 case 4:{
  if(!love)return title('Love or hate?')+stage()+line('Nobody in sight ahead of you.');
  const [rival,first,total]=love;
  return title('Love or hate?')+stage(rival)+name(rival)+line((rival===buddy?.[0]?'Your buddy finished ':'They finished ')+(first?'one spot ahead of you on <strong>'+plural(first,'track'):'up to three spots ahead of you on <strong>'+plural(total,'track'))+'</strong>.');
 }
 case 5:{
  if(!twin)return title('One of a kind.')+stage()+line("Out of "+names.length+" drivers, you're the only one without a Twin.")+'<p class="late">Should you consider this an honour?</p>';
  const [other,score]=twin,isBuddy=other===buddy?.[0],isRival=other===love?.[0];
  const intro=isBuddy&&isRival?'Wait… them again?':isBuddy?'Your buddy is also your Twin.':isRival?'Your rival is your Twin.':'Your Twin';
  return title(intro)+stage(other)+name(other)+line((isBuddy&&isRival?'Your buddy. Your biggest headache. And somehow, your Twin. ':'')+'<strong>'+score.toFixed(2)+'%</strong> match');
 }
 case 6:return '<canvas id="recap" width="1080" height="1350" aria-label="Your BoatLabs results"></canvas><button id="save">Save recap ↓</button><small>Snapshot · '+esc(data.date)+'</small>';
 }
}
function summary(){
 const canvas=$('recap'),c=canvas.getContext('2d'),owner=player,report=driver;
 const percent=topPercent();
 const {buddy,love,twin}=report;
 const links=[['Leaderboard buddy',buddy?.[0]],['Love or hate?',love?.[0]],['Your Twin',twin?.[0]]];
 const text=(s,x,y,px,color=white,width=945,align='left')=>{
  c.fillStyle=color;c.font='bold '+px+'px system-ui, sans-serif';c.textAlign=align;c.fillText(s,x,y,width);
 };
 const art=(img,x,y,w,h)=>{
  if(!img?.naturalWidth)return;
  const z=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  const a=img.naturalWidth*z,b=img.naturalHeight*z;
  c.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);
 };
 function draw(images){
  c.fillStyle=blue;c.fillRect(0,0,1080,1350);
  for(let i=0;i<36;i++){
   c.fillStyle=i%2?lime:ink;c.fillRect(i*30,0,30,18);
   c.fillStyle=i%2?ink:lime;c.fillRect(i*30,18,30,18);
  }
  c.save();
  c.beginPath();c.rect(52,54,82,82);c.clip();c.clearRect(52,54,82,82);
  art(logo,52,54,82,82);
  c.globalCompositeOperation='source-in';c.fillStyle=paper;c.fillRect(52,54,82,82);
  c.globalCompositeOperation='destination-over';c.fillStyle=blue;c.fillRect(52,54,82,82);c.restore();
  text('BoatLabs Wrapped',149,111,44);text('2026',1015,111,44,lime,160,'right');
  art(images[0],714,136,285,388);
  text(nick(owner),62,258,76,white,627);
  text('#'+report.rank,58,414,142,lime,615);
  text('Time Trial   ·   Top '+percent+'%',65,486,38,muted,610);
  for(const y of [564,789,995]){c.fillStyle='#ffffff6b';c.fillRect(65,y,950,2)}
  ['WRs','Podiums','Top 10','Top 20'].forEach((label,i)=>{
   text(report.results[i],65+245*i,676,82,i===0?lime:white);text(label,65+245*i,737,34,muted)
  });
  text('Most fought tracks',65,863,34,muted);
  text(report.tracks.map(t=>t[0]).join('   /   '),65,939,47);
  links.forEach(([key,value],i)=>{
   const x=213+327*i;
   art(images[i+1],x-76,1020,152,180);
   text(key,x,1250,28,muted,304,'center');
   text(value?nick(value):i===2?'One of a kind.':'—',x,1304,37,i===2?lime:white,301,'center');
  });
 }
 draw([]);
 const ready=Promise.all([model(owner,'right'),...links.map(([,n])=>n?model(n,'left'):null)]).then(draw);
 $('save').onclick=async()=>{
  await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,1300))]);
  if(!canvas.isConnected)return;
  const a=document.createElement('a');a.download='BoatLabs-2026-'+owner+'.png';
  a.href=canvas.toDataURL();a.click()
 }
}
function controls(){
 $('pause').hidden=page===6;
 $('pause').textContent=paused?'▶':'Ⅱ';
 $('pause').setAttribute('aria-label',paused?'Play':'Pause');
 $('next').textContent=page===6?'↻':'→';
 $('next').setAttribute('aria-label',page===6?'Replay':'Next');
}
function tick(now){
 if(!paused&&!document.hidden)elapsed+=Math.min(100,now-last);
 last=now;
 if(elapsed>=duration[page]){show(page+1);return}
 $('progress').children[page].firstChild.style.transform='scaleX('+Math.max(.025,elapsed/duration[page])+')';
 if(!paused)raf=requestAnimationFrame(tick);
}
function show(i){
 if(i<0){location.hash='';return}
 cancelAnimationFrame(raf);page=i%7;elapsed=0;last=performance.now();
 window.scrollTo(0,0);
 slide.innerHTML=content(page);
 $('progress').innerHTML=duration.map((_,j)=>'<span><b style="transform:scaleX('+(j<page||page===6?1:j===page&&paused?.5:0)+')"></b></span>').join('');
 controls();paint();placeSkins();fit();
 if(page===6)summary();else if(!paused)raf=requestAnimationFrame(tick)
}
$('back').onclick=()=>show(page-1);
$('next').onclick=()=>show(page+1);
$('close').onclick=()=>{location.hash=''};
$('pause').onclick=()=>{
 paused=!paused;controls();last=performance.now();cancelAnimationFrame(raf);
 if(!paused)raf=requestAnimationFrame(tick)
};
document.addEventListener('keydown',e=>{
 if(page<0)return;
 if(e.key==='Escape')$('close').click();
 if(e.key==='ArrowRight')$('next').click();
 if(e.key==='ArrowLeft')$('back').click();
 if(e.code==='Space'&&page<6&&e.target.tagName!=='BUTTON'){e.preventDefault();$('pause').click()}
});
let start;
story.onpointerdown=e=>{start=e.target.closest('button')?null:[e.clientX,e.clientY]};
story.onpointerup=e=>{
 if(!start||e.target.closest('button'))return;
 const [x,y]=start;start=null;
 if(Math.abs(y-e.clientY)>45)return;
 if(Math.abs(x-e.clientX)>45)show(page+(x>e.clientX?1:-1));
 else if(page<6)show(page+(x<innerWidth*.33?-1:1))
};
story.onpointercancel=()=>{start=null};
window.onhashchange=route;
window.onresize=()=>{paint();fit()};
paint();

fetch('report.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(report=>{
 data=report;names=Object.keys(data.drivers);$('go').disabled=false;
 const typed=query.value;
 route();if(page<0&&typed){query.value=typed;suggest()}
}).catch(()=>{$('status').textContent='Couldn’t load the results. Please refresh.'});
