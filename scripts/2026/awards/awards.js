'use strict';
const $=id=>document.getElementById(id);
const slide=$('slide');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nick=s=>s.length>22?s.slice(0,8)+'…':s;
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
const textures=new Map();
function texture(name){
 if(!textures.has(name))textures.set(name,(async()=>{
  const id=encodeURIComponent(name);
  for(const url of ['https://minotar.net/skin/'+id,'https://mc-heads.net/skin/'+id]){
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
  img.src='https://minotar.net/armor/body/'+encodeURIComponent(name)+'/400.png';
  return img.decode().then(()=>img,()=>null);
 }));
 return models.get(key);
}

const paper='#fff9e9',ink='#111325',blue='#253afa',lime='#d3ff48',pink='#ff98c2',orange='#ff674c';
const palette={paper:[paper,ink,blue],blue:[blue,paper,lime],lime:[lime,ink,blue],dark:[ink,paper,pink],pink:[pink,ink,ink],orange:[orange,ink,ink],gold:['#ffe04c',ink,ink]};
const heading=label=>'<div class="award-head"><h1>'+esc(label).replace(/\bONLY\b/,'<strong class="only">ONLY</strong>')+'</h1></div>';
const skin=(n,side='right',pose='wave')=>'<div class="skin" data-name="'+esc(n)+'" data-side="'+side+'" data-pose="'+pose+'" aria-hidden="true"></div>';
const person=(n,side,pose,extra='')=>'<div class="person '+extra+'">'+skin(n,side,pose)+'<b class="person-name">'+esc(nick(n))+'</b></div>';
const mutual=(d,k)=>Object.entries(d).filter(([a,v])=>v[k]&&a<v[k][0]&&d[v[k][0]]?.[k]?.[0]===a).map(([a,v])=>({a,b:v[k][0],score:v[k][1]}));
function occurrences(d,k){
 const counts=new Map();
 for(const v of Object.values(d)){const n=v[k]?.[0];if(n)counts.set(n,(counts.get(n)||0)+1)}
 return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
const ranked=list=>list.filter((x,i)=>i<3||x[1]===list[2]?.[1]);
function makeSlides(report){
 const d=report.drivers;
 const buddies=mutual(d,'buddy').sort((a,b)=>b.score-a.score).slice(0,4);
 const rival=mutual(d,'love')[0];
 const popular=ranked(occurrences(d,'buddy')),rivals=ranked(occurrences(d,'love'));
 const circle=['BoltDaCatgirl','_Hutspot','Lapis_Lettuce'];
 const [a,b,c]=circle;
 const circleValid=d[a]?.buddy?.[0]===b&&d[b]?.buddy?.[0]===a&&d[b]?.love?.[0]===c&&d[c]?.buddy?.[0]===b&&d[c]?.twin?.[0]===a&&d[a]?.twin?.[0]===c&&d[c]?.love?.[0]===a;
 const categoryPeople=[new Set(buddies.flatMap(x=>[x.a,x.b])),new Set(rival?[rival.a,rival.b]:[]),new Set(popular.map(x=>x[0])),new Set(rivals.map(x=>x[0])),new Set(circleValid?circle:[])];
 const scores=Object.keys(d).map(n=>[n,categoryPeople.filter(s=>s.has(n)).length]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const [mvp]=scores[0];
 const slides=[];
 const add=(theme,ms,kind,html,opening='')=>slides.push({theme,ms,kind,html,opening});
 add('blue',3000,'intro','<div class="intro"><h1><button id="start" aria-label="Start awards">&apos;26 Awards</button></h1></div>');
 add('paper',9800,'buddies',heading('Most shared Top 20s between mutual Buddies')+'<div class="buddy-list">'+buddies.slice().reverse().map((x,i)=>{
  const rank=buddies.length-i;
  return '<div class="buddy-row'+(rank===1?' first':'')+'"><span class="buddy-rank">'+rank+'</span><div class="buddy-skins">'+skin(x.a,'right','highfive')+skin(x.b,'left','highfive')+'</div><div class="buddy-names"><b>'+esc(nick(x.a))+'</b><b>'+esc(nick(x.b))+'</b></div><strong class="buddy-count">'+x.score+'</strong></div>';
 }).join('')+'</div>');
 if(rival){
  const x=d[rival.a].love,y=d[rival.b].love;
  add('orange',9500,'mutual',heading('The ONLY mutual Love or Hate')+'<div class="mutual-pair"><div class="rival">'+person(rival.a,'right','faceoff')+'<span class="ahead-count">'+y[2]+'× ahead</span></div><div class="rival">'+person(rival.b,'left','faceoff')+'<span class="ahead-count">'+x[2]+'× ahead</span></div></div><div class="final-beat"><div class="result"><strong class="hero-number">'+(x[2]+y[2])+'</strong><p class="descriptor">Times 1–3 places apart</p></div><blockquote class="quote"><span>"They say it&#39;s hate,</span> <b>no. It&#39;s love"</b></blockquote></div>');
 }
 function rankings(list,theme,label){
  const top=list[0];
  const order=[...list.slice(1).reverse(),top];
  add(theme,8400,'ranking',heading(label)+'<div class="ranking">'+order.map(([n,count],i)=>{
   const rank=1+list.filter(x=>x[1]>count).length;
   return '<div class="rank-player'+(rank===1?' winner':'')+'" data-rank="'+rank+'">'+skin(n,rank===1?'right':i===0?'left':'right',rank===1?'showoff':'wave')+'<b class="rank-number">'+count+'</b><span class="rank-name">'+esc(nick(n))+'</span></div>';
  }).join('')+'</div>');
 }
 rankings(popular,'pink','Most Leaderboard Buddy appearances');
 rankings(rivals,'lime','Most Love or Hate appearances');
 if(circleValid){
  add('dark',21200,'circle',heading('It’s Complicated')+'<p class="relation-copy" id="relationCopy" aria-live="polite"></p><div class="circle-stage">'+circle.map(n=>'<div class="circle-player" data-player="'+esc(n)+'">'+skin(n,'right','twin')+'<b>'+esc(nick(n))+'</b></div>').join('')+'</div>');
 }
 const feature=(theme,kind,title,opening,n,pose)=>add(theme,7200,kind,heading(title)+'<div class="mvp-art">'+skin(n,'right',pose)+'</div><div class="mvp-name">'+esc(nick(n))+'</div>',opening);
 feature('gold','mvp','Checkpoint MVP','',mvp,'champion');
 feature('pink','mention','Always there, as a true teddy <3','Honourable Mention','Teddyishappyl','showoff');
 const ttWinner=Object.keys(d).sort((a,b)=>d[a].rank-d[b].rank)[0];
 feature('lime','mention','#1 in Time Trial','Honourable Mention 2',ttWinner,'champion');
 add('blue',Infinity,'outro','<div class="intro">'+heading('Thank you.')+'<button id="restart" class="cta">Replay</button><a class="checkpoint-link" href="../">Your Checkpoint</a></div>');
 return slides;
}

const circleBeats=[
 {at:0,people:['BoltDaCatgirl','_Hutspot'],copy:'BoltDaCatgirl and _Hutspot are mutual Buddies.'},
 {at:7000,people:['_Hutspot','Lapis_Lettuce'],copy:'Lapis_Lettuce is _Hutspot’s Love or Hate.'},
 {at:10100,people:['Lapis_Lettuce','_Hutspot'],copy:'_Hutspot is Lapis_Lettuce’s Buddy.'},
 {at:13200,people:['Lapis_Lettuce','BoltDaCatgirl'],copy:'Lapis_Lettuce and BoltDaCatgirl are Twins.'},
 {at:16300,people:['Lapis_Lettuce','BoltDaCatgirl'],copy:'BoltDaCatgirl is also Lapis_Lettuce’s Love or Hate.'},
 {at:19400,people:['_Hutspot','BoltDaCatgirl','Lapis_Lettuce'],copy:''}
];
let pages=[],index=0,paused=false,elapsed=0,last=0,raf=0,effects=[],circleBeat=-1;
function play(el,frames,options){
 if(!el||reduced||!el.animate)return;
 const anim=el.animate(frames,options);effects.push(anim);
 if(paused)anim.pause();
 return anim;
}
function renderSkins(){
 for(const box of slide.querySelectorAll('.skin')){
  const {name,side,pose}=box.dataset;
  model(name,side,pose).then(img=>{
   if(!box.isConnected)return;
   if(img){const copy=img.cloneNode();copy.alt='';copy.draggable=false;box.replaceChildren(copy)}
   else{box.classList.add('missing')}
  }).catch(()=>{if(box.isConnected)box.classList.add('missing')});
 }
}
function setCircleBeat(i,animate=true){
 if(i===circleBeat)return;
 circleBeat=i;
 const beat=circleBeats[i],nodes=slide.querySelectorAll('.circle-player');
 const stage=slide.querySelector('.circle-stage');
 if(!stage)return;
 const all=beat.people.length===3;
 stage.classList.toggle('all-three',all);
 nodes.forEach((node,j)=>{
  // Keep the third driver in the composition while the featured pair trades places.
  const current=getComputedStyle(node),before={left:current.left,top:current.top,opacity:current.opacity,transform:current.transform};
  node.getAnimations().forEach(x=>x.cancel());
  effects=effects.filter(a=>a.playState!=='idle');
  const slot=beat.people.indexOf(node.dataset.player);
  // Fixed horizontal lanes keep every name and skin visible, even during transitions.
  const x=[16.5,50,83.5][j];
  const y=all?53:slot<0?60:44;
  const scale=slot<0?.76:all?.90:1;
  const target={left:x+'%',top:y+'%',opacity:slot<0?'.76':'1',transform:'translate(-50%,-50%) scale('+scale+') rotate(0deg)'};
  Object.assign(node.style,target);
  node.style.zIndex=slot<0?'0':'1';
  if(animate&&i>0&&!paused){
   play(node,[before,{...target,transform:target.transform.replace('rotate(0deg)','rotate('+(slot===0?-7:7)+'deg) rotateY('+(slot===0?-16:16)+'deg)'),offset:.61},target],{duration:880,easing:'cubic-bezier(.22,1,.36,1)'});
  }else if(animate&&i===0&&!paused){
   play(node,[{...target,opacity:.6,transform:target.transform+' translateY(15px) rotate(8deg)'},target],{duration:750,delay:j*70,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});
  }
 });
 const copy=$('relationCopy');
 copy.getAnimations().forEach(x=>x.cancel());
 effects=effects.filter(a=>a.playState!=='idle');
 copy.textContent=beat.copy;
 if(animate&&!paused&&beat.copy)play(copy,[{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:450,delay:150,fill:'backwards'});

}
function circleIndexAt(ms){
 let selected=0;
 for(let i=1;i<circleBeats.length;i++)if(ms>=circleBeats[i].at)selected=i;
 return selected;
}
const ease='cubic-bezier(.22,1,.36,1)';
function reveal(){
 const kind=pages[index].kind;
 if(reduced||paused)return;
 if(index>0)$('wipe').querySelectorAll('i').forEach((el,i)=>play(el,[{transform:'translateY(0)'},{transform:'translateY(-102%)'}],{duration:480,delay:i*65,easing:'cubic-bezier(.7,0,.2,1)',fill:'backwards'}));
 const enter=(el,delay,from,duration=700)=>play(el,[{opacity:0,transform:from},{opacity:1,transform:'none'}],{duration,delay,fill:'backwards',easing:ease});
 const head=slide.querySelector('.award-head');
 const title=slide.querySelector('h1');
 const timed=Number.isFinite(pages[index].ms);
 const contentDelay=3350;
 const categoryText=pages[index].opening?esc(pages[index].opening):title?.innerHTML;
 if(timed&&head&&categoryText){
  // White opening title on a dark stage. The final header uses the slide palette.
  const category=document.createElement('div');
  category.className='category-intro';
  category.setAttribute('aria-hidden','true');
  category.innerHTML='<span>'+categoryText+'</span>';
  slide.append(category);
  play(category,[
   {opacity:1,offset:0},{opacity:1,offset:.90},{opacity:0,offset:1}
  ],{duration:2850,fill:'both',easing:'ease-in-out'});
  play(category.firstElementChild,[
   {opacity:0,transform:'translateY(12px)',offset:0},
   {opacity:1,transform:'none',offset:.14},
   {opacity:1,transform:'none',offset:.89},
   {opacity:0,transform:'translateY(-13px)',offset:1}
  ],{duration:2350,delay:410,fill:'both',easing:'ease-in-out'});
  enter(head,2840,'translateY(13px)',470);
 }else{
  enter(title,index?450:80,'translateY(20px)');
 }
 if(kind==='buddies'){
  slide.querySelectorAll('.buddy-row').forEach((el,i)=>enter(el,contentDelay+i*1050,'translateX('+(i%2?25:-25)+'px) scale(.97)',680));
 }else if(kind==='ranking'){
  slide.querySelectorAll('.rank-player').forEach((el,i)=>enter(el,contentDelay+i*950,'translateY(32px) scale(.88)',725));
 }else if(kind==='mutual'){
  const rivals=slide.querySelectorAll('.rival');
  rivals.forEach((el,i)=>enter(el,contentDelay+i*220,'translateX('+(i===0?-52:52)+'px) rotate('+(i===0?-8:8)+'deg)',850));
  const result=slide.querySelector('.result');
  enter(result,contentDelay+900,'translateY(20px) scale(.9)');
  play(result,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-12px)'}],
    {delay:6150,duration:320,fill:'forwards',easing:'ease-in'});
  enter(slide.querySelector('.quote span'),6480,'translateY(10px)',450);
  enter(slide.querySelector('.quote b'),7350,'translateY(14px) scale(.96)',520);
 }else if(kind==='mvp'||kind==='mention'){
  if(kind==='mvp'){
   const confetti=document.createElement('div');
   confetti.className='confetti';confetti.setAttribute('aria-hidden','true');
   slide.append(confetti);
   for(let i=0;i<42;i++){
    const piece=document.createElement('i');
    piece.style.left=(i%2?78:0)+(i*13%22)+'%';
    piece.style.background=[blue,pink,ink,paper][i%4];
    confetti.append(piece);
    play(piece,[{transform:'rotate(0deg)'},{transform:'translate('+((i%7-3)*9)+'px,110dvh) rotate('+(360+i*19)+'deg) rotateY(540deg)'}],
     {delay:contentDelay+320+i%11*92,duration:2100+i%6*160,easing:'ease-in',fill:'both'});
   }
  }
  enter(slide.querySelector('.mvp-art'),contentDelay,'translateY(45px) scale(.65) rotate(-8deg)',1000);
  enter(slide.querySelector('.mvp-name'),contentDelay+650,'translateY(24px) scale(.95)');
 }else if(kind==='circle'){
  enter(slide.querySelector('.circle-stage'),contentDelay,'translateY(25px) scale(.94)',800);
  enter(slide.querySelector('.relation-copy'),contentDelay+220,'translateY(6px)',480);
 }else if(kind==='intro'||kind==='outro'){
  if(kind==='outro'){
   enter(slide.querySelector('.cta'),1800,'translateY(15px)');
   enter(slide.querySelector('.checkpoint-link'),1950,'translateY(12px)');
  }
 }
}
function tick(now){
 if(!document.hidden)elapsed+=Math.max(0,now-last);
 last=now;
 if(elapsed>=pages[index].ms){show(index+1);return}
 if(pages[index].kind==='circle')setCircleBeat(circleIndexAt(elapsed));
 
 if(!paused)raf=requestAnimationFrame(tick);
}
function show(next){
 if(!pages.length)return;
 cancelAnimationFrame(raf);effects.forEach(a=>a.cancel());effects=[];
 index=(next+pages.length)%pages.length;elapsed=0;last=performance.now();circleBeat=-1;
 const page=pages[index],colors=palette[page.theme],root=document.documentElement.style;
 ['--bg','--fg','--light'].forEach((k,i)=>root.setProperty(k,colors[i]));
 document.body.dataset.award=page.kind;
 slide.innerHTML=page.html;
 slide.classList.toggle('static-scene',reduced||paused);
 $('start')?.addEventListener('click',()=>show(1));
 $('restart')?.addEventListener('click',()=>{paused=false;show(0)});
 renderSkins();
 if(page.kind==='circle')setCircleBeat(0,false);
 reveal();
 window.scrollTo(0,0);
 if(!paused&&Number.isFinite(page.ms))raf=requestAnimationFrame(tick);
}
function step(direction){
 if(!pages.length)return;
 if(pages[index].kind==='circle'&&direction>0&&elapsed<3350){
  effects.forEach(a=>a.finish());elapsed=3350;last=performance.now();return;
 }
 if(pages[index].kind==='circle'&&direction>0&&circleBeat<circleBeats.length-1){
  elapsed=circleBeats[circleBeat+1].at;last=performance.now();setCircleBeat(circleBeat+1);return;
 }
 if(pages[index].kind==='circle'&&direction<0&&circleBeat>0){
  elapsed=circleBeats[circleBeat-1].at;last=performance.now();setCircleBeat(circleBeat-1);return;
 }
 show(direction>0?index+1:Math.max(0,index-1));
}
function togglePause(){
 if(!pages.length||!Number.isFinite(pages[index].ms))return;
 paused=!paused;last=performance.now();cancelAnimationFrame(raf);
 effects.forEach(a=>{if(paused&&a.playState==='running')a.pause();else if(!paused&&a.playState==='paused')a.play()});
 if(!paused)raf=requestAnimationFrame(tick);
};
document.addEventListener('visibilitychange',()=>{
 last=performance.now();
 if(document.hidden)effects.forEach(a=>{if(a.playState==='running')a.pause()});
 else if(!paused)effects.forEach(a=>{if(a.playState==='paused')a.play()});
});
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowRight')step(1);
 if(e.key==='ArrowLeft')step(-1);
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'&&pages.length&&Number.isFinite(pages[index].ms)){e.preventDefault();togglePause()}
});
let touch;

document.addEventListener('pointerdown',e=>{touch=e.target.closest('button,a')?null:[e.clientX,e.clientY]});
document.addEventListener('pointerup',e=>{
 if(!touch)return;
 const [x,y]=touch;touch=null;
 const dx=e.clientX-x,dy=e.clientY-y;
 if(Math.abs(dy)>44||e.target.closest('button,a'))return;
 if(Math.abs(dx)>45)step(dx<0?1:-1);
 else if(Math.abs(dx)<10&&Math.abs(dy)<10){
  if(pages[index]?.kind==='intro')show(1);
  else togglePause();
 }
});
document.addEventListener('pointercancel',()=>{touch=null});
fetch('../report.json').then(r=>{if(!r.ok)throw Error('Missing report');return r.json()}).then(report=>{
 pages=makeSlides(report);show(0);
 // Warm posed renders to keep the first reveals in sync with the artwork.
 const warm=new Set();
 for(const page of pages)for(const m of page.html.matchAll(/data-name="([^"]+)" data-side="([^"]+)" data-pose="([^"]+)"/g)){
  const [_,name,side,pose]=m,k=name+':'+side+':'+pose;
  if(!warm.has(k)){warm.add(k);model(name,side,pose).catch(()=>{})}
 }
}).catch(e=>{slide.textContent='Couldn’t load the awards. Please refresh.';console.error(e)});
