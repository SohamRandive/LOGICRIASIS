'use strict';
/* ════════════════════════════════════════════════════════════════
   HERO 3D — WebGL agent/city network floating in deep space.
   India's 10 cities mapped to real geo-coordinates as glowing nodes,
   real supply-route edges, 6 orbiting agent nodes, streaming cargo
   pulses, mouse-parallax depth, and live projected HTML labels.
   Built on Three.js (r128, global build) — no postprocessing deps.
   ════════════════════════════════════════════════════════════════ */
(function(){
  const THREE = window.THREE;
  const canvas = document.getElementById('hero3d');
  const labelLayer = document.getElementById('hero-labels');
  if(!THREE || !canvas){ return; }

  let W = innerWidth, H = Math.max(window.innerHeight, canvas.parentElement.offsetHeight);

  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x04040c, 0.020);

  const camera = new THREE.PerspectiveCamera(52, W/H, 0.1, 220);
  camera.position.set(0, 0, 19);

  const group = new THREE.Group();
  group.rotation.x = -0.30;
  scene.add(group);

  /* ── Soft radial glow sprite texture ── */
  function radialTex(){
    const c=document.createElement('canvas');c.width=c.height=128;
    const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,   'rgba(255,255,255,1)');
    g.addColorStop(0.22,'rgba(255,255,255,.62)');
    g.addColorStop(0.45,'rgba(255,255,255,.16)');
    g.addColorStop(1,   'rgba(255,255,255,0)');
    x.fillStyle=g;x.fillRect(0,0,128,128);
    return new THREE.CanvasTexture(c);
  }
  const glowTex = radialTex();

  function sprite(colorHex, scale, opacity){
    const m=new THREE.SpriteMaterial({map:glowTex,color:new THREE.Color(colorHex),
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:opacity});
    const s=new THREE.Sprite(m); s.scale.set(scale,scale,scale);
    return s;
  }

  /* ── City nodes from real geo-coordinates (data.js) ── */
  const CX=79, CY=20.5, S=0.84;          // centre lon/lat + scale
  const cityNodes=[];
  const cityPos={};
  Object.entries(CITY_LL).forEach(([name,ll],i)=>{
    const lat=ll[0], lon=ll[1];
    const p=new THREE.Vector3((lon-CX)*S, (lat-CY)*S, Math.sin(i*1.7)*1.5);
    cityPos[name]=p;
    const isPort=PORT_CITIES.has(name);
    const col=isPort?'#00e6cc':'#00d4ff';
    const glow=sprite(col, isPort?2.7:2.05, 0.9); glow.position.copy(p); group.add(glow);
    const core=sprite('#ffffff', 0.62, 0.95);     core.position.copy(p); group.add(core);
    cityNodes.push({name,pos:p,glow,base:isPort?2.7:2.05,phase:i*0.9,isPort});
  });

  /* ── Supply-route edges (real ROAD_ROUTES) ── */
  const edgeList=[];
  const lp=[], lc=[];
  const cEdge=new THREE.Color('#2bb6ff');
  ROAD_ROUTES.forEach(r=>{
    const a=cityPos[r.from], b=cityPos[r.to]; if(!a||!b) return;
    lp.push(a.x,a.y,a.z, b.x,b.y,b.z);
    lc.push(cEdge.r,cEdge.g,cEdge.b, cEdge.r,cEdge.g,cEdge.b);
    edgeList.push([a,b]);
  });
  const lg=new THREE.BufferGeometry();
  lg.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));
  lg.setAttribute('color',new THREE.Float32BufferAttribute(lc,3));
  group.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({
    vertexColors:true,transparent:true,opacity:0.20,blending:THREE.AdditiveBlending,depthWrite:false})));

  /* ── Agent nodes orbiting the perimeter ── */
  const agentNodes=[];
  AGENTS.forEach((a,i)=>{
    const ang=(i/AGENTS.length)*Math.PI*2;
    const rad=12.8;
    const p=new THREE.Vector3(Math.cos(ang)*rad, Math.sin(ang)*rad*0.6, Math.sin(ang*1.3)*3.2);
    const glow=sprite(a.color, 2.3, 0.85); glow.position.copy(p); group.add(glow);
    const core=sprite('#ffffff', 0.5, 0.9); core.position.copy(p); group.add(core);
    // faint tether to nearest city
    let near=cityNodes[0].pos, nd=1e9;
    cityNodes.forEach(c=>{const d=c.pos.distanceTo(p); if(d<nd){nd=d;near=c.pos;}});
    const tg=new THREE.BufferGeometry().setFromPoints([p.clone(),near.clone()]);
    group.add(new THREE.Line(tg,new THREE.LineBasicMaterial({
      color:new THREE.Color(a.color),transparent:true,opacity:0.11,blending:THREE.AdditiveBlending,depthWrite:false})));
    agentNodes.push({glow,core,baseY:p.y,phase:i*1.3,label:a.label,icon:a.icon});
  });

  /* ── Streaming cargo pulses (comet head + fading trail) along edges ── */
  const PCOL=['#00d4ff','#b14dff','#ffb020','#00ff9d','#ff4466','#00e6cc'];
  const TRAIL=5;
  const pulses=[];
  for(let i=0;i<18;i++){
    const col=PCOL[i%PCOL.length];
    const head=sprite(col, 1.0, 0.98); group.add(head);
    const trail=[];
    for(let k=0;k<TRAIL;k++){ const ts=sprite(col, 0.8-k*0.12, 0.5-k*0.08); group.add(ts); trail.push(ts); }
    pulses.push({s:head, trail, e:Math.floor(Math.random()*edgeList.length), t:Math.random(), spd:0.10+Math.random()*0.20});
  }

  /* ── Starfield ── */
  const sgeo=new THREE.BufferGeometry();
  const sp=[]; for(let i=0;i<1400;i++) sp.push((Math.random()-.5)*150,(Math.random()-.5)*110,(Math.random()-.5)*110-25);
  sgeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
  const stars=new THREE.Points(sgeo,new THREE.PointsMaterial({
    size:0.16,map:glowTex,color:0x9fb4ff,transparent:true,opacity:0.7,depthWrite:false,blending:THREE.AdditiveBlending}));
  scene.add(stars);

  /* ── Projected HTML labels ── */
  const labels=[];
  if(labelLayer){
    cityNodes.forEach(c=>{
      const el=document.createElement('div');
      el.className='n3-label'+(c.isPort?' port':'');
      el.textContent=c.name;
      labelLayer.appendChild(el);
      labels.push({el,obj:c.glow});
    });
    agentNodes.forEach(a=>{
      const el=document.createElement('div');
      el.className='n3-label agent';
      el.textContent=a.icon+' '+a.label;
      labelLayer.appendChild(el);
      labels.push({el,obj:a.glow});
    });
  }

  /* ── Mouse parallax ── */
  let tmx=0,tmy=0,mx=0,my=0;
  addEventListener('mousemove',e=>{ tmx=e.clientX/innerWidth-.5; tmy=e.clientY/innerHeight-.5; });

  function resize(){
    W=innerWidth; H=Math.max(window.innerHeight, canvas.parentElement.offsetHeight);
    renderer.setSize(W,H,false);
    camera.aspect=W/H; camera.updateProjectionMatrix();
  }
  addEventListener('resize',resize); resize();

  /* ── Animation loop ── */
  const v=new THREE.Vector3();
  let prev=performance.now(), running=true;
  // pause when hero off-screen (perf)
  const hero=document.querySelector('.hero');
  if(hero){
    new IntersectionObserver(es=>{running=es[0].isIntersecting;if(running){prev=performance.now();requestAnimationFrame(tick);}},{threshold:0})
      .observe(hero);
  }

  function tick(now){
    if(!running) return;
    const dt=Math.min(0.05,(now-prev)/1000); prev=now;
    const t=now*0.001;

    group.rotation.y += dt*0.11;
    stars.rotation.y += dt*0.012;

    cityNodes.forEach(c=>{ const s=c.base*(1+Math.sin(t*1.6+c.phase)*0.08); c.glow.scale.set(s,s,s); });
    agentNodes.forEach(a=>{
      a.glow.position.y=a.baseY+Math.sin(t*1.1+a.phase)*0.55;
      a.core.position.y=a.glow.position.y;
      const s=2.3*(1+Math.sin(t*1.8+a.phase)*0.1); a.glow.scale.set(s,s,s);
    });
    pulses.forEach(p=>{
      p.t+=dt*p.spd;
      if(p.t>=1){ p.t=0; p.e=Math.floor(Math.random()*edgeList.length); }
      const e=edgeList[p.e]; p.s.position.lerpVectors(e[0],e[1],p.t);
      const k=Math.sin(p.t*Math.PI); p.s.scale.setScalar(0.5+k*0.9);
      p.trail.forEach((ts,ki)=>{ const tt=Math.max(0,p.t-(ki+1)*0.035); ts.position.lerpVectors(e[0],e[1],tt); });
    });

    mx+=(tmx-mx)*0.04; my+=(tmy-my)*0.04;
    camera.position.x=mx*4.2; camera.position.y=-my*3.0;
    camera.lookAt(0,0,0);

    renderer.render(scene,camera);

    // labels (after render → world matrices current)
    const hw=W/2, hh=H/2;
    for(const L of labels){
      L.obj.getWorldPosition(v).project(camera);
      if(v.z<1){
        const op=THREE.MathUtils.clamp(1-v.z*0.92,0,1);
        L.el.style.opacity=(0.18+op*0.72).toFixed(2);
        L.el.style.transform=`translate(-50%,-150%) translate(${(v.x*hw+hw).toFixed(1)}px,${(-v.y*hh+hh).toFixed(1)}px)`;
      } else { L.el.style.opacity=0; }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
