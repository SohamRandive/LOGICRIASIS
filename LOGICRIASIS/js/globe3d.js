'use strict';
/* ════════════════════════════════════════════════════════════════
   GLOBE3D — holographic rotating Earth (Zajno-style) themed to the
   India supply network. Dotted globe + fresnel atmosphere + glowing
   city pins + great-circle cargo arcs with travelling comets +
   starfield. Drag to spin, mouse parallax. Three.js r128 global.
   ════════════════════════════════════════════════════════════════ */
(function(){
  const THREE=window.THREE;
  const canvas=document.getElementById('hero3d');
  const labelLayer=document.getElementById('hero-labels');
  if(!THREE||!canvas) return;

  let W=innerWidth, H=Math.max(window.innerHeight,canvas.parentElement.offsetHeight);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));

  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0x04040c,0.018);
  const camera=new THREE.PerspectiveCamera(46,W/H,0.1,300);
  camera.position.set(0,0,15.5);

  const root=new THREE.Group(); scene.add(root);
  const globe=new THREE.Group(); root.add(globe);
  const R=5.2;

  /* India faces the camera initially: rotate so lon≈79 sits at front (+z) */
  const LON0=79, LAT0=22;
  function llToVec(lat,lon,r){
    const phi=THREE.MathUtils.degToRad(90-lat);
    const theta=THREE.MathUtils.degToRad(lon+90);
    return new THREE.Vector3(
      -r*Math.sin(phi)*Math.cos(theta),
       r*Math.cos(phi),
       r*Math.sin(phi)*Math.sin(theta));
  }
  globe.rotation.y=-THREE.MathUtils.degToRad(LON0+90);
  globe.rotation.x=THREE.MathUtils.degToRad(LAT0*0.55);

  /* ── Glow texture ── */
  function glowTex(){
    const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.6)');
    g.addColorStop(.5,'rgba(255,255,255,.16)');g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);
  }
  const gtex=glowTex();

  globe.position.y=-0.5;

  /* ── Occluder sphere (hides back-facing dots → solid globe body) ── */
  const occ=new THREE.Mesh(new THREE.SphereGeometry(R*0.985,48,48),
    new THREE.MeshBasicMaterial({color:0x07142b,transparent:true,opacity:0.88}));
  globe.add(occ);

  /* ── Dotted globe (fibonacci sphere) ── */
  const DN=4600, dp=new Float32Array(DN*3);
  const phi=Math.PI*(3-Math.sqrt(5));
  for(let i=0;i<DN;i++){
    const y=1-(i/(DN-1))*2, r=Math.sqrt(1-y*y), th=phi*i;
    dp[i*3]=Math.cos(th)*r*R; dp[i*3+1]=y*R; dp[i*3+2]=Math.sin(th)*r*R;
  }
  const dg=new THREE.BufferGeometry(); dg.setAttribute('position',new THREE.BufferAttribute(dp,3));
  globe.add(new THREE.Points(dg,new THREE.PointsMaterial({
    size:0.095,map:gtex,color:0x29d4ff,transparent:true,opacity:0.72,depthWrite:false,blending:THREE.AdditiveBlending})));

  /* ── Latitude wire rings for a holographic grid feel ── */
  for(let lat=-60;lat<=60;lat+=30){
    const pts=[]; for(let lon=0;lon<=360;lon+=6) pts.push(llToVec(lat,lon,R*1.001));
    globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({color:0x1d6fff,transparent:true,opacity:0.10,blending:THREE.AdditiveBlending,depthWrite:false})));
  }

  /* ── Fresnel atmosphere ── */
  const atmo=new THREE.Mesh(new THREE.SphereGeometry(R*1.16,48,48),new THREE.ShaderMaterial({
    transparent:true,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false,
    uniforms:{uC:{value:new THREE.Color('#2ea8ff')}},
    vertexShader:`varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uC;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.0-max(dot(vN,vV),0.0),3.0);gl_FragColor=vec4(uC,f*0.9);}`
  }));
  root.add(atmo);

  /* ── City pins (India) + beams ── */
  const cityNodes=[];
  Object.entries(CITY_LL).forEach(([name,ll],i)=>{
    const pos=llToVec(ll[0],ll[1],R*1.005);
    const isPort=PORT_CITIES.has(name);
    const col=isPort?'#00e6cc':'#19d4ff';
    const m=new THREE.SpriteMaterial({map:gtex,color:new THREE.Color(col),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.95});
    const s=new THREE.Sprite(m); s.position.copy(pos); s.scale.setScalar(isPort?1.2:0.95); globe.add(s);
    // outward beam
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,0.9,6),
      new THREE.MeshBasicMaterial({color:new THREE.Color(col),transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
    const out=pos.clone().multiplyScalar(1.08); beam.position.copy(out);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),pos.clone().normalize());
    globe.add(beam);
    cityNodes.push({name,pos,glow:s,isPort,phase:i*0.8});
  });

  /* ── Great-circle cargo arcs ── */
  const PCOL=['#00d4ff','#b14dff','#ffb020','#00ff9d','#ff4466','#00e6cc'];
  const arcs=[];
  const chosen=ROAD_ROUTES.filter((_,i)=>i%2===0).slice(0,14);
  chosen.forEach((r,idx)=>{
    const a=CITY_LL[r.from], b=CITY_LL[r.to]; if(!a||!b) return;
    const va=llToVec(a[0],a[1],R*1.01), vb=llToVec(b[0],b[1],R*1.01);
    const mid=va.clone().add(vb).multiplyScalar(0.5);
    const lift=1.15+va.distanceTo(vb)/(R*2)*0.5;
    mid.normalize().multiplyScalar(R*lift);
    const curve=new THREE.QuadraticBezierCurve3(va,mid,vb);
    const pts=curve.getPoints(40);
    const col=PCOL[idx%PCOL.length];
    globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({color:new THREE.Color(col),transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false})));
    const comet=new THREE.Sprite(new THREE.SpriteMaterial({map:gtex,color:new THREE.Color(col),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:1}));
    comet.scale.setScalar(0.75); globe.add(comet);
    const trail=[]; for(let k=0;k<6;k++){const ts=new THREE.Sprite(new THREE.SpriteMaterial({map:gtex,color:new THREE.Color(col),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.5-k*0.08}));ts.scale.setScalar(0.45-k*0.05);globe.add(ts);trail.push(ts);}
    arcs.push({curve,comet,trail,t:Math.random(),spd:0.12+Math.random()*0.18});
  });

  /* ── Starfield ── */
  const sgeo=new THREE.BufferGeometry(),sp=[];
  for(let i=0;i<1500;i++) sp.push((Math.random()-.5)*180,(Math.random()-.5)*140,(Math.random()-.5)*140-30);
  sgeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
  const stars=new THREE.Points(sgeo,new THREE.PointsMaterial({size:0.18,map:gtex,color:0x9fb4ff,transparent:true,opacity:0.7,depthWrite:false,blending:THREE.AdditiveBlending}));
  scene.add(stars);

  /* ── Labels (city names tracking surface pins) ── */
  const labels=[];
  if(labelLayer){
    cityNodes.forEach(c=>{ const el=document.createElement('div');
      el.className='n3-label'+(c.isPort?' port':''); el.textContent=c.name;
      labelLayer.appendChild(el); labels.push({el,obj:c.glow}); });
  }

  /* ── Interaction: drag to spin + mouse parallax + inertia ── */
  let dragging=false,lx=0,vel=0,manual=0,tmx=0,tmy=0,mx=0,my=0;
  canvas.style.pointerEvents='auto';
  canvas.addEventListener('pointerdown',e=>{dragging=true;lx=e.clientX;vel=0;canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointerup',()=>dragging=false);
  canvas.addEventListener('pointermove',e=>{
    tmx=e.clientX/innerWidth-.5; tmy=e.clientY/innerHeight-.5;
    if(dragging){const dx=e.clientX-lx;lx=e.clientX;manual+=dx*0.005;vel=dx*0.005;}
  });
  addEventListener('mousemove',e=>{ tmx=e.clientX/innerWidth-.5; tmy=e.clientY/innerHeight-.5; });

  function resize(){ W=innerWidth; H=Math.max(window.innerHeight,canvas.parentElement.offsetHeight);
    renderer.setSize(W,H,false); camera.aspect=W/H; camera.updateProjectionMatrix(); }
  addEventListener('resize',resize); resize();

  const v=new THREE.Vector3(); let prev=performance.now(),running=true;
  const hero=document.querySelector('.hero');
  if(hero) new IntersectionObserver(es=>{running=es[0].isIntersecting;if(running){prev=performance.now();requestAnimationFrame(tick);}},{threshold:0}).observe(hero);

  function tick(now){
    if(!running) return;
    const dt=Math.min(.05,(now-prev)/1000); prev=now; const t=now*0.001;
    if(!dragging){ manual+=vel; vel*=0.94; }
    globe.rotation.y=-THREE.MathUtils.degToRad(LON0+90)+t*0.06+manual;
    atmo.position.copy(globe.position);
    stars.rotation.y+=dt*0.008;

    cityNodes.forEach(c=>{ const s=(c.isPort?0.9:0.7)*(1+Math.sin(t*2+c.phase)*0.18); c.glow.scale.setScalar(s); });
    arcs.forEach(a=>{ a.t+=dt*a.spd; if(a.t>=1)a.t=0;
      a.comet.position.copy(a.curve.getPoint(a.t));
      a.trail.forEach((ts,k)=>ts.position.copy(a.curve.getPoint(Math.max(0,a.t-(k+1)*0.03)))); });

    mx+=(tmx-mx)*0.04; my+=(tmy-my)*0.04;
    camera.position.x=mx*3.0; camera.position.y=-my*2.2; camera.lookAt(0,0,0);

    renderer.render(scene,camera);

    const hw=W/2,hh=H/2;
    for(const Lb of labels){
      Lb.obj.getWorldPosition(v); const wp=v.clone(); v.project(camera);
      // hide labels on the far side of the globe
      const camDir=camera.position.clone().normalize();
      const facing=wp.clone().normalize().dot(camDir);
      if(v.z<1 && facing>0.15){
        Lb.el.style.opacity=Math.min(1,facing*1.3).toFixed(2);
        Lb.el.style.transform=`translate(-50%,-150%) translate(${(v.x*hw+hw).toFixed(1)}px,${(-v.y*hh+hh).toFixed(1)}px)`;
      } else Lb.el.style.opacity=0;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
