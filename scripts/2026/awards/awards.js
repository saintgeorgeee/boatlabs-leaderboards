'use strict';
const $=id=>document.getElementById(id);
const slide=$('slide'), progress=$('progress');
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
const palette={blue:[blue,paper,lime],lime:[lime,ink,blue],dark:[ink,paper,pink],pink:[pink,ink,blue],orange:[orange,ink,ink],lavender:['#e7e5ff',ink,blue],gold:['#ffe04c',ink,blue]};
const heading=(label,title)=>'<div class="eyebrow">'+esc(label)+'</div><h1>'+esc(title)+'</h1>';
const person=(n,side='right',pose='wave',hero=false)=>'<div class="person'+(hero?' hero':'')+'"><div class="skin" data-name="'+esc(n)+'" data-side="'+side+'" data-pose="'+pose+'" aria-hidden="true"></div><b>'+esc(nick(n))+'</b></div>';
const pair=(a,b,pose)=>'<div class="stage">'+person(a,'right',pose)+person(b,'left',pose)+'</div>';
const hero=(n,pose)=>'<div class="stage">'+person(n,'right',pose,true)+'</div>';
const number=(n,label)=>'<div class="metric">'+esc(n)+'</div><div class="submetric">'+esc(label)+'</div>';
const stat=(n,label)=>'<div class="stat"><b>'+esc(n)+'</b>'+esc(label)+'</div>';
const mutual=(d,k)=>Object.entries(d).filter(([a,v])=>v[k]&&a<v[k][0]&&d[v[k][0]]?.[k]?.[0]===a).map(([a,v])=>({a,b:v[k][0],score:v[k][1]}));
function occurrences(d,k){
 const counts=new Map();
 for(const v of Object.values(d)){const n=v[k]?.[0];if(n)counts.set(n,(counts.get(n)||0)+1)}
 return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
function makeSlides(report){
 const d=report.drivers;
 const buddies=mutual(d,'buddy').sort((a,b)=>b.score-a.score).slice(0,4);
 const rival=mutual(d,'love')[0];
 const popular=occurrences(d,'buddy'),rivals=occurrences(d,'love');
 const twins=mutual(d,'twin').sort((a,b)=>b.score-a.score).slice(0,4);
 const ranked=(list)=>list.slice(0,3+(list.slice(3).filter(x=>x[1]===list[2]?.[1]).length));
 const circle=['BoltDaCatgirl','_Hutspot','Lapis_Lettuce'];
 const [a,b,c]=circle;
 const circleValid=d[a]?.buddy?.[0]===b&&d[b]?.love?.[0]===c&&d[c]?.twin?.[0]===a;
 const categoryPeople=[new Set(buddies.flatMap(x=>[x.a,x.b])),new Set(rival?[rival.a,rival.b]:[]),new Set(ranked(popular).map(x=>x[0])),new Set(ranked(rivals).map(x=>x[0])),new Set(circleValid?circle:[])];
 const scores=Object.keys(d).map(n=>[n,categoryPeople.filter(s=>s.has(n)).length]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const mvp=scores[0][0],md=d[mvp];
 const mvpCategories=['Real Buddies','The Feeling Is Mutual','Always There','Always Ahead',"It's Complicated"].filter((_,i)=>categoryPeople[i].has(mvp));
 const slides=[];
 const add=(theme,ms,html)=>slides.push({theme,ms,html});
 add('blue',Infinity,'<div class="intro"><div class="eyebrow">BL Leaderboards Checkpoint</div><h1>The Awards</h1><div class="year">2026</div><div class="race-mark"></div><p>'+Object.keys(d).length+' drivers. One community.</p><button class="cta" id="start">Let’s go →</button></div>');
 for(let i=buddies.length-1;i>=0;i--){
  const x=buddies[i];
  add(i%2?'lime':'blue',8500,heading('Real Buddies','Number '+(i+1))+pair(x.a,x.b,'highfive')+number(x.score,'leaderboards shared'));
 }
 if(rival){
  const x=d[rival.a].love,y=d[rival.b].love;
  add('orange',11000,heading('The Feeling Is Mutual','It goes both ways.')+pair(rival.a,rival.b,'faceoff')+number(x[2]+y[2],'times within 3 places')+'<div class="duel-stats">'+stat(x[2],nick(rival.b)+' ahead')+stat(y[2],nick(rival.a)+' ahead')+'</div>');
 }
 function rankings(list,title,theme,repeated){
  const top=ranked(list),[n,count]=top[0];
  add(theme,10200,heading(title,repeated?'Wait… again?':'You keep showing up.')+hero(n,'showoff')+number(count,'Checkpoint appearances')+'<div class="rank-list">'+top.slice(1).map(([p,v],i)=>'<div class="rank-row"><span>#'+(1+top.filter(x=>x[1]>v).length)+' '+esc(nick(p))+'</span><strong>'+v+'</strong></div>').join('')+'</div>');
 }
 rankings(popular,'Always There','pink',false);
 rankings(rivals,'Always Ahead','lime',popular[0][0]===rivals[0][0]);
 if(circleValid){
  // Arrowheads and parallel paths distinguish each directed relationship.
  const svg='<svg class="edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs>'+
   '<marker id="g" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto-start-reverse"><path d="M0 0L4 2L0 4Z" style="fill:#d3ff48;stroke:none"/></marker>'+
   '<marker id="r" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto-start-reverse"><path d="M0 0L4 2L0 4Z" style="fill:#ff674c;stroke:none"/></marker>'+
   '<marker id="p" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto-start-reverse"><path d="M0 0L4 2L0 4Z" style="fill:#ff98c2;stroke:none"/></marker></defs>'+
   '<path class="edge" d="M42 25 Q22 34 15 54" stroke="#d3ff48" marker-start="url(#g)" marker-end="url(#g)"/>'+
   '<path class="edge" d="M32 79 Q50 65 68 79" stroke="#ff674c" marker-end="url(#r)"/>'+
   '<path class="edge" d="M68 87 Q50 100 32 87" stroke="#d3ff48" marker-end="url(#g)"/>'+
   '<path class="edge" d="M83 54 Q75 30 58 22" stroke="#ff98c2" marker-end="url(#p)" marker-start="url(#p)"/>'+
   '<path class="edge" d="M89 54 Q88 25 63 17" stroke="#ff674c" marker-end="url(#r)"/></svg>';
  add('dark',16000,heading("It's Complicated",'Three drivers. Five connections.')+'<div class="relationship">'+person(a,'right','showoff')+person(b,'right','wave')+person(c,'left','wave')+svg+'</div><div class="legend"><span style="--key:#d3ff48">Buddy</span><span style="--key:#ff674c">Love or Hate</span><span style="--key:#ff98c2">Twin</span></div><p class="circle-copy">We’ll let you figure this one out.</p>');
 }
 // A first, transparent Twins face-off: the existing compatibility score decides.
 // No hypothetical races or invented match results.
 if(twins.length>=2){
  const [winner,runner]=twins;
  add('lavender',11500,heading('Twin Showdown','Four pairs. One winner.')+'<div class="twin-table">'+[...twins.slice(2).reverse(),...twins.slice(0,2).sort((a,b)=>a.a.localeCompare(b.a))].map((x,i)=>'<div class="twin-row"><span>'+esc(nick(x.a))+' &amp; '+esc(nick(x.b))+'</span><strong>'+(i<2?x.score.toFixed(2)+'%':'?')+'</strong></div>').join('')+'</div><p>The highest compatibility wins.</p>');
  add('dark',11000,heading('Twin Showdown','Runner-up')+pair(runner.a,runner.b,'twin')+number(runner.score.toFixed(2)+'%','compatibility'));
  add('blue',10000,heading('Twin Champions','The closest match.')+pair(winner.a,winner.b,'twin')+number(winner.score.toFixed(2)+'%','compatibility')+'<p>Only '+(winner.score-runner.score).toFixed(2)+' percentage points ahead.</p>');
 }
 add('gold',12000,heading('Checkpoint MVP','One driver kept showing up.')+hero(mvp,'champion')+'<div class="metric" style="font-size:clamp(52px,12vw,90px)">'+scores[0][1]+'</div><div class="submetric">award categories</div><div class="mvp-reasons">'+mvpCategories.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div><p>#'+md.rank+' overall · '+md.results[0]+' world records</p>');
 add('blue',Infinity,'<div class="intro"><div class="eyebrow">Checkpoint 2026</div><h1>Thank you.</h1><p>See you at the next checkpoint.</p><div class="race-mark"></div><button id="restart" class="cta">Replay ↻</button><a class="cta" href="../">Your Checkpoint →</a></div>');
 return slides;
}
let pages=[],index=0,paused=reduced,elapsed=0,last=0,raf=0,effects=[];
function renderSkins(){
 for(const box of slide.querySelectorAll('.skin')){
  const {name,side,pose}=box.dataset;
  model(name,side,pose).then(img=>{
   if(!box.isConnected)return;
   if(img){const copy=img.cloneNode();copy.alt='';copy.draggable=false;box.replaceChildren(copy)}
   else {box.classList.add('missing')}
  }).catch(()=>{if(box.isConnected)box.classList.add('missing')});
 }
}
function controls(){
 const timed=Number.isFinite(pages[index]?.ms);
 $('pause').hidden=!timed;
 $('pause').textContent=paused?'▶':'Ⅱ';
 $('pause').setAttribute('aria-label',paused?'Play':'Pause');
 $('back').disabled=index===0;
 $('next').textContent=index===pages.length-1?'↻':'→';
 $('next').setAttribute('aria-label',index===pages.length-1?'Replay':'Next');
}
function animate(){
 if(reduced||paused||!slide.animate)return;
 const title=slide.querySelector('h1'),eyebrow=slide.querySelector('.eyebrow');
 const enter=(el,delay,from,duration=630)=>{if(el)effects.push(el.animate([from,{opacity:1,transform:'none'}],{duration,delay,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}))};
 if(index>0){
  $('wipe').querySelectorAll('i').forEach((el,i)=>effects.push(el.animate([{transform:'translateY(0)'},{transform:'translateY(-102%)'}],{duration:500,delay:i*80,easing:'cubic-bezier(.7,0,.2,1)',fill:'backwards'})));
 }
 enter(eyebrow,400,{opacity:0,transform:'translateY(10px)'});
 enter(title,500,{opacity:0,transform:'translateY(20px) scale(.96)'});
 slide.querySelectorAll('.person,.metric,.submetric,.rank-row,.stat,.twin-row,.mvp-reasons,.legend,.circle-copy').forEach((el,i)=>enter(el,1050+i*210,{opacity:0,transform:'translateY(18px) scale(.96)'}));
 slide.querySelectorAll('.edge').forEach((el,i)=>enter(el,2000+i*650,{opacity:0},550));
}
function tick(now){
 if(!document.hidden)elapsed+=Math.min(now-last,100);
 last=now;
 const ms=pages[index].ms;
 if(elapsed>=ms){show(index+1);return}
 progress.children[index].firstChild.style.transform='scaleX('+Math.min(1,elapsed/ms)+')';
 if(!paused)raf=requestAnimationFrame(tick);
}
function show(next){
 if(!pages.length)return;
 cancelAnimationFrame(raf);effects.forEach(a=>a.cancel());effects=[];
 index=(next+pages.length)%pages.length;elapsed=0;last=performance.now();
 const page=pages[index],colors=palette[page.theme],root=document.documentElement.style;
 ['--bg','--fg','--light'].forEach((k,i)=>root.setProperty(k,colors[i]));
 slide.innerHTML=page.html;
 progress.innerHTML=pages.map((_,i)=>'<span><b style="transform:scaleX('+(i<index?1:0)+')"></b></span>').join('');
 $('who').textContent='Awards ’26 · '+(index+1)+'/'+pages.length;
 $('start')?.addEventListener('click',()=>show(1));
 $('restart')?.addEventListener('click',()=>show(0));
 controls();renderSkins();animate();window.scrollTo(0,0);
 if(!paused&&Number.isFinite(page.ms))raf=requestAnimationFrame(tick);
}
$('next').onclick=()=>show(index+1);
$('back').onclick=()=>show(Math.max(0,index-1));
$('pause').onclick=()=>{
 paused=!paused;controls();last=performance.now();cancelAnimationFrame(raf);
 effects.forEach(a=>paused?a.pause():a.play());
 if(!paused&&Number.isFinite(pages[index].ms))raf=requestAnimationFrame(tick);
};
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowRight')show(index+1);
 if(e.key==='ArrowLeft')show(Math.max(0,index-1));
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'&&pages.length&&Number.isFinite(pages[index].ms)){e.preventDefault();$('pause').click()}
});
let touch;
slide.addEventListener('pointerdown',e=>{touch=e.target.closest('button,a')?null:[e.clientX,e.clientY]});
slide.addEventListener('pointerup',e=>{if(!touch)return;const [x,y]=touch;touch=null;if(Math.abs(e.clientY-y)<45&&Math.abs(e.clientX-x)>45)show(e.clientX<x?index+1:Math.max(0,index-1))});
slide.addEventListener('pointercancel',()=>{touch=null});
fetch('../report.json').then(r=>{if(!r.ok)throw Error('Missing report');return r.json()}).then(report=>{
 pages=makeSlides(report);show(0);
 // Warm only the next few featured textures to limit concurrent requests.
 const seen=new Set();
 for(const page of pages){for(const match of page.html.matchAll(/data-name="([^"]+)"/g)){const n=match[1];if(!seen.has(n)&&seen.size<12){seen.add(n);texture(n)}}}
}).catch(e=>{slide.textContent='Couldn’t load the awards. Please refresh.';console.error(e)});
