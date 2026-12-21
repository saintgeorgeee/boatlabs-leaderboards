'use strict';
const $ = id => document.getElementById(id);
const home=$('home'), story=$('story'), slide=$('slide'), query=$('query'), matches=$('matches');
let data, names=[], results=[], selected=-1, player='', driver, page=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let elapsed=0, paused=reduced, last=0, raf;
const duration=[9600,10600,13600,10600,11600,11000,Infinity];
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
 document.body.dataset.page=page;
}
let effects=[];
function clearMotion(){
 for(const effect of effects)effect.cancel();
 effects=[];
}
// Measure the final layout first so the same heading travels into place.
// Twin: two lines of build-up, a single flash, then the pair slams in.
function epic(){
 const go=(sel,frames,delay,duration,fill='both',extra={})=>slide.querySelectorAll(sel).forEach((el,i)=>
  effects.push(el.animate(typeof frames==='function'?frames(i):frames,{duration,delay,fill,easing:'cubic-bezier(.2,.9,.2,1)',...extra})));
 const line=[{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none',offset:.2},{opacity:1,offset:.8},{opacity:0}];
 go('.build span:first-child',line,200,1700);
 go('.build span:last-child',line,1900,1700);
 go('.flood',[{transform:'translateY(100%)'},{transform:'none'}],3600,500);
 go('.skin',i=>[{opacity:0,transform:'translateX('+(i?70:-70)+'vw)'},{opacity:1,transform:'translateX('+(i?-12:12)+'px)',offset:.75},{opacity:1,transform:'none'}],3650,800);
 go('h1',[{opacity:0,transform:'translateY(-40px)'},{opacity:1,transform:'none'}],4300,600);
 go('h2',[{opacity:0,transform:'translateY(60px)'},{opacity:1,transform:'none'}],4900,600);
 go('p',[{opacity:0},{opacity:1}],6400,500);
}
function wipe(){
 if(reduced||page===5||page===6)return;
 $('wipe').querySelectorAll('i').forEach((el,i)=>effects.push(el.animate(
  [{transform:'translateY(0)'},{transform:'translateY(-102%)'}],
  {duration:520,delay:i*90,easing:'cubic-bezier(.7,0,.2,1)',fill:'backwards'})));
}
function reveal(){
 if(reduced||!slide.animate)return;
 if(slide.querySelector('.flood')){if(!paused)epic();return}
 wipe();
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
 const dy=innerHeight/2-rect.top-rect.height/2;
 const center='translateY('+dy+'px)';
 const hold=page===4||page===5?1250:1020;
 const duration=hold+840;
 const offset=hold/duration;
 effects.push(title.animate([
  {opacity:0,transform:'translateY('+(dy+40)+'px)',offset:0,easing:ease},
  {opacity:1,transform:center,offset:410/duration},
  {opacity:1,transform:center,offset,easing:'cubic-bezier(.76,0,.18,1)'},
  {opacity:1,transform:'none',offset:1}
 ],{duration}));
 const skins=slide.querySelectorAll('.skin');
 skins.forEach((skin,i)=>{
  const dx=skins.length===1?0:i===0?-26:26;
  enter(skin,hold+500+i*110,{opacity:0,transform:'translate('+dx+'px,24px) scale(.92)'},720);
 });
 const items=slide.querySelectorAll('h2,p,.grid span,.line,.hits>div');
 items.forEach((el,i)=>enter(el,hold+800+i*125+(el.classList.contains('late')?1875:0),
   {opacity:0,transform:'translateY(20px)'}));
}
const logo=new Image();
logo.src='../boatlabs-gold-transparent-192.webp';
// Poses are rendered here from the raw skin texture, so they don't depend on a pose service.
// Joint angles in radians: head, rightArm, leftArm, rightLeg, leftLeg as [x,y,z].
// yaw turns the player toward the other side of the screen, lean tips it forward.
const P={
 champion:{yaw:.35,head:[-.25,0,0],rightArm:[-.15,0,-2.85],leftArm:[0,0,.45],rightLeg:[0,0,-.14],leftLeg:[0,0,.14]},
 showoff:{yaw:.25,head:[0,0,.14],rightArm:[-.35,0,-1.25],leftArm:[-.35,0,1.25],rightLeg:[0,0,-.1],leftLeg:[0,0,.1]},
 sprint:{yaw:.95,lean:.25,head:[-.2,0,0],rightArm:[1.15,0,-.12],leftArm:[-1.45,0,.12],rightLeg:[-1,0,0],leftLeg:[.9,0,0]},
 highfive:{yaw:.5,head:[-.15,0,0],rightArm:[.25,0,-.2],leftArm:[-.35,0,2.35],rightLeg:[.2,0,0],leftLeg:[-.3,0,0]},
 faceoff:{yaw:1.05,lean:.12,head:[.05,0,0],rightArm:[-1.95,0,0],leftArm:[.6,0,.25],rightLeg:[.35,0,0],leftLeg:[-.35,0,0]},
 twin:{yaw:.4,head:[0,0,-.12],rightArm:[0,0,-.4],leftArm:[-2.6,0,.4],rightLeg:[0,0,-.14],leftLeg:[0,0,.14]},
 wave:{yaw:.35,head:[0,0,.16],rightArm:[0,0,-2.55],leftArm:[0,0,.15],leftLeg:[0,0,.08]},
 card:{yaw:.18,head:[-.15,0,0],rightArm:[0,0,-2.3],leftArm:[0,0,.45],rightLeg:[0,0,-.14],leftLeg:[0,0,.14]}
};
// Pose per slide: [you, the other driver].
const POSES=[['champion'],['showoff'],['sprint'],['highfive','highfive'],['faceoff','faceoff'],['twin','twin'],[]];
const textures=new Map();
function texture(name){
 if(!textures.has(name))textures.set(name,(async()=>{
  const id=encodeURIComponent(name);
  for(const url of ['https://mc-heads.net/skin/'+id,'https://minotar.net/skin/'+id]){
   const img=new Image();img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.src=url;
   try{
    await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(reject,6000))]);
    return img;
   }catch{}
  }
  return null;
 })());
 return textures.get(name);
}
let viewer;
function render(skin,side,pose){
 if(!viewer){
  viewer=new skinview3d.SkinViewer({canvas:document.createElement('canvas'),width:900,height:900,pixelRatio:1,preserveDrawingBuffer:true,renderPaused:true});
  viewer.fov=30;viewer.zoom=.65;
 }
 viewer.loadSkin(skin);
 const body=viewer.playerObject.skin,p=P[pose],card=side==='card',mirror=card||side==='left';
 // The player on the right of the screen gets the mirror image of the pose.
 const swap={rightArm:'leftArm',leftArm:'rightArm',rightLeg:'leftLeg',leftLeg:'rightLeg'};
 for(const part of ['head','body','rightArm','leftArm','rightLeg','leftLeg']){
  const [x,y,z]=p[(mirror&&swap[part])||part]||[0,0,0];
  body[part].rotation.set(x,mirror?-y:y,mirror?-z:z);
 }
 viewer.playerWrapper.rotation.set(p.lean||0,(mirror?-1:1)*p.yaw,0,'YXZ');
 viewer.render();
 const img=new Image();img.src=card?viewer.canvas.toDataURL():trim(viewer.canvas);
 return img.decode().then(()=>img);
}
// Cut the empty border so every pose fills its box.
function trim(source){
 const {width:w,height:h}=source,full=document.createElement('canvas');full.width=w;full.height=h;
 const c=full.getContext('2d',{willReadFrequently:true});c.drawImage(source,0,0);
 const px=c.getImageData(0,0,w,h).data;
 let l=w,r=0,t=h,b=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(px[(y*w+x)*4+3]>8){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 if(r<l)return full.toDataURL();
 const out=document.createElement('canvas');out.width=r-l+1;out.height=b-t+1;
 out.getContext('2d').drawImage(full,l,t,out.width,out.height,0,0,out.width,out.height);
 return out.toDataURL();
}
const models=new Map();
function model(name,side,pose){
 const key=name+':'+side+':'+pose;
 if(!models.has(key))models.set(key,texture(name).then(async skin=>{
  if(skin)try{return await render(skin,side,pose)}catch(e){console.warn('Pose render failed',e)}
  // Fallback: a plain standing render.
  const img=new Image();img.referrerPolicy='no-referrer';img.crossOrigin='anonymous';
  img.src='https://mc-heads.net/body/'+encodeURIComponent(name)+'/400/'+(side==='card'?'left':side);
  return img.decode().then(()=>img,()=>null);
 }));
 return models.get(key);
}
function warm(){
 const others=[null,null,null,driver.buddy,driver.love,driver.twin];
 POSES.slice(0,6).forEach(([mine,theirs],i)=>{
  model(player,'right',mine);
  if(others[i])model(others[i][0],'left',theirs);
 });
}
function placeSkins(){
 for(const box of slide.querySelectorAll('.skin')){
  const {name,side}=box.dataset;
  const show=img=>{
   img.alt=nick(name);img.draggable=false;box.replaceChildren(img);
  };
  const pose=POSES[page][side==='right'?0:1]||'default';
  model(name,side,pose).then(img=>{
   if(!box.isConnected)return;
   if(img)show(img.cloneNode());
   else{box.classList.add('missing');box.textContent=nick(name)}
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
  const [rival,first,total,second,third,crown]=love;
  const hit=(n,label)=>'<div><b>'+n+'</b><span>'+(n===1?'time ':'times ')+label+'</span></div>';
  const hits=second===undefined
   ?hit(first,'1 spot ahead of you')+hit(total-first,'2 or 3 spots ahead')
   :hit(first,'1 spot ahead')+hit(second,'2 spots ahead')+hit(third,'3 spots ahead');
  return title('Love or Hate?')+stage(rival,true)+name(rival)+'<div class="hits">'+hits+'</div>'
   +(crown?line('<strong>'+plural(crown,'time')+'</strong> they took P1 and left you P2.'):'')
   +(rival===buddy?.[0]?line('And yes, that’s your buddy.'):'');
 }
 case 5:{
  if(!twin)return title('One of a kind.')+stage()+line("Out of "+names.length+" drivers, you're the only one without a Twin.")+'<p class="late">Should you consider this an honour?</p>';
  const [other]=twin,isBuddy=other===buddy?.[0],isRival=other===love?.[0];
  const intro=isBuddy&&isRival?'Wait… them again?':isBuddy?'Your buddy is also your Twin.':isRival?'Your rival is your Twin.':'Your Twin';
  return '<div class="build" aria-hidden="true"><span>Out of '+names.length+' drivers…</span><span>one matches your vibes.</span></div><div class="flood"></div>'
   +title(intro)+stage(other)+name(other)+(isBuddy&&isRival?line('Your buddy. Your biggest headache. And somehow, your Twin.'):'');
 }
 case 6:return '<canvas id="recap" width="1080" height="1350" aria-label="Your Checkpoint results"></canvas><button id="save">Save recap ↓</button><small>Snapshot · '+esc(data.date)+'</small>';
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
  const night='#17103f';
  c.fillStyle=blue;c.fillRect(0,0,1080,1350);
  [[pink,330],[lime,240],['#ff674c',150]].forEach(([color,r])=>{
   c.fillStyle=color;c.beginPath();c.moveTo(1080,130);c.arc(1080,130,r,Math.PI/2,Math.PI);c.fill();
  });
  [night,lime,pink].forEach((color,i)=>{c.fillStyle=color;c.fillRect(0,650+i*34,150-i*40,34)});
  text('BL Leaderboards Checkpoint',56,88,40,paper,700,'left',850);
  text('2026',1024,88,48,night,190,'right',900);
  c.save();c.shadowColor='#0007';c.shadowBlur=34;c.shadowOffsetY=20;
  const hero=images[0];
  if(hero&&hero.width===hero.height)c.drawImage(hero,400,0,800,800);
  else art(hero,600,150,380,590);c.restore();
  text(nick(owner),56,250,82,paper,540,'left',900);
  text('#'+report.rank,48,520,250,lime,540,'left',900);
  text('Top '+percent+'% in Time Trial',58,600,40,paper,520,'left',750);
  c.fillStyle=paper;c.beginPath();c.roundRect(36,780,1008,534,44);c.fill();
  text('Your results',84,858,40,blue,420,'left',900);
  text('Your people',580,858,40,blue,420,'left',900);
  ['World records','Podiums','Top 10','Top 20'].forEach((label,i)=>{
   const y=955+i*100;
   text(report.results[i],220,y,76,ink,150,'right',900);
   text(label,244,y-8,32,ink,290,'left',650);
  });
  links.forEach(([key,value],i)=>{
   const y=945+i*128;
   art(images[i+1],570,y-50,76,108);
   text(key,668,y-6,28,blue,336,'left',650);
   text(value?nick(value):i===2?'One of a kind.':'—',668,y+40,42,ink,336,'left',850);
  });
 }
 draw([]);
 const ready=Promise.all([model(owner,'card','card'),...links.map(([,n])=>n?model(n,'left','wave'):null)]).then(draw);
 $('save').onclick=async()=>{
  await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,1300))]);
  if(!canvas.isConnected)return;
  const a=document.createElement('a');a.download='BL-Checkpoint-2026-'+owner+'.png';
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
