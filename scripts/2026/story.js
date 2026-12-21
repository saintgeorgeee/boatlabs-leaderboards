'use strict';
const $ = id => document.getElementById(id);
const home=$('home'), story=$('story'), slide=$('slide'), query=$('query'), matches=$('matches');
let data, names=[], results=[], selected=-1, player='', driver, page=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let elapsed=0, paused=reduced, last=0, raf;
const duration=[9600,10600,13600,10600,11600,12600,Infinity];
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const nick = s => s.length>22 ? s.slice(0,8)+'…' : s;
const plural=(n,word)=>n+' '+word+(n===1?'':'s');

const paper='#fff9e9', ink='#111325', blue='#253afa', lime='#d3ff48', pink='#ff98c2';
const themes=[
 [paper,ink,blue], [blue,paper,lime], [lime,ink,blue],
 [ink,paper,pink], [pink,ink,ink], ['#ff674c',ink,ink],
 [blue,paper,lime], ['#e7e5ff',ink,blue]
];
function paint(){
 const [bg,fg,accent]=themes[page+1];
 const style=document.documentElement.style;
 style.setProperty('--bg',bg);
 style.setProperty('--fg',fg);
 style.setProperty('--light',accent);
}
let effects=[];
function clearMotion(){
 for(const effect of effects)effect.cancel();
 effects=[];
}
// Measure the final layout first so the same heading travels into place.
function reveal(){
 if(reduced||!slide.animate)return;
 const ease='cubic-bezier(.22,1,.36,1)';
 function enter(el,delay,from,duration=620){
  effects.push(el.animate([from,{opacity:1,transform:'none'}],
   {duration,delay,easing:ease,fill:'backwards'}));
 }
 const title=slide.querySelector('h1');
 if(!title){
  enter($('recap'),70,{opacity:0,transform:'translateY(25px) scale(.93)'},740);
  enter($('save'),380,{opacity:0,transform:'translateY(9px)'});
  enter(slide.querySelector('small'),460,{opacity:0});
  return;
 }
 if(paused)return;
 const rect=title.getBoundingClientRect();
 const scale=Math.min(3.55,(innerWidth*.89)/rect.width,(innerHeight*.42)/rect.height);
 const dy=innerHeight/2-rect.top-rect.height/2;
 const center='translateY('+dy+'px) scale('+scale+')';
 const hold=page===4||page===5?1250:1020;
 const duration=hold+840;
 const offset=hold/duration;
 effects.push(title.animate([
  {opacity:0,transform:'translateY('+(dy+18)+'px) scale('+scale*.94+')',offset:0,easing:ease},
  {opacity:1,transform:center,offset:410/duration},
  {opacity:1,transform:center,offset,easing:'cubic-bezier(.76,0,.18,1)'},
  {opacity:1,transform:'none',offset:1}
 ],{duration}));
 const skins=slide.querySelectorAll('.skin');
 skins.forEach((skin,i)=>{
  const dx=skins.length===1?0:i===0?-26:26;
  enter(skin,hold+500+i*110,{opacity:0,transform:'translate('+dx+'px,24px) scale(.92)'},720);
 });
 const items=slide.querySelectorAll('h2,p,.grid span,.line');
 items.forEach((el,i)=>enter(el,hold+800+i*125+(el.classList.contains('late')?1875:0),
   {opacity:0,transform:'translateY(20px)'}));
}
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
 cancelAnimationFrame(raf);clearMotion();hideList();query.blur();query.value='';$('status').textContent='';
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
 const title=s=>'<h1'+(s.length>17?' class="long"':'')+'>'+s+'</h1>';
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
  if(!love)return title('Love or Hate?')+stage()+line('Nobody in sight ahead of you.');
  const [rival,first,total]=love;
  return title('Love or Hate?')+stage(rival)+name(rival)+line((rival===buddy?.[0]?'Your buddy finished ':'They finished ')+(first?'one spot ahead of you on <strong>'+plural(first,'track'):'up to three spots ahead of you on <strong>'+plural(total,'track'))+'</strong>.');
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
 const links=[['Leaderboard buddy',buddy?.[0]],['Love or Hate?',love?.[0]],['Your Twin',twin?.[0]]];
 const text=(s,x,y,px,color=ink,width=940,align='left',weight=750)=>{
  c.save();
  c.fillStyle=color;c.textAlign=align;
  c.letterSpacing=(-px*.045)+'px';
  c.font=weight+' '+px+'px system-ui, sans-serif';
  const measured=c.measureText(s).width;
  if(measured>width){
   const fit=Math.max(29,Math.floor(px*width/measured));
   c.font=weight+' '+fit+'px system-ui, sans-serif';
   c.letterSpacing=(-fit*.045)+'px';
  }
  c.fillText(s,x,y,width);c.restore();
 };
 const art=(img,x,y,w,h)=>{
  if(!img?.naturalWidth)return;
  const z=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  const a=img.naturalWidth*z,b=img.naturalHeight*z;
  c.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);
 };
 function draw(images){
  c.fillStyle=paper;c.fillRect(0,0,1080,1350);
  if(logo.naturalWidth){
   const stamp=document.createElement('canvas');stamp.width=stamp.height=86;
   const sc=stamp.getContext('2d');sc.drawImage(logo,0,0,86,86);
   sc.globalCompositeOperation='source-in';sc.fillStyle=ink;sc.fillRect(0,0,86,86);
   c.drawImage(stamp,52,29);
  }
  text('BoatLabs Wrapped',149,88,43);
  text('2026',1015,88,48,blue,190,'right',900);
  // A single oversized portrait anchors the top half of the poster.
  c.fillStyle='#ff9dc9';c.beginPath();c.arc(837,354,182,0,2*Math.PI);c.fill();
  c.save();c.shadowColor='#25224835';c.shadowBlur=24;c.shadowOffsetY=16;
  art(images[0],666,115,342,455);c.restore();
  text(nick(owner),58,246,89,ink,577,'left',850);
  text('#'+report.rank,46,449,235,blue,585,'left',900);
  text('Time Trial   ·   Top '+percent+'%',65,526,46,ink,570,'left',680);
  c.fillStyle=ink;c.fillRect(64,600,952,3);
  ['World records','Podiums','Top 10','Top 20'].forEach((label,i)=>{
   const x=181+239*i;
   text(report.results[i],x,711,93,ink,221,'center',850);
   text(label,x,764,36,ink,225,'center',570);
  });
  c.fillStyle=blue;c.fillRect(0,818,1080,532);
  text('Most fought tracks',58,904,45,lime,490);
  text('Your people',589,904,45,lime,432);
  report.tracks.forEach(([track,pos,time],i)=>{
   const y=999+i*128;
   text(track,58,y,46,paper,470);
   text('P'+pos+'   ·   '+time,58,y+49,36,paper,470,'left',510);
  });
  links.forEach(([key,value],i)=>{
   const y=999+i*128;
   art(images[i+1],576,y-54,80,112);
   text(key,675,y-15,32,paper,360,'left',520);
   text(value?nick(value):i===2?'One of a kind.':'—',675,y+38,45,paper,354);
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
 cancelAnimationFrame(raf);clearMotion();page=i%7;elapsed=0;last=performance.now();
 window.scrollTo(0,0);
 slide.innerHTML=content(page);
 $('progress').innerHTML=duration.map((_,j)=>'<span><b style="transform:scaleX('+(j<page||page===6?1:j===page&&paused?.5:0)+')"></b></span>').join('');
 controls();paint();placeSkins();fit();reveal();
 if(page===6)summary();else if(!paused)raf=requestAnimationFrame(tick)
}
$('back').onclick=()=>show(page-1);
$('next').onclick=()=>show(page+1);
$('close').onclick=()=>{location.hash=''};
$('pause').onclick=()=>{
 paused=!paused;controls();
 for(const a of effects)if(a.playState!=="finished")paused?a.pause():a.play();
 last=performance.now();cancelAnimationFrame(raf);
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
window.onresize=()=>{fit()};
paint();

fetch('report.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(report=>{
 data=report;names=Object.keys(data.drivers);$('go').disabled=false;
 const typed=query.value;
 route();if(page<0&&typed){query.value=typed;suggest()}
}).catch(()=>{$('status').textContent='Couldn’t load the results. Please refresh.'});
