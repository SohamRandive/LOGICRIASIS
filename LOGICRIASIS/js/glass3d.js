'use strict';
/* ════════════════════════════════════════════════════════════════
   GLASS3D — a rotating fresnel-glass "decision core" with an inner
   wireframe, orbiting particle ring, and mouse reactivity. Custom
   GLSL fresnel shader (no postprocessing deps). Three.js r128 global.
   ════════════════════════════════════════════════════════════════ */
(function(){
  const THREE=window.THREE;
  const canvas=document.getElementById('core3d');
  if(!THREE||!canvas) return;

  let W=canvas.clientWidth||600, H=canvas.clientHeight||440;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(45,W/H,0.1,100);
  camera.position.set(0,0,7);

  const grp=new THREE.Group(); scene.add(grp);

  /* ── Fresnel glass shell ── */
  const fres=new THREE.ShaderMaterial({
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide,
    uniforms:{ uA:{value:new THREE.Color('#00d4ff')}, uB:{value:new THREE.Color('#b14dff')}, uT:{value:0} },
    vertexShader:`
      varying vec3 vN; varying vec3 vView;
      void main(){
        vN=normalize(normalMatrix*normal);
        vec4 mv=modelViewMatrix*vec4(position,1.0);
        vView=normalize(-mv.xyz);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform vec3 uA; uniform vec3 uB; uniform float uT;
      varying vec3 vN; varying vec3 vView;
      void main(){
        float f=pow(1.0-max(dot(vN,vView),0.0),2.4);
        vec3 col=mix(uA,uB,0.5+0.5*sin(uT*0.6+vN.y*2.0));
        gl_FragColor=vec4(col*f,f*0.9);
      }`
  });
  const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(1.7,1),fres); grp.add(shell);

  /* ── Inner wireframe ── */
  const wire=new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15,1),
    new THREE.MeshBasicMaterial({color:0x5b6cff,wireframe:true,transparent:true,opacity:0.35,blending:THREE.AdditiveBlending,depthWrite:false})
  );
  grp.add(wire);

  /* ── Glow core sprite ── */
  function glowTex(){
    const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(150,200,255,.6)');
    g.addColorStop(.5,'rgba(120,150,255,.15)');g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);
  }
  const gtex=glowTex();
  const core=new THREE.Sprite(new THREE.SpriteMaterial({map:gtex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.9}));
  core.scale.set(2.6,2.6,2.6); grp.add(core);

  /* ── Orbiting particle ring (cargo orbiting the core) ── */
  const N=120, pr=new Float32Array(N*3), seeds=[];
  for(let i=0;i<N;i++){
    const a=Math.random()*Math.PI*2, rad=2.5+Math.random()*1.1, tilt=(Math.random()-.5)*0.6;
    seeds.push({a,rad,tilt,spd:0.2+Math.random()*0.5});
    pr[i*3]=Math.cos(a)*rad; pr[i*3+1]=Math.sin(a)*rad*tilt; pr[i*3+2]=Math.sin(a)*rad;
  }
  const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.BufferAttribute(pr,3));
  const pts=new THREE.Points(pg,new THREE.PointsMaterial({size:0.12,map:gtex,color:0x00e6ff,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));
  grp.add(pts);

  /* ── Mouse reactivity ── */
  let tmx=0,tmy=0,mx=0,my=0;
  addEventListener('mousemove',e=>{ tmx=e.clientX/innerWidth-.5; tmy=e.clientY/innerHeight-.5; });

  function resize(){ W=canvas.clientWidth||600; H=canvas.clientHeight||440;
    renderer.setSize(W,H,false); camera.aspect=W/H; camera.updateProjectionMatrix(); }
  addEventListener('resize',resize); resize();

  let prev=performance.now(),running=true;
  new IntersectionObserver(es=>{running=es[0].isIntersecting;if(running){prev=performance.now();requestAnimationFrame(tick);}},{threshold:0}).observe(canvas);

  function tick(now){
    if(!running)return;
    const dt=Math.min(.05,(now-prev)/1000); prev=now; const t=now*0.001;
    fres.uniforms.uT.value=t;
    grp.rotation.y+=dt*0.4; grp.rotation.x=Math.sin(t*0.3)*0.15;
    wire.rotation.y-=dt*0.6; wire.rotation.z+=dt*0.2;
    core.scale.setScalar(2.6+Math.sin(t*1.5)*0.25);
    const pa=pg.attributes.position;
    for(let i=0;i<N;i++){ const s=seeds[i]; const a=s.a+t*s.spd;
      pa.array[i*3]=Math.cos(a)*s.rad; pa.array[i*3+1]=Math.sin(a)*s.rad*s.tilt; pa.array[i*3+2]=Math.sin(a)*s.rad; }
    pa.needsUpdate=true;
    mx+=(tmx-mx)*.05; my+=(tmy-my)*.05;
    grp.rotation.y+=mx*0.02; grp.position.y=-my*0.4;
    camera.lookAt(0,0,0);
    renderer.render(scene,camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
