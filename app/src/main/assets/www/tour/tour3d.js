/* ARGEDA hotel 3D tour (three.js r128, served from this site).
   window.ArgedaHotelTour(root, {base, rooms, interactive}) -> stop()
   Ported from the former hotel page /samvan/: 360° panoramas with hotspots, a door into the bathroom,
   evening light, and an interactive 3D suite where the TV, lamps, curtains, minibar and doors react to clicks.
   SAMVAN: opts.start opens a given room instead of the interactive suite.
   v2: image-based reflections, sun beams, window/bed/speaker/room-service, TV plays any YouTube/Rutube/VK/mp4 link. */
window.ArgedaHotelTour=function(root,opts){
'use strict';
const base=opts.base||'/hotels/samvan/';
const ROOMS=opts.rooms||[];
const IA_CFG=Object.assign({no:'интерактив',name:'Номер в 3D: всё нажимается',tag:'Интерактивный номер',sub:'',tv:'ГОСТИНИЦА'},opts.interactive||{});
let stopped=false,ro=null,io=null,onScreen=true;
const rub=n=>n.toLocaleString('ru-RU')+' ₽';
/* ---------- 3D ---------- */
const stage=root.querySelector('#stage');
let renderer,camera,scene,yaw=0,pitch=-0.08,fov=72,auto=!matchMedia('(prefers-reduced-motion: reduce)').matches,current=null;
const hint=root.querySelector('#hint');

function plankTex(color){
  const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');
  g.fillStyle=color;g.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=64){const off=(y/64%2)*180;
    for(let x=-off;x<512;x+=360){g.fillStyle=`rgba(0,0,0,${0.04+Math.random()*0.08})`;g.fillRect(x,y,360,64);}
    g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,y,512,2);}
  for(let i=0;i<220;i++){g.strokeStyle=`rgba(40,20,5,${Math.random()*0.08})`;g.beginPath();const y=Math.random()*512;g.moveTo(0,y);g.bezierCurveTo(170,y+6,340,y-6,512,y+3);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function artTex(hue){
  const c=document.createElement('canvas');c.width=256;c.height=320;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,320);gr.addColorStop(0,`hsl(${hue},35%,78%)`);gr.addColorStop(1,`hsl(${hue+30},30%,45%)`);
  g.fillStyle=gr;g.fillRect(0,0,256,320);
  g.fillStyle=`hsla(${hue+180},30%,30%,.55)`;g.beginPath();g.moveTo(0,240);g.quadraticCurveTo(90,150,256,210);g.lineTo(256,320);g.lineTo(0,320);g.fill();
  g.fillStyle='rgba(255,245,220,.8)';g.beginPath();g.arc(180,90,26,0,7);g.fill();
  return new THREE.CanvasTexture(c);
}
function skyTex(){
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#8fb7d6');gr.addColorStop(1,'#e8eef0');g.fillStyle=gr;g.fillRect(0,0,512,256);
  for(let i=0;i<26;i++){const w=14+Math.random()*30,h=40+Math.random()*120,x=Math.random()*512;g.fillStyle=`hsl(200,10%,${55+Math.random()*20}%)`;g.fillRect(x,256-h,w,h);
    g.fillStyle='rgba(255,240,190,.7)';for(let wy=256-h+6;wy<250;wy+=9)for(let wx=x+3;wx<x+w-3;wx+=6)if(Math.random()<.35)g.fillRect(wx,wy,3,4);}
  return new THREE.CanvasTexture(c);
}
const M=(color,rough=.8,extra={})=>new THREE.MeshStandardMaterial(Object.assign({color,roughness:rough,metalness:0},extra));
function box(w,h,d,mat,x,y,z,parent){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);(parent||scene).add(m);return m;}

function bed(x,z,width,len,cfg){
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const wood=M(0x5a4232,.7),linen=M(0xf6f4ef,.95),throwM=M(cfg.accent,.9);
  box(width+.1,.32,len,wood,0,.16,0,g);
  box(width,.22,len-.05,linen,0,.43,.02,g);
  box(width+.02,.05,len*.32,throwM,0,.56,len*.22,g);
  box(width+.2,1.1,.1,M(cfg.accent,.95),0,.75,-len/2-.02,g);
  const pw=width>1.2?width/2-.1:width-.2;const n=width>1.2?2:1;
  for(let i=0;i<n;i++){const p=box(pw,.16,.42,linen,n===2?(i?pw/2+.05:-pw/2-.05):0,.62,-len/2+.32,g);p.rotation.x=-.25;}
  return g;
}
function nightstand(x,z){
  box(.45,.5,.4,M(0x5a4232,.7),x,.25,z);
  const lamp=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.22,20),M(0xfff1d6,.6,{emissive:0xffd9a0,emissiveIntensity:.9}));
  lamp.position.set(x,.75,z);scene.add(lamp);
  box(.03,.2,.03,M(0x333333,.4),x,.58,z);
  const pl=new THREE.PointLight(0xffc98a,.55,4,2);pl.position.set(x,.95,z);scene.add(pl);
}

function buildRoom(cfg){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x0d1412);
  const {w,d}=cfg,h=2.8;
  const wallM=M(cfg.wall,.95);
  const floorT=plankTex(cfg.floor);floorT.repeat.set(w/2,d/2);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(w,d),M(0xffffff,.75,{map:floorT}));floor.rotation.x=-Math.PI/2;scene.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(w,d),M(0xf7f6f2,1));ceil.rotation.x=Math.PI/2;ceil.position.y=h;scene.add(ceil);
  const mkWall=(len,x,z,ry)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(len,h),wallM);m.position.set(x,h/2,z);m.rotation.y=ry;scene.add(m);return m;};
  mkWall(w,0,-d/2,0);mkWall(w,0,d/2,Math.PI);mkWall(d,-w/2,0,Math.PI/2);mkWall(d,w/2,0,-Math.PI/2);
  // skirting
  const sk=M(0xf2efe8,.6);
  box(w,.08,.02,sk,0,.04,-d/2+.01);box(w,.08,.02,sk,0,.04,d/2-.01);box(.02,.08,d,sk,-w/2+.01,.04,0);box(.02,.08,d,sk,w/2-.01,.04,0);
  // accent wall behind bed
  const acc=new THREE.Mesh(new THREE.PlaneGeometry(w*.62,h),M(cfg.accent,.95));acc.position.set(0,h/2,-d/2+.005);scene.add(acc);
  // window on right wall
  const sky=skyTex();
  const ww=cfg.pano?d*.8:1.6,wh=cfg.pano?2.2:1.6,wy=cfg.pano?1.3:1.5;
  const win=new THREE.Mesh(new THREE.PlaneGeometry(ww,wh),new THREE.MeshBasicMaterial({map:sky}));
  win.position.set(w/2-.01,wy,cfg.pano?0:.3);win.rotation.y=-Math.PI/2;scene.add(win);
  const frame=M(0xf5f5f2,.5);
  box(.06,wh+.1,.06,frame,w/2-.03,wy,(cfg.pano?0:.3)-ww/2);box(.06,wh+.1,.06,frame,w/2-.03,wy,(cfg.pano?0:.3)+ww/2);
  box(.06,.06,ww,frame,w/2-.03,wy+wh/2,cfg.pano?0:.3);box(.25,.05,ww+.1,frame,w/2-.1,wy-wh/2,cfg.pano?0:.3);
  box(.06,wh,.04,frame,w/2-.03,wy,cfg.pano?0:.3);
  // curtains
  const cur=M(cfg.accent,.95);
  box(.06,h-.15,.35,cur,w/2-.18,(h-.15)/2,(cfg.pano?0:.3)-ww/2-.2);box(.06,h-.15,.35,cur,w/2-.18,(h-.15)/2,(cfg.pano?0:.3)+ww/2+.2);
  const sun=new THREE.PointLight(0xdfeeff,.8,9,2);sun.position.set(w/2-.6,wy,cfg.pano?0:.3);scene.add(sun);
  // door on entrance wall
  box(.9,2.1,.05,M(0x6b4f3a,.6),-w/2+.8,1.05,d/2-.03);
  box(.08,.03,.06,M(0xc9a35a,.3,{metalness:.8}),-w/2+1.1,1.0,d/2-.08);
  // beds
  const bz=-d/2+1.1;
  if(cfg.bed==='twin'){bed(-.75,bz,.95,2.0,cfg);bed(.75,bz,.95,2.0,cfg);nightstand(0,-d/2+.3);}
  else{const bw=cfg.bed==='king'?1.85:1.6;bed(0,bz,bw,2.05,cfg);nightstand(-bw/2-.4,-d/2+.3);nightstand(bw/2+.4,-d/2+.3);}
  // painting above bed
  const art=new THREE.Mesh(new THREE.PlaneGeometry(1.1,.75),new THREE.MeshBasicMaterial({map:artTex(cfg.bed==='twin'?200:30)}));art.position.set(0,1.85,-d/2+.02);scene.add(art);
  // rug
  const rug=new THREE.Mesh(new THREE.PlaneGeometry(2.2,1.4),M(0xd8cdbb,1));rug.rotation.x=-Math.PI/2;rug.position.set(0,.005,cfg.bed==='twin'?.5:.4);scene.add(rug);
  // TV on left wall
  box(.05,.62,1.1,M(0x111111,.3),-w/2+.04,1.35,.3);
  box(.4,.45,1.4,M(0x5a4232,.7),-w/2+.2,.22,.3);
  if(cfg.desk){box(1.2,.04,.55,M(0x5a4232,.6),w/2-.4,.75,d/2-1.1);box(.04,.73,.5,M(0x333333,.5),w/2-.4-.58,.37,d/2-1.1);box(.04,.73,.5,M(0x333333,.5),w/2-.4+.58,.37,d/2-1.1);
    box(.45,.06,.45,M(cfg.accent,.9),w/2-.95,.47,d/2-1.1);box(.06,.45,.45,M(cfg.accent,.9),w/2-1.2,.72,d/2-1.1);}
  if(cfg.sofa){const sx=-w/2+.55,sz=cfg.pano?-.4:.3;const s=M(0x8a8f86,.95);
    box(.85,.42,1.9,s,sx+.5,.21,sz-1.6);box(.2,.75,1.9,s,sx+.15,.37,sz-1.6);
    box(.6,.4,.6,M(0x5a4232,.6),sx+1.4,.2,sz-1.6);}
  if(cfg.wardrobe){box(1.6,2.3,.6,M(0xe8e2d6,.6),w/2-1.1,1.15,d/2-.32);box(.02,2.2,.01,M(0x999999,.5),w/2-1.1,1.15,d/2-.62);}
  // plant
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(.18,.14,.35,16),M(0xdedad2,.6));pot.position.set(w/2-.35,.18,-d/2+.4);scene.add(pot);
  const leaves=new THREE.Mesh(new THREE.SphereGeometry(.38,12,10),M(0x3d6b45,.9));leaves.position.set(w/2-.35,.7,-d/2+.4);leaves.scale.set(1,1.3,1);scene.add(leaves);
  // ceiling light + ambient
  scene.add(new THREE.HemisphereLight(0xfffaf0,0x5a4a3a,.55));
  const top=new THREE.PointLight(0xfff0dc,.6,10,2);top.position.set(0,h-.3,0);scene.add(top);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,.04,24),M(0xffffff,.5,{emissive:0xfff3e0,emissiveIntensity:1}));disc.position.set(0,h-.02,0);scene.add(disc);
  camera.position.set(0,1.6,d/2-.9);
}

let panoMat=null,lightK=0,lightT=0;const lightCol=k=>new THREE.Color(1,1,1).lerp(new THREE.Color(0.48,0.37,0.27),k);
let lim=null; /* {h,v} angular size of a partial panorama, radians */
/* SAMVAN: панорама может быть из нескольких вертикальных частей (8K = две 4096×4096), так её тянут и
   телефоны с пределом текстуры 4096. Если телефон не тянет и часть, она уменьшается на холсте. */
function fitTex(img){
  const max=(renderer&&renderer.capabilities.maxTextureSize)||4096;
  if(img.width<=max&&img.height<=max)return new THREE.Texture(img);
  const k=Math.min(max/img.width,max/img.height),c=document.createElement('canvas');
  c.width=Math.floor(img.width*k);c.height=Math.floor(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return new THREE.CanvasTexture(c);
}
function dropScene(){
  if(!scene||!scene.userData.pano)return;
  scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}});
}
function buildArc(imgs,hDeg){
  if(!Array.isArray(imgs))imgs=[imgs];
  dropScene();
  scene=new THREE.Scene();scene.userData.pano=true;scene.background=new THREE.Color(0x0d1412);
  const W=imgs.reduce((a,i)=>a+i.width,0),Hpx=imgs[0].height;
  const H=hDeg*Math.PI/180,V=H*Hpx/W;lim={h:H,v:V};
  let phi=1.5*Math.PI-H/2;panoMat=[];
  for(const img of imgs){
    const tex=fitTex(img);tex.needsUpdate=true;if('encoding' in tex)tex.encoding=THREE.sRGBEncoding;
    if(imgs.length>1){tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;}
    const part=H*img.width/W,seg=Math.max(8,Math.round(96*img.width/W));
    const geo=new THREE.SphereGeometry(50,seg,64,phi,part,Math.PI/2-V/2,V);geo.scale(-1,1,1);phi+=part;
    const m=new THREE.MeshBasicMaterial({map:tex});m.color.copy(lightCol(lightK));panoMat.push(m);
    scene.add(new THREE.Mesh(geo,m));
  }
  camera.position.set(0,0,0);
}
/* Файлы части: name_0.jpg, name_1.jpg… (tiles = число частей), иначе один файл. */
function loadPano(src,tiles){
  if(!tiles||tiles<2)return loadImg(src);
  const b=src.replace(/\.jpg$/,'');
  return Promise.all(Array.from({length:tiles},(_,k)=>loadImg(`${b}_${k}.jpg`)));
}
let autoDir=1;
function clampView(){
  if(!lim)return;
  const vh=fov*Math.PI/360,hh=Math.atan(Math.tan(vh)*camera.aspect);
  const ym=Math.max(0,lim.h/2-hh*(1+0.35*Math.abs(Math.sin(pitch)))-.04),pm=Math.max(0,lim.v/2-vh-.04);
  if(lim.h<6.2){if(yaw>ym){yaw=ym;autoDir=-1;} if(yaw<-ym){yaw=-ym;autoDir=1;}}
  pitch=Math.max(-pm,Math.min(pm,pitch));
}
function buildPano(img){
  lim=null;panoMat=null;setSpots([]);
  dropScene();scene=new THREE.Scene();scene.userData.pano=true;
  const tex=new THREE.Texture(img);tex.needsUpdate=true;if('encoding' in tex)tex.encoding=THREE.sRGBEncoding;
  const geo=new THREE.SphereGeometry(50,64,40);geo.scale(-1,1,1);
  scene.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex})));
  camera.position.set(0,0,0);
}

function initGL(){
  const touch=matchMedia('(hover: none)').matches;
  try{renderer=new THREE.WebGLRenderer({antialias:!touch,powerPreference:'high-performance'});}catch(e){stage.insertAdjacentHTML('beforeend','<div class="fallback">Ваш браузер не поддерживает 3D-просмотр. Попробуйте открыть сайт в Chrome, Safari или Firefox.</div>');return false;}
  renderer.setPixelRatio(Math.min(devicePixelRatio,touch?1.5:2));
  if('outputEncoding' in renderer)renderer.outputEncoding=THREE.sRGBEncoding;
  stage.prepend(renderer.domElement);
  camera=new THREE.PerspectiveCamera(fov,1,.05,200);
  ro=new ResizeObserver(resize);ro.observe(stage);resize();
  // Пока тур за пределами экрана или вкладка скрыта, кадры не рисуем: прокрутка страницы остаётся плавной.
  io=new IntersectionObserver(([e])=>{onScreen=e.isIntersecting;});io.observe(stage);
  return true;
}
function resize(){if(!renderer)return;const r=stage.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(r.height,1);camera.updateProjectionMatrix();}
function loop(){
  if(stopped)return;
  requestAnimationFrame(loop);
  if(!scene||!onScreen||document.hidden)return;
  iaFrame();
  if(auto&&!dragging)yaw+=0.0012*(lim?autoDir:1);
  fov=Math.min(fov,lim?78:90);clampView();
  camera.fov=fov;camera.updateProjectionMatrix();
  const t=new THREE.Vector3(Math.sin(yaw)*-Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).add(camera.position);
  camera.lookAt(t);
  if(panoMat&&Math.abs(lightK-lightT)>.001){lightK+=(lightT-lightK)*.08;panoMat.forEach(m=>m.color.copy(lightCol(lightK)));}
  renderer.render(scene,camera);placeSpots();placeTV();
}

/* controls */
let dragging=false,lx=0,ly=0;const pts=new Map();let pinch0=0,fov0=fov;
function hideHint(){hint.style.opacity=0;}
stage.addEventListener('pointerdown',e=>{if(e.target.closest('.tools,.hs'))return;stage.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);downXY=[e.clientX,e.clientY,pts.size];dragging=true;lx=e.clientX;ly=e.clientY;hideHint();
  if(pts.size===2){const [a,b]=[...pts.values()];pinch0=Math.hypot(a[0]-b[0],a[1]-b[1]);fov0=fov;}});
stage.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)){if(!e.target.closest('.tools,.hs'))iaHover(e);return;}pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===2){const [a,b]=[...pts.values()];const dd=Math.hypot(a[0]-b[0],a[1]-b[1]);fov=Math.min(90,Math.max(35,fov0*pinch0/dd));return;}
  const k=fov/72*0.005;yaw-=(e.clientX-lx)*k;pitch=Math.max(-1.2,Math.min(1.2,pitch+(e.clientY-ly)*k));lx=e.clientX;ly=e.clientY;});
let downXY=null;
const up=e=>{if(e.type==='pointerup'&&downXY&&pts.size===1&&downXY[2]===1&&Math.hypot(e.clientX-downXY[0],e.clientY-downXY[1])<6)iaClick(e);
  pts.delete(e.pointerId);if(!pts.size)dragging=false;};
stage.addEventListener('pointerup',up);stage.addEventListener('pointerleave',()=>{if(iaMode){iaShowTip(null);iaRing&&(iaRing.visible=false);}});stage.addEventListener('pointercancel',up);
stage.addEventListener('wheel',e=>{e.preventDefault();fov=Math.min(90,Math.max(35,fov+e.deltaY*.03));hideHint();},{passive:false});
const btnRotate=root.querySelector('#btnRotate');
function setAuto(v){auto=v;btnRotate.textContent=v?'Пауза':'Вращать';btnRotate.setAttribute('aria-pressed',v);}
btnRotate.onclick=()=>setAuto(!auto);
root.querySelector('#btnFull').onclick=()=>{const p=stage.requestFullscreen?stage.requestFullscreen():null;if(p&&p.catch)p.catch(()=>{});};
stage.addEventListener('keydown',e=>{const s=.08;if(e.key==='ArrowLeft')yaw-=s;else if(e.key==='ArrowRight')yaw+=s;else if(e.key==='ArrowUp')pitch=Math.min(1.2,pitch+s);else if(e.key==='ArrowDown')pitch=Math.max(-1.2,pitch-s);else return;e.preventDefault();});
stage.tabIndex=0;

/* ---------- UI ---------- */
const list=root.querySelector('#tourList'),tag=root.querySelector('#tag');
ROOMS.forEach((r,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.id=r.id;
  b.innerHTML=`<span class="n">${r.no||''}</span><span class="t">${r.name}</span>`;b.onclick=()=>showRoom(r.id);list.appendChild(b);});
if(IA_CFG.enabled!==false){const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.id='ia';
  b.innerHTML=`<span class="n">${IA_CFG.no}</span><span class="t">${IA_CFG.name}</span>`;b.onclick=()=>showInteractive();list.prepend(b);}
list.insertAdjacentHTML('beforeend',`<div class="upload"><span>Есть 360°-фото номера?</span><label for="pano">Загрузить панораму</label><span>Подойдёт панорама 2:1 с телефона (режим «Фотосфера») или камеры Insta360, Ricoh Theta.</span></div>`);

const hsLayer=root.querySelector('#hsLayer'),doorfx=root.querySelector('#doorfx');
let spots=[],busy=false,view='room',gen=0;
const BATHS=Object.assign({bath_std:{name:'Ванная комната',info:'душ, фен, косметика',spots:[{u:.15,v:.5,t:'Тропический душ'},{u:.5,v:.62,t:'Фен, косметика и полотенца'}],back:[.66,.47]},
  bath_lux:{name:'Ванная комната',info:'ванна, двойная раковина, халаты',spots:[{u:.27,v:.7,t:'Отдельно стоящая ванна'},{u:.68,v:.66,t:'Двойная раковина'},{u:.53,v:.47,t:'Халаты и тапочки'}],back:[.93,.5]}},opts.baths||{});
/* SAMVAN: look — куда смотреть при входе (u панорамы), для полных 360° */
const yaw0=o=>o&&o.look!=null&&lim?-(o.look-.5)*lim.h:0;
function dirOf(u,v){const lon=(u-.5)*lim.h,lat=(.5-v)*lim.v;return new THREE.Vector3(Math.sin(lon)*Math.cos(lat),Math.sin(lat),-Math.cos(lon)*Math.cos(lat));}
function setSpots(list){
  hsLayer.innerHTML='';spots=list.map(sp=>{const b=document.createElement('button');b.type='button';b.className='hs'+(sp.go?' go':'');
    b.innerHTML=sp.go?`<span class="dot">${sp.go==='back'?'←':'→'} ${sp.t}</span>`:`<span class="dot">${sp.light?'☀':'i'}</span><span class="lbl">${sp.t}</span>`;
    b.setAttribute('aria-label',sp.t);
    b.onclick=e=>{e.stopPropagation();hideHint();
      if(sp.go)walk(sp);else if(sp.light)toggleLight();else{const o=b.classList.contains('open');hsLayer.querySelectorAll('.open').forEach(x=>x.classList.remove('open'));if(!o)b.classList.add('open');}};
    hsLayer.appendChild(b);return {...sp,el:b,dir:null};});
  syncDoorBtn();
}
function placeSpots(){
  if(!lim||!spots.length)return;if(busy){spots.forEach(x=>x.el.hidden=true);return;}const r=stage.clientWidth,h=stage.clientHeight;
  for(const sp of spots){if(!sp.dir)sp.dir=dirOf(sp.u,sp.v);const p=sp.dir.clone().multiplyScalar(10).project(camera);
    const vis=p.z<1&&Math.abs(p.x)<1.05&&Math.abs(p.y)<1.05;sp.el.hidden=!vis;
    if(vis)sp.el.style.transform=`translate(${(p.x+1)/2*r}px,${(1-p.y)/2*h}px)`;}
}
function toggleLight(){if(iaMode){iaToggle('night');const b=root.querySelector('#btnLight');b.textContent=iaById.night.t?'День':'Ночь';b.setAttribute('aria-pressed',!!iaById.night.t);return;}lightT=lightT?0:1;const b=root.querySelector('#btnLight');b.textContent=lightT?'День':'Вечер';b.setAttribute('aria-pressed',!!lightT);}
root.querySelector('#btnLight').onclick=toggleLight;
const btnDoor=root.querySelector('#btnDoor');
btnDoor.onclick=()=>{const g=spots.find(x=>x.go);if(g)walk(g);};
function syncDoorBtn(){const g=spots.find(x=>x.go);btnDoor.hidden=!g;if(g)btnDoor.textContent=g.go==='back'?'← В номер':'Открыть дверь в ванную';}
const loadImg=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});
const tween=(ms,f)=>new Promise(ok=>{const t0=performance.now();const st=()=>{const k=Math.min(1,(performance.now()-t0)/ms);f(k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2);k<1?requestAnimationFrame(st):ok();};st();});
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
async function walk(sp){
  if(busy)return;busy=true;setAuto(false);const g0=gen;hsLayer.querySelectorAll('.hs').forEach(x=>x.hidden=true);
  const r=ROOMS.find(x=>x.id===current);
  const toBath=sp.go!=='back',src=toBath?`${base}${r.bath}.jpg`:r.pano;
  const imgP=loadPano(src,toBath?(BATHS[r.bath]||{}).tiles:r.tiles);
  const d=dirOf(sp.u,sp.v),ty=-Math.atan2(d.x,-d.z),tp=Math.asin(d.y),y0=yaw,p0=pitch,f0=fov;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!reduce)await tween(700,k=>{yaw=y0+(ty-y0)*k;pitch=p0+(tp-p0)*k;fov=f0+(38-f0)*k;});
  doorfx.classList.remove('swing');doorfx.classList.add('on');await wait(260);
  let img;try{img=await imgP;}catch(e){doorfx.classList.remove('on');busy=false;return;}
  if(g0!==gen){doorfx.classList.remove('on');busy=false;return;} /* гость уже выбрал другой номер */
  view=toBath?'bath':'room';
  if(toBath){const b=BATHS[r.bath];buildArc(img,b.arc||190);yaw=yaw0(b);pitch=-.05;fov=70;
    setSpots([...b.spots,{u:b.back[0],v:b.back[1],go:'back',t:'В номер'}]);
    tag.innerHTML=`<b>${r.name} · ${b.name}</b>${b.info}`;}
  else{buildArc(img,r.arc||200);yaw=yaw0(r);pitch=-.05;fov=70;roomSpots(r);tagRoom(r);}
  spots.forEach(x=>x.el.hidden=true);
  await wait(40);doorfx.classList.add('swing');await wait(reduce?50:900);
  doorfx.classList.remove('on');await wait(260);doorfx.classList.remove('swing');busy=false;
}
function roomSpots(r){setSpots(r.door&&r.bath?[...(r.spots||[]),{u:r.door[0],v:r.door[1],go:'bath',t:'Открыть дверь в ванную'}]:(r.spots||[]));}
function tagRoom(r){tag.innerHTML=`<b>${r.name}</b>${r.area?`<span class="mono">${r.area} м²</span> · `:''}${r.beds||''}`;}
function showRoom(id){
  iaExit();
  const r=ROOMS.find(x=>x.id===id);current=id;view='room';gen++;
  [...list.querySelectorAll('button')].forEach(b=>b.setAttribute('aria-selected',b.dataset.id===id));
  tagRoom(r);
  if(!renderer)return;
  const fallback=()=>{lim=null;panoMat=null;setSpots([]);yaw=0;pitch=-0.08;fov=72;buildRoom(r.cfg);};
  if(!r.pano){fallback();return;}
  loadPano(r.pano,r.tiles).then(img=>{if(current!==id)return;pitch=-0.05;fov=70;buildArc(img,r.arc||200);yaw=yaw0(r);roomSpots(r);}).catch(()=>{if(current===id)fallback();});
}
function loadUserPano(file){
  if(!file||!renderer)return;iaExit();current=null;const rd=new FileReader();
  rd.onload=()=>{const img=new Image();img.onload=()=>{buildPano(img);yaw=0;pitch=0;fov=75;
    [...list.querySelectorAll('button')].forEach(b=>b.setAttribute('aria-selected',false));
    tag.innerHTML='<b>Ваша панорама</b>';tag.append(file.name);root.scrollIntoView({behavior:'smooth'});};img.src=rd.result;};
  rd.readAsDataURL(file);
}
root.querySelector('#pano').onchange=e=>loadUserPano(e.target.files[0]);

/* ---------- Interactive suite: a real 3D model with things to switch on, open and walk to ---------- */
let iaMode=false,IA=[],iaById={},iaWalk=null,iaRing=null,iaHot=null,iaNightK=0,iaNightT=0,iaRefs={};
const iaTip=root.querySelector('#iaTip'),iaChips=root.querySelector('#iaChips'),ray=new THREE.Raycaster();
const ease=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
function cTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if('encoding' in t)t.encoding=THREE.sRGBEncoding;return t;}
function photoTex(src){const t=new THREE.TextureLoader().load(src);if('encoding' in t)t.encoding=THREE.sRGBEncoding;return t;}
function noiseTex(base,amt,scale){return cTex(256,256,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<5000;i++){g.fillStyle=`rgba(${Math.random()<.5?'0,0,0':'255,255,255'},${Math.random()*amt})`;g.fillRect(Math.random()*w,Math.random()*h,scale,scale);}});}
function tileTex(base,line,n){return cTex(512,512,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.strokeStyle=`rgba(120,120,120,${Math.random()*.08})`;g.beginPath();const x=Math.random()*w,y=Math.random()*h;g.moveTo(x,y);g.bezierCurveTo(x+40,y+30,x+80,y-20,x+140,y+40);g.stroke();}
  g.strokeStyle=line;g.lineWidth=3;for(let i=0;i<=n;i++){g.beginPath();g.moveTo(i*w/n,0);g.lineTo(i*w/n,h);g.stroke();g.beginPath();g.moveTo(0,i*h/n);g.lineTo(w,i*h/n);g.stroke();}});}
function slatTex(col){return cTex(256,256,(g,w,h)=>{g.fillStyle=col;g.fillRect(0,0,w,h);for(let x=0;x<w;x+=16){const gr=g.createLinearGradient(x,0,x+16,0);gr.addColorStop(0,'rgba(0,0,0,.35)');gr.addColorStop(.25,'rgba(255,255,255,.06)');gr.addColorStop(1,'rgba(0,0,0,.12)');g.fillStyle=gr;g.fillRect(x,0,16,h);}});}

function sh(m,cast=true,recv=true){m.traverse(c=>{if(c.isMesh){c.castShadow=cast;c.receiveShadow=recv;}});return m;}
function B(w,h,d,mat,x,y,z,parent){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;(parent||scene).add(m);return m;}
function C(rt,rb,h,mat,x,y,z,parent,seg=24){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;(parent||scene).add(m);return m;}
function pivot(x,y,z,parent){const g=new THREE.Group();g.position.set(x,y,z);(parent||scene).add(g);return g;}

/* o: {id, label(o) -> text for tooltip/chip, chip, meshes, apply(k), tick(dt), onClick} */
function iaAdd(o){o.k=o.k??0;o.t=o.t??0;o.speed=o.speed||2.2;IA.push(o);iaById[o.id]=o;
  (o.meshes||[]).forEach(m=>m.traverse(c=>{c.userData.ia=o;}));if(o.apply)o.apply(ease(o.k));return o;}
function iaToggle(id){const o=iaById[id];if(!o)return;if(o.onClick)o.onClick();else o.t=o.t?0:1;iaChipsRender();iaShowTip(null);}

function buildInteractive(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x0d1412);
  if(iaRefs.env){iaRefs.env.rt.dispose();iaRefs.env.tex&&iaRefs.env.tex.dispose();}
  IA=[];iaById={};iaRefs={};lim=null;panoMat=null;setSpots([]);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;
  const H=2.9,X0=-3.5,X1=3.5,Z0=-3,Z1=3;
  const wallM=M(0xe9e4da,.92,{map:noiseTex('#ffffff',.03,2)}),trimM=M(0xf3f0ea,.5),woodD=M(0x4a3426,.55),woodM=M(0x7a5a40,.6),
        metal=M(0xc9a35a,.3,{metalness:.85}),blackM=M(0x111214,.35),fabric=M(0x8b8f88,.95,{map:noiseTex('#ffffff',.08,1)}),
        green=M(0x1f4a40,.95,{map:noiseTex('#ffffff',.06,1)}),white=M(0xf6f4ef,.9,{map:noiseTex('#ffffff',.04,1)});

  /* floor & ceiling */
  const ft=plankTex('#6a4a33');ft.repeat.set(3.5,3);if('encoding' in ft)ft.encoding=THREE.sRGBEncoding;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(7,6),new THREE.MeshPhysicalMaterial({map:ft,roughness:.42,clearcoat:.5,clearcoatRoughness:.22}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.userData.floor='room';scene.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(7,6),M(0xf7f6f2,1));ceil.rotation.x=Math.PI/2;ceil.position.y=H;ceil.castShadow=true;scene.add(ceil);
  /* walls (boxes so openings are easy) */
  const W=(w,h,d,x,y,z,m=wallM)=>B(w,h,d,m,x,y,z);
  W(7,H,.1,0,H/2,Z0-.05);W(7,H,.1,0,H/2,Z1+.05);
  W(.1,H,2,X0-.05,H/2,-2);W(.1,H,3.1,X0-.05,H/2,1.45);W(.1,.8,.9,X0-.05,2.5,-.55); // left wall with bathroom opening z -1..-0.1
  W(.1,.25,6,X1+.05,.125,0);W(.1,.25,6,X1+.05,H-.125,0);W(.1,H,.6,X1+.05,H/2,-2.7);W(.1,H,1.6,X1+.05,H/2,2.2); // window wall, opening z -2.4..1.4
  /* skirting */
  [[7,.1,.02,0,.05,Z0+.01],[7,.1,.02,0,.05,Z1-.01],[.02,.1,6,X0+.01,.05,0]].forEach(a=>B(a[0],a[1],a[2],trimM,a[3],a[4],a[5]));
  /* accent wall behind bed */
  const sl=slatTex('#1f4a40');sl.wrapS=THREE.RepeatWrapping;sl.repeat.set(6,1);
  const acc=new THREE.Mesh(new THREE.PlaneGeometry(3.4,H),M(0xffffff,.9,{map:sl}));acc.position.set(-.6,H/2,Z0+.005);acc.receiveShadow=true;scene.add(acc);

  /* window: view far away for parallax, glass, frames */
  const viewDay=photoTex(base+'view_day.jpg'),viewNight=photoTex(base+'view_night.jpg');
  const viewMat=new THREE.MeshBasicMaterial({map:viewDay,toneMapped:false});
  const view=new THREE.Mesh(new THREE.PlaneGeometry(16,9),viewMat);view.position.set(X1+6,1.9,-.5);view.rotation.y=-Math.PI/2;scene.add(view);
  iaRefs.view={mat:viewMat,day:viewDay,night:viewNight};
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(3.8,2.4),new THREE.MeshStandardMaterial({color:0xbfd6e0,transparent:true,opacity:.08,roughness:.05,metalness:.2}));
  glass.position.set(X1+.02,1.45,-.5);glass.rotation.y=-Math.PI/2;glass.visible=false;scene.add(glass);
  const fr=M(0x2b2b2b,.4,{metalness:.5});
  [-2.4,-1.135,.135,1.4].forEach(z=>B(.07,2.4,.06,fr,X1+.02,1.45,z));B(.07,.06,3.86,fr,X1+.02,2.65,-.5);B(.07,.06,3.86,fr,X1+.02,.25,-.5);
  B(.3,.04,3.9,M(0xf2efe8,.4),X1-.1,.26,-.5); // sill
  /* sun through the window */
  const sun=new THREE.DirectionalLight(0xfff1dc,1.25);sun.position.set(9,6,-1.5);sun.target.position.set(-1,0,-.5);scene.add(sun.target);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=3;const sc=sun.shadow.camera;sc.left=-5;sc.right=5;sc.top=5;sc.bottom=-5;sc.near=1;sc.far=25;sun.shadow.bias=-.0008;scene.add(sun);
  const skyFill=new THREE.PointLight(0xcfe3ff,.55,9,2);skyFill.position.set(X1-.4,1.6,-.5);scene.add(skyFill);
  const hemi=new THREE.HemisphereLight(0xfffaf0,0x5a4434,.3);scene.add(hemi);
  iaRefs.night={sun,skyFill,hemi};

  /* ceiling lights + wall switch */
  const downM=M(0xffffff,.4,{emissive:0xfff2dc,emissiveIntensity:1});
  const downs=[[-1.6,-1.2],[.6,-1.2],[-1.6,1.4],[1.8,1.4]].map(([x,z])=>{const d=C(.09,.09,.02,downM,x,H-.01,z);return d;});
  const ceilL=[new THREE.PointLight(0xffe7c8,.55,8,2),new THREE.PointLight(0xffe7c8,.5,8,2)];ceilL[0].position.set(-.8,H-.3,-1);ceilL[1].position.set(1,H-.3,1.4);ceilL.forEach(l=>scene.add(l));
  const sw=B(.02,.12,.08,M(0xf4f4f2,.4),X0+.01,1.1,1.55);const swKey=B(.02,.06,.04,M(0xe0e0dd,.4),X0+.025,1.1,1.55);
  iaAdd({id:'ceiling',t:1,k:1,chip:'Верхний свет',meshes:[sw,swKey,...downs],label:o=>o.t===1?'Приглушить свет':o.t>0?'Выключить верхний свет':'Включить верхний свет',
    onClick(){this.t=this.t===1?.35:this.t>0?0:1;},
    apply:k=>{downM.emissiveIntensity=k;ceilL.forEach(l=>l.intensity=.55*k);swKey.rotation.z=k?.25:-.25;}});

  /* bed */
  const bedG=pivot(-.6,0,Z0+1.15);
  B(2.15,.34,2.2,woodD,0,.17,0,bedG);B(2.05,.26,2.1,white,0,.47,.02,bedG);
  B(2.12,.06,.75,green,0,.62,.62,bedG);B(2.4,1.25,.12,M(0x2d3a35,.95,{map:noiseTex('#ffffff',.06,1)}),0,.85,-1.1,bedG);
  [-.5,.5].forEach(x=>{const p=B(.85,.2,.45,white,x,.68,-.75,bedG);p.rotation.x=-.3;const q=B(.6,.18,.12,green,x,.7,-.45,bedG);q.rotation.x=-.2;});
  /* painting */
  const art=new THREE.Mesh(new THREE.PlaneGeometry(1.4,.9),new THREE.MeshStandardMaterial({map:artTex(150),roughness:.8}));art.position.set(-.6,2.05,Z0+.03);scene.add(art);
  B(1.46,.96,.02,M(0xc9a35a,.35,{metalness:.7}),-.6,2.05,Z0+.015);
  /* nightstands + lamps */
  const lampM=M(0xfff3dc,.6,{emissive:0xffcf8a,emissiveIntensity:0});const lamps=[];
  [-2.1,.9].forEach(x=>{B(.5,.5,.42,woodD,x,.25,Z0+.3);C(.03,.05,.32,metal,x,.66,Z0+.3);const sh_=C(.15,.19,.24,lampM,x,.92,Z0+.3);sh_.castShadow=false;
    const l=new THREE.PointLight(0xffc27a,0,4,2);l.position.set(x,.95,Z0+.45);scene.add(l);lamps.push(l,sh_);});
  iaAdd({id:'lamps',chip:'Прикроватные лампы',meshes:lamps.filter(x=>x.isMesh),label:o=>o.t?'Выключить лампы у кровати':'Включить лампы у кровати',
    apply:k=>{lampM.emissiveIntensity=1.4*k;lamps.filter(x=>x.isLight).forEach(l=>l.intensity=.9*k);}});
  /* rug */
  const rug=new THREE.Mesh(new THREE.PlaneGeometry(3.2,2.4),M(0xcbbfae,1,{map:noiseTex('#ffffff',.12,2)}));rug.rotation.x=-Math.PI/2;rug.position.set(-.6,.006,-.6);rug.receiveShadow=true;scene.add(rug);

  /* curtains */
  const curM=new THREE.MeshStandardMaterial({color:0xcfc4b2,roughness:.95,side:THREE.DoubleSide,map:noiseTex('#ffffff',.06,1)});
  const mkCur=(dir)=>{const g=new THREE.PlaneGeometry(1,2.7,60,1);const pa=g.attributes.position;
    for(let i=0;i<pa.count;i++){const x=pa.getX(i)+.5;pa.setX(i,dir>0?x:-x);pa.setZ(i,.07*Math.sin(x*Math.PI*11));}
    g.computeVertexNormals();const m=new THREE.Mesh(g,curM);m.castShadow=true;m.receiveShadow=true;m.rotation.y=-Math.PI/2;return m;};
  const curL=mkCur(1),curR=mkCur(-1);curL.position.set(X1-.18,1.45,-2.55);curR.position.set(X1-.18,1.45,1.55);scene.add(curL,curR);
  C(.015,.015,4.4,metal,X1-.18,2.82,-.5).rotation.x=Math.PI/2;
  iaAdd({id:'curtains',t:1,k:1,chip:'Шторы',meshes:[curL,curR,glass],speed:1.1,label:o=>o.t?'Задёрнуть шторы':'Открыть шторы',
    apply:k=>{const w=2.02-1.62*k;curL.scale.x=w;curR.scale.x=w;}});

  /* TV + console + minibar + coffee */
  const tvBody=B(1.5,.88,.05,blackM,-.6,1.5,Z1-.06);
  const tvCanvas=document.createElement('canvas');tvCanvas.width=640;tvCanvas.height=360;const tvTex=new THREE.CanvasTexture(tvCanvas);if('encoding' in tvTex)tvTex.encoding=THREE.sRGBEncoding;
  const tvMat=new THREE.MeshBasicMaterial({map:tvTex,color:0x000000,toneMapped:false});
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(1.44,.81),tvMat);screen.position.set(-.6,1.5,Z1-.09);screen.rotation.y=Math.PI;scene.add(screen);
  const tvLight=new THREE.PointLight(0x8fb4ff,0,5,2);tvLight.position.set(-.6,1.5,Z1-.7);scene.add(tvLight);
  let tvT=0;channel=0;
  iaAdd({id:'tv',chip:'Телевизор',meshes:[tvBody,screen],speed:4,
    label:o=>!o.t?'Включить телевизор':channel===1?'Канал «Природа»':channel===2?'Видео из интернета':'Выключить телевизор',
    onClick(){if(!this.t){this.t=1;channel=1;}else if(channel===1){channel=2;}else if(channel===2){channel=3;tvPlay(tvSrc||TV_DEMO);}else{this.t=0;channel=0;tvStop();}},
    apply:k=>{tvMat.color.setScalar(k);tvLight.intensity=.6*k;},
    tick(dt){if(this.k<.01)return;tvT+=dt;
      if(channel===3){if(tvVidTex){tvMat.map=tvVidTex;tvLight.intensity=.45+.25*Math.sin(tvT*7)*Math.sin(tvT*2.3);}else{tvMat.map=tvTex;drawTV(tvCanvas.getContext('2d'),3,tvT);tvTex.needsUpdate=true;}}
      else{tvMat.map=tvTex;drawTV(tvCanvas.getContext('2d'),channel,tvT);tvTex.needsUpdate=true;}}});
  iaRefs.tv={screen,mat:tvMat,tex:tvTex};
  B(1.64,.5,.46,woodD,-.88,.25,Z1-.25);B(.02,.5,.46,woodD,.49,.25,Z1-.25);B(2.24,.03,.5,M(0x2a1e16,.4),-.6,.515,Z1-.25);
  // minibar inside console (right part): cavity + door
  const inner=M(0xf2f2f0,.6,{emissive:0xdfefff,emissiveIntensity:0});
  B(.52,.42,.02,inner,.22,.25,Z1-.02);B(.02,.42,.42,inner,-.04,.25,Z1-.24);B(.52,.02,.42,inner,.22,.06,Z1-.24);
  const glassG=M(0x2f6b45,.15,{transparent:true,opacity:.85}),water=M(0xcfe6f2,.1,{transparent:true,opacity:.6}),juice=M(0xe08a2a,.3);
  [[0,glassG],[.12,water],[.24,juice],[.36,glassG]].forEach(([dx,m])=>{C(.035,.035,.22,m,.04+dx,.18,Z1-.25,undefined,12);C(.015,.02,.05,m,.04+dx,.32,Z1-.25,undefined,10);});
  const mbLight=new THREE.PointLight(0xdfefff,0,1.6,2);mbLight.position.set(.22,.3,Z1-.5);scene.add(mbLight);
  const mbDoor=pivot(.48,.25,Z1-.475);const door1=B(.52,.44,.03,woodD,-.26,0,0,mbDoor);B(.025,.12,.02,metal,-.48,0,-.025,mbDoor);
  iaAdd({id:'minibar',chip:'Минибар',meshes:[door1],label:o=>o.t?'Закрыть минибар':'Открыть минибар',
    apply:k=>{mbDoor.rotation.y=-1.9*k;inner.emissiveIntensity=.6*k;mbLight.intensity=.8*k;}});
  // coffee machine
  const cm=pivot(-1.45,.53,Z1-.28);B(.22,.3,.28,blackM,0,.15,0,cm);B(.2,.04,.06,M(0x333333,.3,{metalness:.6}),0,.24,-.14,cm);
  const btn=C(.02,.02,.01,M(0x7ec3ff,.3,{emissive:0x3a8fd6,emissiveIntensity:.4}),.06,.25,-.143,cm,12);btn.rotation.x=Math.PI/2;
  const cup=C(.035,.03,.07,white,0,.035,-.08,cm,16);
  const steam=[];const stM=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false});
  for(let i=0;i<10;i++){const s=new THREE.Mesh(new THREE.SphereGeometry(.018,8,6),stM.clone());cm.add(s);steam.push(s);}
  iaAdd({id:'coffee',chip:'Кофемашина',meshes:[cm],speed:.25,label:o=>o.t?'Кофе готовится…':'Сварить кофе',
    onClick(){if(this.t)return;this.t=1;this.k=0;setTimeout(()=>{this.t=0;this.k=0;iaChipsRender();},4200);},
    apply:k=>{btn.material.emissiveIntensity=k>0&&k<1?1.5:.4;},
    tick(){const on=this.t;steam.forEach((s,i)=>{const ph=(performance.now()/1000*.6+i/10)%1;s.position.set(Math.sin(ph*9+i)*.02,.08+ph*.35,-.08);s.scale.setScalar(1+ph*2.5);s.material.opacity=on?(1-ph)*.35:Math.max(0,s.material.opacity-.01);});}});

  /* sofa lounge + floor lamp */
  const sofa=pivot(1.95,0,Z1-.5);B(2.1,.42,.85,fabric,0,.21,0,sofa);B(2.1,.5,.2,fabric,0,.6,.33,sofa);B(.18,.55,.85,fabric,-1.05,.3,0,sofa);B(.18,.55,.85,fabric,1.05,.3,0,sofa);
  [-.5,.5].forEach(x=>{const c=B(.45,.4,.14,green,x,.6,.18,sofa);c.rotation.x=-.25;});
  B(1.1,.06,.6,woodM,1.95,.4,Z1-1.55);[[-.5,-.25],[.5,-.25],[-.5,.25],[.5,.25]].forEach(([dx,dz])=>C(.02,.02,.4,metal,1.95+dx,.2,Z1-1.55+dz,undefined,8));
  B(.25,.03,.18,M(0xd9cbb4,.8),1.8,.445,Z1-1.5);C(.05,.04,.12,M(0xf0f0ee,.4),2.2,.49,Z1-1.6);
  const rug2=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.7),M(0x9c8f7c,1,{map:noiseTex('#ffffff',.14,2)}));rug2.rotation.x=-Math.PI/2;rug2.position.set(1.95,.007,Z1-1.4);rug2.receiveShadow=true;scene.add(rug2);
  const flM=M(0xfff3dc,.6,{emissive:0xffcf8a,emissiveIntensity:0});
  C(.18,.18,.03,blackM,3.25,.015,Z1-.3);C(.012,.012,1.55,blackM,3.25,.8,Z1-.3,undefined,8);const flShade=C(.16,.24,.32,flM,3.25,1.6,Z1-.3);flShade.castShadow=false;
  const flL=new THREE.PointLight(0xffc27a,0,5,2);flL.position.set(3.2,1.5,Z1-.45);scene.add(flL);
  iaAdd({id:'floorlamp',chip:'Торшер',meshes:[flShade],label:o=>o.t?'Выключить торшер':'Включить торшер',apply:k=>{flM.emissiveIntensity=1.3*k;flL.intensity=1*k;}});

  /* plants */
  const leafM=M(0x356b45,.8),potM=M(0xdcd7cd,.6);
  [[X1-.35,Z0+.35,1.1]].forEach(([x,z,s])=>{C(.2*s,.15*s,.4*s,potM,x,.2*s,z);for(let i=0;i<9;i++){const l=new THREE.Mesh(new THREE.SphereGeometry(.16*s,10,8),leafM);l.scale.set(1,.45,.6);l.position.set(x+Math.sin(i*2.3)*.14*s,.5*s+i*.07*s,z+Math.cos(i*2.3)*.14*s);l.rotation.set(i,.5*i,0);l.castShadow=true;scene.add(l);}});

  /* air conditioner */
  const acG=pivot(X0+.13,2.5,-2.1);B(.24,.3,1,M(0xf7f7f5,.4),0,0,0,acG);
  const flap=pivot(.12,-.13,0,acG);B(.02,.06,.94,M(0xececea,.4),0,-.03,0,flap);
  const acDispC=document.createElement('canvas');acDispC.width=128;acDispC.height=64;const acTex=new THREE.CanvasTexture(acDispC);
  const acDisp=new THREE.Mesh(new THREE.PlaneGeometry(.14,.07),new THREE.MeshBasicMaterial({map:acTex,toneMapped:false}));acDisp.position.set(.122,.05,.32);acDisp.rotation.y=Math.PI/2;acG.add(acDisp);
  const air=[];const airM=new THREE.MeshBasicMaterial({color:0xd8f0ff,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
  for(let i=0;i<14;i++){const a=new THREE.Mesh(new THREE.PlaneGeometry(.5,.01),airM.clone());a.rotation.y=Math.PI/2;acG.add(a);air.push(a);}
  let acTemp=22;const drawAC=on=>{const g=acDispC.getContext('2d');g.fillStyle='#e9ecea';g.fillRect(0,0,128,64);if(on){g.fillStyle='#2b9be0';g.font='bold 40px sans-serif';g.textAlign='center';g.fillText(acTemp+'°',64,48);}acTex.needsUpdate=true;};drawAC(false);
  iaAdd({id:'ac',chip:'Кондиционер',meshes:[acG],speed:1.4,
    label:o=>!o.t?'Включить кондиционер':acTemp>20?`${acTemp} °C, сделать прохладнее`:'Выключить кондиционер',
    onClick(){if(!this.t){this.t=1;acTemp=22;}else if(acTemp>20){acTemp-=2;}else{this.t=0;}drawAC(this.t);},
    apply:k=>{flap.rotation.z=-.9*k;},
    tick(){const on=this.t;air.forEach((a,i)=>{const ph=(performance.now()/1000*.5+i/14)%1;a.position.set(.2+ph*.9,-.2-ph*.7,-.42+(i%7)*.14);a.material.opacity=on?Math.sin(ph*Math.PI)*.35:Math.max(0,a.material.opacity-.02);});}});

  /* wardrobe with robe and safe */
  const wr=M(0xe8e2d6,.55);
  B(.62,2.4,.04,wr,X0+.31,1.2,.2);B(.62,2.4,.04,wr,X0+.31,1.2,1.5);B(.62,.04,1.3,wr,X0+.31,2.4,.85);B(.62,.04,1.3,wr,X0+.31,.02,.85);B(.02,2.4,1.3,M(0xd9d2c4,.7),X0+.01,1.2,.85);
  B(.62,.03,1.26,wr,X0+.31,.55,.85);C(.012,.012,1.26,metal,X0+.35,1.95,.85).rotation.x=Math.PI/2;
  const robe=B(.1,1.0,.45,white,X0+.35,1.42,.6);B(.04,.04,.4,M(0x999999,.4,{metalness:.6}),X0+.35,1.93,.6);
  [[1.0,0x8a6e57],[1.15,0x3f5560],[1.3,0xb9a88f]].forEach(([z,c])=>{B(.3,.75,.03,M(c,.9),X0+.35,1.55,z);});
  const safe=B(.4,.32,.4,M(0x3a3d40,.4,{metalness:.5}),X0+.3,.74,1.15);
  const safeDoor=pivot(X0+.505,.74,.95);const sd=B(.02,.3,.38,M(0x2c2f31,.35,{metalness:.6}),0,0,.19,safeDoor);const kp=B(.01,.06,.08,M(0x7ec3ff,.3,{emissive:0x2f80c8,emissiveIntensity:.8}),.012,.05,.25,safeDoor);
  const wdL=pivot(X0+.64,1.2,.2),wdR=pivot(X0+.64,1.2,1.5);
  const dl=B(.03,2.36,.65,wr,0,0,.325,wdL),dr=B(.03,2.36,.65,wr,0,0,-.325,wdR);B(.03,.3,.02,metal,.03,0,.6,wdL);B(.03,.3,.02,metal,.03,0,-.6,wdR);
  iaAdd({id:'wardrobe',chip:'Шкаф',meshes:[dl,dr],speed:1.5,label:o=>o.t?'Закрыть шкаф':'Открыть шкаф: халат, сейф',
    apply:k=>{wdL.rotation.y=1.7*k;wdR.rotation.y=-1.7*k;}});
  iaAdd({id:'safe',meshes:[safe,sd,kp],speed:1.6,label:o=>o.t?'Закрыть сейф':'Открыть сейф',apply:k=>{safeDoor.rotation.y=1.6*k;kp.material.emissive.setHex(k>.5?0x3bd16f:0x2f80c8);}});

  /* entrance door with do-not-disturb sign */
  B(.06,2.12,.95,M(0x5b4130,.5),X0+.02,1.06,2.25);C(.02,.02,.14,metal,X0+.09,1.0,1.9).rotation.x=Math.PI/2;
  const dnd=new THREE.Mesh(new THREE.PlaneGeometry(.16,.32),new THREE.MeshStandardMaterial({map:cTex(128,256,(g)=>{g.fillStyle='#b23b2e';g.fillRect(0,0,128,256);g.fillStyle='#fff';g.font='bold 22px sans-serif';g.textAlign='center';['НЕ','БЕСПО-','КОИТЬ'].forEach((t,i)=>g.fillText(t,64,110+i*30));g.beginPath();g.arc(64,40,18,0,7);g.lineWidth=4;g.strokeStyle='#fff';g.stroke();}),roughness:.7}));
  dnd.position.set(X0+.1,.82,1.9);dnd.rotation.y=Math.PI/2;scene.add(dnd);
  const handleZone=B(.08,.3,.3,new THREE.MeshBasicMaterial({visible:false}),X0+.1,.95,1.9);
  iaAdd({id:'dnd',chip:'Табличка «Не беспокоить»',meshes:[handleZone,dnd],speed:5,label:o=>o.t?'Снять табличку «Не беспокоить»':'Повесить «Не беспокоить»',apply:k=>{dnd.scale.setScalar(Math.max(.001,k));dnd.visible=k>.02;}});

  /* bathroom */
  const bx0=-6.2,bz0=-2.2,bz1=1.0,bxW=X0-bx0;const tile=tileTex('#ece8e1','rgba(170,165,155,.6)',6);tile.wrapS=tile.wrapT=THREE.RepeatWrapping;tile.repeat.set(2,1.2);
  const tileM=M(0xffffff,.35,{map:tile}),tileG=M(0x274d43,.4,{map:tileTex('#2a5246','rgba(10,30,25,.6)',8)});
  const bf=new THREE.Mesh(new THREE.PlaneGeometry(bxW,bz1-bz0),M(0xffffff,.3,{map:tileTex('#d9d4cb','rgba(140,135,125,.7)',5)}));bf.rotation.x=-Math.PI/2;bf.position.set((bx0+X0)/2,.001,(bz0+bz1)/2);bf.receiveShadow=true;bf.userData.floor='bath';scene.add(bf);
  const bc=bf.clone();bc.material=M(0xf4f4f2,1);bc.rotation.x=Math.PI/2;bc.position.y=H;bc.userData={};scene.add(bc);
  W(.1,H,bz1-bz0,bx0-.05,H/2,(bz0+bz1)/2,tileG);W(bxW,H,.1,(bx0+X0)/2,H/2,bz0-.05,tileM);W(bxW,H,.1,(bx0+X0)/2,H/2,bz1+.05,tileM);
  // bathroom-side faces of the left wall
  W(.02,H,1.2,X0-.11,H/2,-1.6,tileM);W(.02,H,1.1,X0-.11,H/2,.45,tileM);
  // tub with water
  const tub=pivot(bx0+.45,0,-1.2);B(.8,.55,1.7,M(0xfbfbfa,.2),0,.275,0,tub);B(.66,.05,1.56,M(0xe6eef0,.2),0,.53,0,tub);
  const waterM=new THREE.MeshStandardMaterial({color:0x8fc6d6,roughness:.05,metalness:.1,transparent:true,opacity:.75});
  const waterP=new THREE.Mesh(new THREE.PlaneGeometry(.64,1.54),waterM);waterP.rotation.x=-Math.PI/2;waterP.position.set(0,.2,0);tub.add(waterP);
  const tap=pivot(bx0+.1,.75,-1.85);C(.015,.015,.25,metal,0,0,0,tap,10);const spout=B(.18,.03,.03,metal,.09,.12,0,tap);
  const bsteam=[];for(let i=0;i<14;i++){const s=new THREE.Mesh(new THREE.SphereGeometry(.05,8,6),stM.clone());scene.add(s);bsteam.push(s);}
  iaAdd({id:'bath',chip:'Набрать ванну',meshes:[tub,tap],speed:.2,label:o=>o.t?'Спустить воду':'Набрать ванну',
    apply:k=>{waterP.position.y=.08+.4*k;waterP.visible=k>.02;},
    tick(){const on=this.k>.3;bsteam.forEach((s,i)=>{const ph=(performance.now()/1000*.25+i/14)%1;s.position.set(bx0+.45+Math.sin(i*1.7)*.25,.55+ph*1.1,-1.2+Math.cos(i*2.3)*.6);s.scale.setScalar(1+ph*2);s.material.opacity=on?(1-ph)*.12*this.k:Math.max(0,s.material.opacity-.005);});}});
  // vanity + mirror
  B(1.2,.08,.5,M(0x3a2a20,.4),-4.85,.86,bz1-.27);B(1.2,.7,.48,woodD,-4.85,.45,bz1-.27);C(.2,.16,.12,M(0xfbfbfa,.15),-4.85,.95,bz1-.3);
  C(.012,.012,.2,metal,-4.85,1.0,bz1-.08,undefined,8);
  const mirror=new THREE.Mesh(new THREE.PlaneGeometry(1.1,.8),new THREE.MeshStandardMaterial({color:0xcfd9dc,roughness:.05,metalness:.95,emissive:0x8a979b,emissiveIntensity:.15}));mirror.position.set(-4.85,1.6,bz1-.01);mirror.rotation.y=Math.PI;scene.add(mirror);
  const mirrorGlowM=M(0xffffff,.4,{emissive:0xfff0d8,emissiveIntensity:1});B(1.14,.03,.02,mirrorGlowM,-4.85,2.02,bz1-.01);
  // toilet + towels + plant
  B(.38,.4,.5,M(0xfbfbfa,.2),bx0+.35,.2,.6);B(.4,.5,.15,M(0xfbfbfa,.2),bx0+.12,.6,.6);
  B(.04,.5,.4,white,-3.75,1.25,bz1-.08);B(.04,.5,.4,M(0x6f8f83,.9),-3.75,1.25,bz1-.55);
  const bathL=new THREE.PointLight(0xfff0dc,0,6,2);bathL.position.set(-4.9,2.5,-.6);scene.add(bathL);
  // bathroom door on hinge
  const bd=pivot(X0-.05,1.04,-1.0);const bdoor=B(.05,2.08,.9,M(0x6b4f3a,.5),0,0,.45,bd);B(.07,.03,.14,metal,.05,-.05,.78,bd);
  iaAdd({id:'bathdoor',chip:'Дверь в ванную',meshes:[bdoor],speed:1.3,label:o=>o.t?'Закрыть дверь в ванную':'Открыть дверь в ванную',
    apply:k=>{bd.rotation.y=-1.75*k;bathL.intensity=.9*Math.min(1,k*2);mirrorGlowM.emissiveIntensity=Math.min(1,k*2);}});


  /* ---- v2: more things to touch ---- */
  // window: two fixed panes + a sash that swings into the room
  const paneM=new THREE.MeshPhysicalMaterial({color:0xdfeef2,transparent:true,opacity:.12,roughness:.02,metalness:0,clearcoat:1,clearcoatRoughness:.05,depthWrite:false});
  const panes=[-1.7675,.7675].map(z=>{const p=new THREE.Mesh(new THREE.PlaneGeometry(1.265,2.34),paneM);p.position.set(X1+.02,1.45,z);p.rotation.y=-Math.PI/2;scene.add(p);return p;});
  const sash=pivot(X1+.0,1.45,.135);const sf=M(0x2b2b2b,.4,{metalness:.5});
  B(.05,2.34,.05,sf,0,0,-.03,sash);B(.05,2.34,.05,sf,0,0,-1.24,sash);B(.05,.05,1.27,sf,0,1.15,-.635,sash);B(.05,.05,1.27,sf,0,-1.15,-.635,sash);
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(1.2,2.26),paneM);sg.rotation.y=-Math.PI/2;sg.position.set(0,0,-.635);sash.add(sg);
  const handle=B(.06,.16,.03,metal,-.04,0,-1.18,sash);
  iaAdd({id:'window',chip:'Окно',meshes:[...panes,sg,handle],speed:.9,label:o=>o.t?'Закрыть окно':'Открыть окно: свежий воздух и птицы',
    apply:k=>{sash.rotation.y=1.15*k;},
    onClick(){this.t=this.t?0:1;this.t?sndStreet(true):sndStreet(false);},
    tick(){const t=performance.now()/1000,k=this.k;curL.rotation.x=.05*k*Math.sin(t*1.6);curR.rotation.x=.05*k*Math.sin(t*1.3+1);curL.position.x=X1-.18-.06*k*(1+Math.sin(t*1.1));curR.position.x=X1-.18-.06*k*(1+Math.sin(t*.9+2));if(sndS)sndS.g.gain.value=.5*k;}});

  // sun beams + dust in the air (visible when curtains are open and it's day)
  const beamTex=cTex(64,256,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(255,240,215,.0)');gr.addColorStop(.15,'rgba(255,240,215,.55)');gr.addColorStop(1,'rgba(255,240,215,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);});
  const beamM=new THREE.MeshBasicMaterial({map:beamTex,transparent:true,opacity:.0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  const beams=new THREE.Group();scene.add(beams);
  for(let i=0;i<9;i++){const z=-2.35+i*.47;const g=new THREE.BufferGeometry();
    const v=[X1,2.6,z, X1,.3,z, -.9,0,z+.44, 3.05,0,z+.04];
    g.setAttribute('position',new THREE.Float32BufferAttribute([v[0],v[1],v[2],v[3],v[4],v[5],v[6],v[7],v[8], v[3],v[4],v[5],v[9],v[10],v[11],v[6],v[7],v[8]],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,0,1,1,0, 0,1,1,1,1,0],2));
    beams.add(new THREE.Mesh(g,beamM));}
  const dustN=260,dustP=new Float32Array(dustN*3);for(let i=0;i<dustN;i++){dustP[i*3]=-.5+Math.random()*3.9;dustP[i*3+1]=Math.random()*2.6;dustP[i*3+2]=-2.4+Math.random()*3.8;}
  const dustG=new THREE.BufferGeometry();dustG.setAttribute('position',new THREE.BufferAttribute(dustP,3));
  const dustM=new THREE.PointsMaterial({color:0xfff2d8,size:.007,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  const dust=new THREE.Points(dustG,dustM);scene.add(dust);
  iaAdd({id:'sunfx',meshes:[],tick(dt){const c=iaById.curtains?ease(iaById.curtains.k):1,n=iaById.night?ease(iaById.night.k):0,a=c*(1-n);
    beamM.opacity=.16*a;dustM.opacity=.4*a;const t=performance.now()/1000;
    for(let i=0;i<dustN;i++){dustP[i*3+1]+=Math.sin(t*.4+i)*.0006-.0002;dustP[i*3]+=Math.cos(t*.3+i*1.7)*.0005;if(dustP[i*3+1]<0)dustP[i*3+1]=2.6;}
    dustG.attributes.position.needsUpdate=true;}});

  // bed turndown: duvet folds back, chocolates on the pillows, slippers by the bed
  const duvM=M(0xfbfaf6,.95,{map:noiseTex('#ffffff',.05,1)});
  const duv=B(2.08,.06,1.5,duvM,0,.63,.3,bedG);const fold=B(2.08,.1,.32,duvM,0,.68,-.45,bedG);fold.scale.set(1,.001,1);fold.visible=false;
  const choc=[-.5,.5].map(x=>{const c=B(.09,.02,.06,M(0x4a2a18,.4,{map:noiseTex('#ffffff',.04,1)}),x,.8,-.55,bedG);c.scale.setScalar(.001);return c;});
  const slip=[-.18,.08].map(dx=>{const s=B(.11,.05,.28,white,.95+dx,.025,.85,bedG);s.scale.setScalar(.001);return s;});
  iaAdd({id:'turndown',chip:'Подготовить кровать',meshes:[duv,fold,...choc],speed:.9,label:o=>o.t?'Заправить кровать':'Разобрать кровать ко сну',
    apply:k=>{duv.scale.z=1-.42*k;duv.position.z=.3+.315*k;fold.visible=k>.02;fold.scale.y=Math.max(.001,k);fold.position.z=-.45+.4*k;
      choc.forEach(c=>c.scale.setScalar(Math.max(.001,k)));slip.forEach(s=>s.scale.setScalar(Math.max(.001,k)));}});

  // speaker with music
  const spk=pivot(.95,.56,Z1-.3);const spkB=C(.07,.07,.2,M(0x2a2c2e,.6,{map:noiseTex('#ffffff',.1,1)}),0,.1,0,spk,24);
  const ringM=M(0xffffff,.4,{emissive:0xffb35c,emissiveIntensity:0});const ring=new THREE.Mesh(new THREE.TorusGeometry(.055,.006,8,32),ringM);ring.rotation.x=Math.PI/2;ring.position.y=.205;spk.add(ring);
  iaAdd({id:'music',chip:'Музыка',meshes:[spkB,ring],speed:3,label:o=>o.t?'Выключить музыку':'Включить спокойную музыку',
    onClick(){this.t=this.t?0:1;sndMusic(!!this.t);},
    tick(){const t=performance.now()/1000;ringM.emissiveIntensity=this.k*(.6+.5*Math.abs(Math.sin(t*3.2)));spk.scale.y=1+.015*this.k*Math.sin(t*12.6);}});

  // room service: knock, then a breakfast tray appears on the coffee table
  const tray=pivot(1.95,.43,Z1-1.55);B(.7,.02,.42,M(0x2a1e16,.35),0,.01,0,tray);
  const porc=M(0xfbfbfa,.15);C(.045,.035,.07,porc,-.2,.055,-.08,tray,20);C(.045,.035,.07,porc,-.05,.055,-.1,tray,20);
  const pot=new THREE.Mesh(new THREE.SphereGeometry(.07,20,14),porc);pot.scale.set(1,.85,1);pot.position.set(.18,.08,-.05);pot.castShadow=true;tray.add(pot);C(.012,.008,.08,porc,.26,.1,-.05,tray,8).rotation.z=-.9;
  const cro=new THREE.Mesh(new THREE.TorusGeometry(.05,.025,10,20,Math.PI*1.3),M(0xc98a3c,.6));cro.rotation.x=-Math.PI/2;cro.position.set(-.12,.04,.1);cro.castShadow=true;tray.add(cro);
  C(.1,.1,.012,porc,.12,.03,.12,tray,24);const berries=new THREE.Mesh(new THREE.SphereGeometry(.018,8,6),M(0xa3142b,.3));berries.position.set(.12,.05,.12);tray.add(berries);
  tray.scale.setScalar(.001);tray.visible=false;
  iaAdd({id:'roomservice',chip:'Завтрак в номер',meshes:[tray],speed:1.2,label:o=>o.t?'Убрать поднос':'Заказать завтрак в номер',
    onClick(){if(this.t){this.t=0;return;}sndKnock();setTimeout(()=>{if(iaById.roomservice===this){this.t=1;iaChipsRender();}},1300);},
    apply:k=>{tray.visible=k>.01;tray.scale.setScalar(Math.max(.001,k));tray.position.y=.43+(1-k)*.25;}});

  /* night outside */
  iaAdd({id:'night',chip:'Ночь за окном',meshes:[],speed:.8,label:o=>o.t?'Сделать день':'Сделать ночь',
    apply:k=>{const r=iaRefs;r.view.mat.map=k>.5?r.view.night:r.view.day;r.view.mat.color.setScalar(k>.5?.4+.6*(k-.5)*2:1-.6*k*2);
      r.night.sun.intensity=1.25*(1-k);r.night.skyFill.intensity=.55*(1-k)+.1*k;r.night.hemi.intensity=.3*(1-k)+.1*k;}});

  /* floor ring for walking */
  iaRing=new THREE.Mesh(new THREE.RingGeometry(.16,.2,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.7,depthWrite:false}));iaRing.rotation.x=-Math.PI/2;iaRing.visible=false;scene.add(iaRing);

  camera.position.set(-2.6,1.6,2.3);iaLookAt(1.2,1.1,-1.4);fov=72;
  const sc0=scene;setTimeout(()=>{if(scene!==sc0||!renderer)return;try{
    const rt=new THREE.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
    const cc=new THREE.CubeCamera(.05,60,rt);cc.position.set(-.3,1.45,0);scene.add(cc);
    const hid=[iaRing,dust,beams];hid.forEach(h=>h&&(h.userData.v=h.visible,h.visible=false));cc.update(renderer,scene);hid.forEach(h=>h&&(h.visible=h.userData.v));scene.remove(cc);
    const pm=new THREE.PMREMGenerator(renderer);const tex=pm.fromCubemap(rt.texture).texture;pm.dispose();
    scene.environment=tex;iaRefs.env={rt,tex};
    scene.traverse(o=>{const m=o.material;if(m&&m.isMeshStandardMaterial){m.envMapIntensity=m.metalness>.5?1:m.roughness<.3?.7:m.roughness<.6?.3:.16;m.needsUpdate=true;}});
  }catch(e){}},1200);
}

/* TV screens */
function drawTV(g,ch,t){
  const w=640,h=360;
  if(ch===3){g.fillStyle='#050607';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.font='600 22px sans-serif';g.textAlign='center';g.fillText(tvOv?'':'Видео загружается…',w/2,h/2);g.textAlign='left';return;}
  if(ch===1){const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'#123a33');gr.addColorStop(1,'#2d5f50');g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.fillStyle='rgba(255,255,255,.06)';for(let i=0;i<6;i++){g.beginPath();g.arc(520+Math.sin(t*.3+i)*40,60+i*50,60+i*12,0,7);g.fill();}
    g.fillStyle='#d9b36a';g.font='600 16px sans-serif';g.fillText(IA_CFG.tv,36,52);
    g.fillStyle='#fff';g.font='38px Georgia, serif';g.fillText('Добро пожаловать!',36,110);
    const d=new Date();g.font='600 64px sans-serif';g.fillText(String(d.getHours()).padStart(2,'0')+(Math.floor(t)%2?':':' ')+String(d.getMinutes()).padStart(2,'0'),36,200);
    g.font='18px sans-serif';g.fillStyle='rgba(255,255,255,.75)';g.fillText('+14° · переменная облачность · Wi‑Fi бесплатно',36,235);
    ['Меню ресторана','Спа и бассейн','Заказать трансфер'].forEach((s,i)=>{const x=36+i*196;g.fillStyle=i===Math.floor(t/2)%3?'#d9b36a':'rgba(255,255,255,.14)';g.fillRect(x,268,180,58);g.fillStyle=i===Math.floor(t/2)%3?'#1b2623':'#fff';g.font='600 16px sans-serif';g.fillText(s,x+14,303);});}
  else{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0f6f8f');gr.addColorStop(1,'#06283a');g.fillStyle=gr;g.fillRect(0,0,w,h);
    for(let i=0;i<5;i++){g.fillStyle=`rgba(255,255,255,${.05+.03*Math.sin(t+i)})`;g.beginPath();g.moveTo(80+i*130+Math.sin(t+i)*20,0);g.lineTo(140+i*130,0);g.lineTo(60+i*130+Math.sin(t*.7+i)*30,h);g.lineTo(20+i*130,h);g.fill();}
    for(let i=0;i<7;i++){const x=((t*(30+i*9)+i*130)%(w+120))-60,y=80+i*36+Math.sin(t*1.3+i)*14;const c=['#ff9f43','#feca57','#ff6b6b','#48dbfb','#ff9ff3','#f6e58d','#ffbe76'][i];
      g.fillStyle=c;g.beginPath();g.ellipse(x,y,26,12,0,0,7);g.fill();g.beginPath();g.moveTo(x-22,y);g.lineTo(x-40,y-12);g.lineTo(x-40,y+12);g.fill();g.fillStyle='#111';g.beginPath();g.arc(x+14,y-3,2.5,0,7);g.fill();}
    for(let i=0;i<14;i++){const y=h-((t*40+i*47)%h),x=60+i*41+Math.sin(t*2+i)*6;g.strokeStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(x,y,3+i%3,0,7);g.stroke();}
    g.fillStyle='rgba(0,0,0,.35)';g.fillRect(20,20,170,30);g.fillStyle='#fff';g.font='600 15px sans-serif';g.fillText('Канал 2 · Природа',30,41);}
}


/* ---------- v2: TV plays any video link (YouTube, Rutube, VK Видео, .mp4) ---------- */
const TV_DEMO=base+'tv.mp4',TV_DEMO_WEBM=base+'tv.webm';
let channel=0,tvSrc='',tvMsg='',tvOv=null,tvVid=null,tvVidTex=null;
const channel3=()=>channel===3;
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function tvParse(u){
  u=String(u||'').trim();if(!u)return null;if(!/^https?:\/\//i.test(u))u='https://'+u;let x;try{x=new URL(u);}catch(e){return null;}
  const h=x.hostname.replace(/^(www|m)\./,''),full=x.href;
  let m=full.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([\w-]{11})/);
  if(m){const st=parseInt(x.searchParams.get('t')||x.searchParams.get('start')||'0',10)||0;return{kind:'frame',src:`https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&playsinline=1&rel=0&modestbranding=1${st?'&start='+st:''}`,name:'YouTube'};}
  m=full.match(/rutube\.ru\/(?:video|play\/embed|shorts)\/(?:private\/)?([0-9a-f]{32})/);if(m)return{kind:'frame',src:`https://rutube.ru/play/embed/${m[1]}${x.searchParams.get('p')?'?p='+encodeURIComponent(x.searchParams.get('p')):''}`,name:'Rutube'};
  if(/^(vk\.com|vk\.ru|vkvideo\.ru)$/.test(h)){
    if(/video_ext\.php/.test(x.pathname)){const oid=x.searchParams.get('oid'),id=x.searchParams.get('id');if(oid&&id)return{kind:'frame',src:`https://vk.com/video_ext.php?oid=${encodeURIComponent(oid)}&id=${encodeURIComponent(id)}&hd=2&autoplay=1${x.searchParams.get('hash')?'&hash='+encodeURIComponent(x.searchParams.get('hash')):''}`,name:'VK Видео'};}
    m=full.match(/(?:video|clip)(-?\d+)_(\d+)/);if(m)return{kind:'frame',src:`https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2&autoplay=1`,name:'VK Видео'};}
  if(/\.(mp4|webm|ogv|ogg|m4v|mov)$/i.test(x.pathname))return{kind:'video',src:x.href,name:'видео'};
  return null;
}
function tvFromInput(){const i=iaChips.querySelector('.tvurl');const v=i?i.value:'';if(!v.trim()){tvMsg='Вставьте ссылку на ролик';iaChipsRender();return;}tvTurnOn(v.trim());}
function tvTurnOn(src){const o=iaById.tv;if(!o)return;o.t=1;channel=3;tvPlay(src);}
function tvPlay(src){
  tvStop(true);tvSrc=src;
  const local=src===TV_DEMO||src.startsWith(base);
  const p=local?{kind:'video',src,name:'ролик о гостинице',local:true}:tvParse(src);
  if(!p){tvMsg='Эту ссылку не получится показать. Подойдёт YouTube, Rutube, VK Видео или прямая ссылка на .mp4';iaChipsRender();return;}
  tvMsg=p.local?'Идёт ролик о гостинице. Вставьте свою ссылку, чтобы включить другой':'Показываем '+p.name+'. Звук и пауза в самом плеере на экране';
  if(p.local){const v=document.createElement('video');v.src=(p.src===TV_DEMO&&!v.canPlayType('video/mp4; codecs="avc1.42E01E"'))?TV_DEMO_WEBM:p.src;v.loop=true;v.muted=true;v.playsInline=true;v.crossOrigin='anonymous';v.play().catch(()=>{});tvVid=v;tvVidTex=new THREE.VideoTexture(v);if('encoding' in tvVidTex)tvVidTex.encoding=THREE.sRGBEncoding;}
  else{tvOv=document.createElement('div');tvOv.className='tv-ov';
    const el=document.createElement(p.kind==='frame'?'iframe':'video');
    if(p.kind==='frame'){el.src=p.src;el.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';el.allowFullscreen=true;el.referrerPolicy='strict-origin-when-cross-origin';el.title='Видео на телевизоре';}
    else{el.src=p.src;el.controls=true;el.autoplay=true;el.playsInline=true;el.onerror=()=>{tvMsg='Видео по этой ссылке не открылось';iaChipsRender();};}
    tvOv.appendChild(el);stage.appendChild(tvOv);}
  iaChipsRender();
}
function tvStop(keepMsg){if(tvOv){tvOv.remove();tvOv=null;}if(tvVid){tvVid.pause();tvVid.removeAttribute('src');tvVid.load();tvVid=null;}if(tvVidTex){tvVidTex.dispose();tvVidTex=null;}if(!keepMsg)tvMsg='';if(iaRefs.tv)iaRefs.tv.mat.map=iaRefs.tv.tex;}
/* 4-point perspective transform so the HTML player sits exactly on the 3D screen */
function adj(m){return[m[4]*m[8]-m[5]*m[7],m[2]*m[7]-m[1]*m[8],m[1]*m[5]-m[2]*m[4],m[5]*m[6]-m[3]*m[8],m[0]*m[8]-m[2]*m[6],m[2]*m[3]-m[0]*m[5],m[3]*m[7]-m[4]*m[6],m[1]*m[6]-m[0]*m[7],m[0]*m[4]-m[1]*m[3]];}
function mm(a,b){const c=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++){let s=0;for(let k=0;k<3;k++)s+=a[3*i+k]*b[3*k+j];c[3*i+j]=s;}return c;}
function mv(m,v){return[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];}
function b2p(a){const m=[a[0],a[2],a[4],a[1],a[3],a[5],1,1,1];const v=mv(adj(m),[a[6],a[7],1]);return mm(m,[v[0],0,0,0,v[1],0,0,0,v[2]]);}
const TVW=1280,TVH=720,tvC=[[-.72,.405],[.72,.405],[-.72,-.405],[.72,-.405]].map(a=>new THREE.Vector3(a[0],a[1],0));
function placeTV(){
  if(!tvOv)return;const r=iaRefs.tv;if(!iaMode||!r||!camera){tvOv.style.display='none';return;}
  const W=stage.clientWidth,H=stage.clientHeight,d=[];let ok=true;r.screen.updateMatrixWorld();
  for(const c of tvC){const p=c.clone().applyMatrix4(r.screen.matrixWorld);const cs=p.clone().applyMatrix4(camera.matrixWorldInverse);if(cs.z>-.1){ok=false;break;}p.project(camera);d.push((p.x+1)/2*W,(1-p.y)/2*H);}
  const k=iaById.tv?iaById.tv.k:0;if(!ok||k<.5){tvOv.style.display='none';return;}
  const t=mm(b2p(d),adj(b2p([0,0,TVW,0,0,TVH,TVW,TVH])));for(let i=0;i<9;i++)t[i]/=t[8];
  tvOv.style.display='block';tvOv.style.opacity=Math.min(1,(k-.5)*2);
  tvOv.style.transform=`matrix3d(${t[0]},${t[3]},0,${t[6]},${t[1]},${t[4]},0,${t[7]},0,0,1,0,${t[2]},${t[5]},0,${t[8]})`;
}

/* ---------- v2: sound, generated in the browser (no files) ---------- */
let AC=null,sndS=null,sndM=null;
function ac(){if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C();}if(AC.state==='suspended')AC.resume();return AC;}
function noiseBuf(a,sec){const b=a.createBuffer(1,a.sampleRate*sec,a.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=(l+.02*(Math.random()*2-1))/1.02;d[i]=l*3;}return b;}
function sndStreet(on){
  if(!on){if(sndS){clearInterval(sndS.iv);try{sndS.src.stop();}catch(e){}sndS.g.disconnect();sndS=null;}return;}
  const a=ac();if(!a||sndS)return;const g=a.createGain();g.gain.value=0;g.connect(a.destination);
  const src=a.createBufferSource();src.buffer=noiseBuf(a,4);src.loop=true;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=520;const ng=a.createGain();ng.gain.value=.35;src.connect(f).connect(ng).connect(g);src.start();
  const chirp=()=>{const t=a.currentTime,n=1+Math.floor(Math.random()*4),b=2600+Math.random()*1800;for(let i=0;i<n;i++){const o=a.createOscillator(),e=a.createGain();o.type='sine';const s=t+i*.13;o.frequency.setValueAtTime(b,s);o.frequency.exponentialRampToValueAtTime(b*1.35,s+.07);e.gain.setValueAtTime(0,s);e.gain.linearRampToValueAtTime(.05,s+.015);e.gain.exponentialRampToValueAtTime(.0005,s+.1);o.connect(e).connect(g);o.start(s);o.stop(s+.12);}};
  sndS={g,src,iv:setInterval(()=>{if(Math.random()<.55)chirp();},900)};
}
function sndMusic(on){
  if(!on){if(sndM){clearInterval(sndM.iv);const g=sndM.g;try{g.gain.setTargetAtTime(0,AC.currentTime,.3);}catch(e){}setTimeout(()=>g.disconnect(),1500);sndM=null;}return;}
  const a=ac();if(!a||sndM)return;const g=a.createGain();g.gain.value=.0;g.gain.setTargetAtTime(.5,a.currentTime,.4);g.connect(a.destination);
  const lp=a.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1500;lp.connect(g);
  const prog=[[57,60,64,67],[53,57,60,64],[48,52,55,59],[55,59,62,65]],hz=m=>440*Math.pow(2,(m-69)/12);let step=0;
  const bar=()=>{const t=a.currentTime+.05,ch=prog[step++%4];
    ch.forEach((m,i)=>{const o=a.createOscillator(),e=a.createGain();o.type='triangle';o.frequency.value=hz(m);o.detune.value=(i-1.5)*4;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.045,t+.25);e.gain.exponentialRampToValueAtTime(.001,t+2.3);o.connect(e).connect(lp);o.start(t);o.stop(t+2.4);});
    const b=a.createOscillator(),be=a.createGain();b.type='sine';b.frequency.value=hz(ch[0]-24);be.gain.setValueAtTime(.12,t);be.gain.exponentialRampToValueAtTime(.001,t+1.8);b.connect(be).connect(g);b.start(t);b.stop(t+1.9);
    [0,.5,1,1.5].forEach((d,i)=>{const m=ch[(i*2+step)%4]+12,o=a.createOscillator(),e=a.createGain();o.type='sine';o.frequency.value=hz(m);const s=t+d+.25;e.gain.setValueAtTime(0,s);e.gain.linearRampToValueAtTime(.03,s+.02);e.gain.exponentialRampToValueAtTime(.001,s+.45);o.connect(e).connect(lp);o.start(s);o.stop(s+.5);});};
  bar();sndM={g,iv:setInterval(bar,2000)};
}
function sndKnock(){const a=ac();if(!a)return;const t=a.currentTime+.05;[0,.22,.44].forEach(d=>{const s=a.createBufferSource();s.buffer=noiseBuf(a,.15);const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=260;const e=a.createGain();e.gain.setValueAtTime(1.6,t+d);e.gain.exponentialRampToValueAtTime(.001,t+d+.12);s.connect(f).connect(e).connect(a.destination);s.start(t+d);s.stop(t+d+.15);});}
function sndAll(on){if(!on){sndStreet(false);sndMusic(false);}}

/* camera helpers */
function iaLookAt(x,y,z){const dx=x-camera.position.x,dy=y-camera.position.y,dz=z-camera.position.z;yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(dy,Math.hypot(dx,dz));}
function inRoom(x,z){return x>-3.15&&x<3.15&&z>-2.65&&z<2.65;}
function inBath(x,z){return x>-5.55&&x<-3.75&&z>-1.95&&z<.7;}
function iaGo(x,z,look){
  const p0=camera.position.clone(),fromBath=p0.x<-3.55,toBath=x<-3.55;
  const pts=[p0];if(fromBath!==toBath)pts.push(new THREE.Vector3(-3.5,1.6,-.55));pts.push(new THREE.Vector3(x,1.6,z));
  const t0=performance.now(),dur=Math.min(2200,400+pts.reduce((s,p,i)=>i?s+p.distanceTo(pts[i-1]):0,0)*330);
  const y0=yaw,p00=pitch;let ty=null,tp=null;if(look){const dx=look[0]-x,dz=look[2]-z;ty=Math.atan2(-dx,-dz);tp=Math.atan2(look[1]-1.6,Math.hypot(dx,dz));let d=ty-y0;d=Math.atan2(Math.sin(d),Math.cos(d));ty=y0+d;}
  iaWalk=k=>{const segs=pts.length-1,s=Math.min(segs-1e-6,k*segs),i=Math.floor(s);camera.position.lerpVectors(pts[i],pts[i+1],s-i);if(ty!==null){yaw=y0+(ty-y0)*k;pitch=p00+(tp-p00)*k;}};
  iaWalk.t0=t0;iaWalk.dur=dur;
}
const IA_SPOTS=[{t:'У входа',p:[-2.6,2.3],look:[1.2,1.1,-1.4]},{t:'У кровати',p:[-.6,.7],look:[-.6,1.4,3]},{t:'У окна',p:[2.4,-.5],look:[8,1.6,-.5]},{t:'Гостиная',p:[1.6,.6],look:[2.15,.6,3]},{t:'В ванной',p:[-4.4,-.2],look:[-6,1,-1.2],bath:1}];

/* pointer: hover + click */
function iaPick(e){const r=stage.getBoundingClientRect();const v=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(v,camera);
  const hits=ray.intersectObjects(scene.children,true).filter(h=>h.object.visible&&h.object!==iaRing&&!(h.object.material&&h.object.material.depthWrite===false&&!h.object.userData.ia));
  for(const h of hits){if(h.object.userData.ia)return{ia:h.object.userData.ia,h};if(h.object.userData.floor)return{floor:h.object.userData.floor,h};return null;}return null;}
function iaShowTip(text,e){if(!text){iaTip.hidden=true;return;}const r=stage.getBoundingClientRect();iaTip.textContent=text;iaTip.hidden=false;
  iaTip.style.transform=`translate(${Math.min(e.clientX-r.left+14,r.width-iaTip.offsetWidth-8)}px,${e.clientY-r.top+14}px)`;}
function iaHover(e){
  if(!iaMode)return;const p=iaPick(e);iaRing.visible=false;stage.style.cursor='';
  if(p&&p.ia){stage.style.cursor='pointer';iaShowTip(p.ia.label(p.ia),e);return;}
  iaShowTip(null);
  if(p&&p.floor){const pt=p.h.point;const ok=p.floor==='room'?inRoom(pt.x,pt.z):(iaById.bathdoor.t&&inBath(pt.x,pt.z));if(ok){iaRing.visible=true;iaRing.position.set(pt.x,.01,pt.z);stage.style.cursor='pointer';}}
}
function iaClick(e){
  if(!iaMode)return;hideHint();const p=iaPick(e);if(!p)return;
  if(p.ia){iaToggle(p.ia.id);iaHover(e);return;}
  const pt=p.h.point;
  if(p.floor==='room'&&inRoom(pt.x,pt.z))iaGo(pt.x,pt.z);
  else if(p.floor==='bath'&&iaById.bathdoor.t&&inBath(pt.x,pt.z))iaGo(pt.x,pt.z);
}
function iaChipsRender(){
  if(!iaMode){iaChips.hidden=true;return;}iaChips.hidden=false;
  const acts=IA.filter(o=>o.chip).map(o=>`<button type="button" class="chip" data-ia="${o.id}" aria-pressed="${!!o.t}"><span class="led"></span>${o.chip}</button>`).join('');
  const go=IA_SPOTS.map((s,i)=>`<button type="button" class="chip go" data-go="${i}">${s.t}</button>`).join('');
  const tvOn=iaById.tv&&iaById.tv.t&&channel3();
  const tvRow=`<div class="row tvrow"><span class="cap">Телевизор: любой ролик из интернета</span><input class="tvurl" type="url" inputmode="url" placeholder="Вставьте ссылку: YouTube, Rutube, VK Видео или .mp4" value="${esc(tvSrc&&tvSrc!==TV_DEMO?tvSrc:'')}"><button type="button" class="chip on" data-tv="play">▶ Показать на ТВ</button><button type="button" class="chip go" data-tv="demo">Ролик о гостинице</button>${tvOn?'<button type="button" class="chip go" data-tv="bed">Смотреть с кровати</button><button type="button" class="chip go" data-tv="off">Выключить ТВ</button>':''}<span class="tvmsg" role="status">${esc(tvMsg)}</span></div>`;
  iaChips.innerHTML=`<div class="row"><span class="cap">Нажмите на предмет в комнате или здесь</span>${acts}</div>${tvRow}<div class="row"><span class="cap">Перейти</span>${go}</div>`;
}
iaChips.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('tvurl')){e.preventDefault();tvFromInput();}});
iaChips.addEventListener('click',e=>{const a=e.target.closest('[data-ia]'),g=e.target.closest('[data-go]'),tv=e.target.closest('[data-tv]');
  if(tv){const k=tv.dataset.tv;if(k==='play')tvFromInput();else if(k==='demo')tvTurnOn(TV_DEMO);else if(k==='bed')iaGo(-.6,-.5,[-.6,1.5,2.9]);else if(k==='off'){iaById.tv.t=0;tvStop();iaChipsRender();}return;}
  if(a)iaToggle(a.dataset.ia);
  if(g){const s=IA_SPOTS[+g.dataset.go];if(s.bath&&!iaById.bathdoor.t){iaById.bathdoor.t=1;iaChipsRender();setTimeout(()=>iaGo(s.p[0],s.p[1],s.look),700);}else iaGo(s.p[0],s.p[1],s.look);}});

let iaLast=performance.now();
function iaFrame(){
  const now=performance.now(),dt=Math.min(.05,(now-iaLast)/1000);iaLast=now;if(!iaMode)return;
  for(const o of IA){if(o.k!==o.t){const d=o.t-o.k,st=dt*o.speed;o.k=Math.abs(d)<=st?o.t:o.k+Math.sign(d)*st;o.apply&&o.apply(ease(o.k));}o.tick&&o.tick(dt);}
  if(iaWalk){const k=Math.min(1,(now-iaWalk.t0)/iaWalk.dur);iaWalk(ease(k));if(k>=1)iaWalk=null;}
}
function showInteractive(){
  current='ia';view='room';iaMode=true;setAuto(false);
  [...list.querySelectorAll('button')].forEach(b=>b.setAttribute('aria-selected',b.dataset.id==='ia'));
  tag.innerHTML=`<b>${IA_CFG.tag}</b>${IA_CFG.sub} · нажимайте на предметы`;
  hint.textContent='Нажмите на телевизор, дверь, шторы или лампу · нажмите на пол, чтобы пройти';hint.style.opacity=1;
  if(renderer)buildInteractive();iaChipsRender();lightT=0;root.querySelector('#btnLight').textContent='Ночь';
}
function iaExit(){if(!iaMode)return;iaMode=false;iaWalk=null;iaShowTip(null);tvStop();sndAll(false);iaChipsRender();stage.style.cursor='';
  if(renderer){renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.enabled=false;}
  hint.textContent='Потяните, чтобы осмотреться · нажмите на точки и на дверь';root.querySelector('#btnLight').textContent='Вечер';}


/* boot */
if(window.THREE&&initGL()){setAuto(auto);if(opts.start&&ROOMS.some(r=>r.id===opts.start))showRoom(opts.start);else if(IA_CFG.enabled===false)showRoom(ROOMS[0].id);else showInteractive();loop();}
else{showRoom(ROOMS[0]&&ROOMS[0].id);}
root.addEventListener('tour:room',e=>{showRoom(e.detail);root.scrollIntoView({behavior:'smooth',block:'start'});});
return function stop(){stopped=true;iaExit();tvStop();sndAll(false);if(AC){try{AC.close();}catch(e){}AC=null;}list.innerHTML='';hsLayer.innerHTML='';iaChips.innerHTML='';ro&&ro.disconnect();io&&io.disconnect();if(renderer){renderer.dispose();renderer.domElement.remove();renderer=null;}};
};
