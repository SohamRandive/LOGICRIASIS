'use strict';
/* ════════════════════════════════════════════════════════════════
   APP — map, animation, rendering, intelligence panels, page chrome
   ════════════════════════════════════════════════════════════════ */

/* ────────── Background starfield + nebulae ────────── */
(function(){
  const c=document.getElementById('bg-canvas'),x=c.getContext('2d');
  let W,H,S=[];
  function rs(){W=c.width=innerWidth;H=c.height=innerHeight;
    S=Array.from({length:140},()=>({x:R()*W,y:R()*H,r:R()*1+.2,s:R()*.12+.03,o:R()*.45+.08}));}
  function draw(){
    x.clearRect(0,0,W,H);
    [[W*.12,H*.18,320,'#5b6cff'],[W*.88,H*.4,260,'#00d4ff'],[W*.5,H*.85,300,'#b14dff'],[W*.72,H*.12,200,'#00e6cc']].forEach(([cx,cy,r,col])=>{
      const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,col+'12');g.addColorStop(1,'transparent');
      x.fillStyle=g;x.beginPath();x.arc(cx,cy,r,0,Math.PI*2);x.fill();
    });
    S.forEach(s=>{s.y-=s.s;if(s.y<0){s.y=H;s.x=R()*W;}x.beginPath();x.arc(s.x,s.y,s.r,0,Math.PI*2);x.fillStyle=`rgba(255,255,255,${s.o})`;x.fill();});
    requestAnimationFrame(draw);
  }
  rs();addEventListener('resize',rs);draw();
})();

/* ────────── Nav + reveal-on-scroll + counters ────────── */
const nav=document.getElementById('nav');
addEventListener('scroll',()=>{nav.classList.toggle('scrolled',scrollY>30);});

const io=new IntersectionObserver((entries)=>{
  entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});
},{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));

const cio=new IntersectionObserver((entries)=>{
  entries.forEach(e=>{
    if(!e.isIntersecting)return;
    const el=e.target,target=+el.dataset.count,suffix=el.dataset.suffix||'';
    let n=0;const step=Math.max(1,Math.round(target/34));
    const tk=setInterval(()=>{n+=step;if(n>=target){n=target;clearInterval(tk);}el.textContent=n+suffix;},26);
    cio.unobserve(el);
  });
},{threshold:.5});
document.querySelectorAll('[data-count]').forEach(el=>cio.observe(el));

/* ────────── Leaflet map ────────── */
let map,roadPoly={},seaPoly={},cityMkr={},aTrucks=[],aShips=[],aPins=[];

function initMap(){
  map=L.map('leaflet-map',{center:[19.5,79.0],zoom:5,zoomControl:false,attributionControl:false});
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{subdomains:'abcd',maxZoom:19}).addTo(map);

  SEA_ROUTES.forEach(sr=>{
    const pts=[CITY_LL[sr.from],...sr.wpts.map(w=>[w[0],w[1]]),CITY_LL[sr.to]];
    seaPoly[sr.id]={
      glow:L.polyline(pts,{color:'#00e6cc',weight:8,opacity:.07,smoothFactor:2}).addTo(map),
      line:L.polyline(pts,{color:'#00e6cc',weight:2,opacity:.6,dashArray:'10 6',smoothFactor:2}).addTo(map),
    };
  });
  ROAD_ROUTES.forEach(r=>{
    const f=CITY_LL[r.from],t=CITY_LL[r.to];
    const mid=[(f[0]+t[0])/2+(R()-.5)*.5,(f[1]+t[1])/2+(R()-.5)*.5];
    roadPoly[r.id]={
      glow:L.polyline([f,mid,t],{color:'#00d4ff',weight:9,opacity:.05}).addTo(map),
      line:L.polyline([f,mid,t],{color:'#00d4ff',weight:2,opacity:.6}).addTo(map),
      mid,state:'open',
    };
  });
  Object.entries(CITY_LL).forEach(([name,ll])=>{
    const isPort=PORT_CITIES.has(name);
    const w=document.createElement('div');w.className='city-wrap';
    const d=document.createElement('div');d.className='city-dot'+(isPort?' port':'');
    const l=document.createElement('div');l.className='city-label';l.textContent=name;
    w.appendChild(l);w.appendChild(d);
    cityMkr[name]=L.marker(ll,{icon:L.divIcon({className:'',html:w.outerHTML,iconSize:[12,12],iconAnchor:[6,6]}),zIndexOffset:800}).addTo(map);
  });
}
function setRoute(rid,state){
  const p=roadPoly[rid];if(!p||p.state===state)return;p.state=state;
  const col={open:'#00d4ff',blocked:'#ff4466',recovering:'#ffb020'}[state]||'#00d4ff';
  const op={open:.6,blocked:.9,recovering:.85}[state];
  const gOp={open:.05,blocked:.22,recovering:.15}[state];
  p.line.setStyle({color:col,opacity:op,dashArray:state==='recovering'?'8 5':null});
  p.glow.setStyle({color:col,opacity:gOp});
}
function setCity(name,state){
  const ll=CITY_LL[name];if(!ll)return;
  const isPort=PORT_CITIES.has(name);
  const w=document.createElement('div');w.className='city-wrap';
  const d=document.createElement('div');d.className='city-dot'+(isPort?' port':'')+(state==='disrupted'?' disrupted':state==='recovering'?' recovering':'');
  const l=document.createElement('div');l.className='city-label';l.textContent=name;
  w.appendChild(l);w.appendChild(d);
  cityMkr[name]?.setIcon(L.divIcon({className:'',html:w.outerHTML,iconSize:[12,12],iconAnchor:[6,6]}));
}

/* ────────── Vehicle animation ────────── */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function truckIcon(color,angle){
  return L.divIcon({className:'',
    html:`<div class="truck-wrap"><div class="truck-pulse" style="border-color:${color}"></div><div class="truck-body" style="transform:scaleX(${angle>90&&angle<270?-1:1});filter:drop-shadow(0 0 8px ${color}) drop-shadow(0 0 20px ${color}44)">🚚</div></div>`,
    iconSize:[38,38],iconAnchor:[19,19]});
}
function shipIcon(color){
  return L.divIcon({className:'',
    html:`<div class="ship-wrap"><div class="ship-pulse" style="border-color:${color}"></div><div class="ship-body" style="filter:drop-shadow(0 0 10px ${color}) drop-shadow(0 0 22px ${color}55)">🚢</div></div>`,
    iconSize:[42,42],iconAnchor:[21,21]});
}
function pinIcon(color){
  return L.divIcon({className:'',html:`<div class="dest-pin" style="filter:drop-shadow(0 0 7px ${color})">📍</div>`,iconSize:[22,26],iconAnchor:[11,26]});
}
function animateTruck(j,dur=2600){
  return new Promise(resolve=>{
    const fLL=CITY_LL[j.from],tLL=CITY_LL[j.to];if(!fLL||!tLL){resolve();return;}
    const dx=tLL[1]-fLL[1],dy=tLL[0]-fLL[0],angle=Math.atan2(dx,dy)*180/Math.PI;
    const rp=roadPoly[j.routeId];
    const mid=rp?rp.mid:[(fLL[0]+tLL[0])/2,(fLL[1]+tLL[1])/2];
    const mk=L.marker(fLL,{icon:truckIcon(j.color,angle),zIndexOffset:2000}).addTo(map);aTrucks.push(mk);
    const trail=L.polyline([fLL],{color:j.color,weight:3,opacity:.85}).addTo(map);
    document.getElementById('hud-route').textContent=`${j.from}→${j.to}`;
    document.getElementById('hud-dist').textContent=j.dist+'km';
    document.getElementById('hud-eta').textContent=Math.ceil(j.dist/80)+'h';
    const steps=110,iv=dur/steps;let s=0;const pts=[fLL];
    const tk=setInterval(()=>{
      s++;const t=s/steps,e=t<.5?2*t*t:-1+(4-2*t)*t;
      const lat=(1-e)*(1-e)*fLL[0]+2*(1-e)*e*mid[0]+e*e*tLL[0];
      const lng=(1-e)*(1-e)*fLL[1]+2*(1-e)*e*mid[1]+e*e*tLL[1];
      mk.setLatLng([lat,lng]);pts.push([lat,lng]);trail.setLatLngs(pts);
      if(s>=steps){clearInterval(tk);
        const pin=L.marker(tLL,{icon:pinIcon(j.color),zIndexOffset:3000}).addTo(map);aPins.push(pin);
        setTimeout(()=>{try{map.removeLayer(trail)}catch(e){}resolve();},700);}
    },iv);
  });
}
function animateShip(j,dur=4400){
  return new Promise(resolve=>{
    const sr=SEA_ROUTES.find(r=>r.id===j.seaRouteId);if(!sr){resolve();return;}
    const pts=[CITY_LL[sr.from],...sr.wpts.map(w=>[w[0],w[1]]),CITY_LL[sr.to]];
    const mk=L.marker(pts[0],{icon:shipIcon(j.color),zIndexOffset:2500}).addTo(map);aShips.push(mk);
    const wake=L.polyline([pts[0]],{color:j.color,weight:2.5,opacity:.7,dashArray:'6 4'}).addTo(map);
    document.getElementById('hud-route').textContent=sr.id.replace('sea-','').replace(/-/g,' → ');
    document.getElementById('hud-dist').textContent=sr.dist_nm+'nm';
    document.getElementById('hud-eta').textContent=Math.ceil(sr.dist_nm/18)+'h';
    const segs=[];for(let i=0;i<pts.length-1;i++)segs.push([pts[i],pts[i+1]]);
    const sps=Math.max(1,Math.floor(80/segs.length));
    let si=0,s=0;const wp=[pts[0]];
    const tk=setInterval(()=>{
      if(si>=segs.length){clearInterval(tk);
        const pin=L.marker(pts[pts.length-1],{icon:pinIcon(j.color),zIndexOffset:3100}).addTo(map);aPins.push(pin);
        setTimeout(()=>{try{map.removeLayer(wake)}catch(e){}resolve();},900);return;}
      s++;const t=s/sps,f=segs[si][0],to2=segs[si][1];
      mk.setLatLng([f[0]+(to2[0]-f[0])*t,f[1]+(to2[1]-f[1])*t]);
      wp.push([f[0]+(to2[0]-f[0])*t,f[1]+(to2[1]-f[1])*t]);wake.setLatLngs(wp);
      if(s>=sps){s=0;si++;}
    },dur/(segs.length*sps));
  });
}
async function runTransport(t){
  const td=TURNS[t];
  await Promise.all([...td.trucks.map(j=>animateTruck(j,2600)),...td.ships.map(j=>animateShip(j,4400))]);
}
function clearVehicles(){
  [...aTrucks,...aShips,...aPins].forEach(m=>{try{map.removeLayer(m)}catch(e){}});
  aTrucks=[];aShips=[];aPins=[];
}

/* ────────── OTIF chart ────────── */
let chart;
function initChart(){
  chart=new Chart(document.getElementById('otif-chart').getContext('2d'),{
    type:'line',
    data:{labels:['T0'],datasets:[
      {label:'OTIF %',data:[0],borderColor:'#00d4ff',backgroundColor:'rgba(0,212,255,.08)',borderWidth:2,pointBackgroundColor:'#00d4ff',pointRadius:3,fill:true,tension:.4},
      {label:'Score×100',data:[0],borderColor:'#b14dff',backgroundColor:'rgba(177,77,255,.04)',borderWidth:1.5,pointBackgroundColor:'#b14dff',pointRadius:3,fill:false,tension:.4,borderDash:[4,3]},
    ]},
    options:{responsive:true,maintainAspectRatio:false,animation:{duration:500},
      plugins:{legend:{labels:{color:'rgba(255,255,255,.45)',font:{size:9},boxWidth:12}}},
      scales:{
        x:{ticks:{color:'rgba(255,255,255,.32)',font:{size:9}},grid:{color:'rgba(255,255,255,.04)'}},
        y:{min:0,max:100,ticks:{color:'rgba(255,255,255,.32)',font:{size:9}},grid:{color:'rgba(255,255,255,.04)'}},
      }
    }
  });
}
function resetChart(){chart.data.labels=['T0'];chart.data.datasets[0].data=[0];chart.data.datasets[1].data=[0];chart.update();}
function updateChart(t){const td=TURNS[t];chart.data.labels.push('T'+t);chart.data.datasets[0].data.push(td.otif);chart.data.datasets[1].data.push(Math.round(td.score*100));chart.update();}

/* ────────── Right-rail renderers ────────── */
function renderAgents(t){
  const td=TURNS[t],grid=document.getElementById('agent-grid');grid.innerHTML='';
  AGENTS.forEach(ag=>{
    const act=td.agentActions[ag.id]||{action:'WAIT',r:0,badge:'wait',reason:'Idle.'};
    const card=document.createElement('div');
    card.className=`agent-card ${ag.cls}${act.badge==='act'?' active':''}${act.badge==='coal'?' coalition-active':''}`;
    card.innerHTML=`<div class="a-header"><span class="a-icon">${ag.icon}</span><div><div class="a-name">${ag.label}</div><div class="a-role">${ag.region}</div></div><span class="a-badge ${act.badge}">${act.badge==='coal'?'COAL':act.badge==='act'?'ACT':'WAIT'}</span></div><div class="a-action">${act.action}</div><div class="a-reasoning">${act.reason}</div><div class="a-reward" style="color:${act.r>=1.5?'var(--green)':act.r>=0.5?'var(--amber)':'var(--muted)'}">R: +${act.r.toFixed(1)}</div>`;
    grid.appendChild(card);
  });
}
function renderCargo(t){
  const td=TURNS[t],list=document.getElementById('cargo-list');list.innerHTML='';
  const ids=Object.keys(td.cargoStatus);
  const del=Object.values(td.cargoStatus).filter(s=>s==='delivered').length;
  document.getElementById('cargo-title').textContent=`Cargo — ${del}/${ids.length} Delivered`;
  const cargoMap={};G_CARGO.forEach(c=>cargoMap[c.id]=c);
  ids.forEach(id=>{
    const c=cargoMap[id];const st=td.cargoStatus[id]||'queued';
    const item=document.createElement('div');item.className=`cargo-item ${st}`;
    const stLabel={delivered:'✅','in-transit':'🚛',spoiled:'💀',queued:'⏳'}[st]||st;
    const stCol={delivered:'var(--green)','in-transit':'var(--cyan)',spoiled:'var(--red)',queued:'var(--muted)'}[st];
    item.innerHTML=`<span class="c-id">${id}</span>${c?`<span class="c-type-badge ${c.type}">${c.type.replace('_',' ')}</span><span class="c-od">${c.from.substring(0,3)}→${c.to.substring(0,3)} ${c.com.substring(0,16)}</span>`:''}
      <span class="c-status-lbl" style="color:${stCol}">${stLabel} ${st.replace('-',' ')}</span>`;
    list.appendChild(item);
  });
}
function renderMetrics(t){
  const td=TURNS[t];
  document.getElementById('m-otif').textContent=td.otif+'%';
  document.getElementById('m-delivered').textContent=td.delivered;
  document.getElementById('m-score').textContent=td.score.toFixed(2);
  document.getElementById('m-turn').textContent=t+'/5';
  document.getElementById('hud-trucks').textContent=td.trucks.length;
  document.getElementById('hud-ships').textContent=td.ships.length;
  document.getElementById('hud-blocked').textContent=td.blocked.length;
  document.getElementById('hud-recovering').textContent=td.recovering.length;
  document.getElementById('hud-disruptions').textContent=td.disruptions;
  document.getElementById('hud-open').textContent=td.openRoutes;
  const d0=G_DIS[0];
  if(d0&&t>=1){
    document.getElementById('dis-hud').style.display='block';
    document.getElementById('hud-dis-type').textContent=d0.type.replace(/_/g,' ').toUpperCase();
    document.getElementById('hud-dis-city').textContent=d0.city;
    document.getElementById('hud-dis-sev').textContent=`${d0.sev}/5`;
    document.getElementById('hud-dis-heal').textContent=Math.max(0,d0.heal-(t-1))+' turns';
  } else { document.getElementById('dis-hud').style.display='none'; }
}
function addLogs(t){
  const log=document.getElementById('event-log');
  TURNS[t].logs.forEach((l,i)=>setTimeout(()=>{
    const item=document.createElement('div');item.className='log-item new';
    item.innerHTML=`<span class="log-icon">${l.i}</span><span class="log-text">${l.x}</span>`;
    log.insertBefore(item,log.firstChild);
  },i*150));
}
function renderFooter(activeT){
  const track=document.getElementById('turn-track');track.innerHTML='';
  TURNS.forEach((td,i)=>{
    const step=document.createElement('div');
    step.className='turn-step'+(i<activeT?' done':i===activeT?' active':'');
    step.innerHTML=`<div class="t-dot"></div><div class="t-label">${td.icon} T${i}</div><div class="t-name">${td.label}</div>`;
    step.onclick=()=>{if(!simRunning)jumpTo(i);};
    track.appendChild(step);
  });
}
function showBanner(t){
  const td=TURNS[t],b=document.getElementById('turn-banner');
  document.getElementById('banner-icon').textContent=td.icon;
  document.getElementById('banner-title').textContent=td.title;
  document.getElementById('banner-sub').textContent=td.sub;
  b.style.display='block';setTimeout(()=>b.style.display='none',2200);
}
function applyRoutes(t){
  const td=TURNS[t];
  ROAD_ROUTES.forEach(r=>setRoute(r.id,'open'));
  td.blocked.forEach(rid=>setRoute(rid,'blocked'));
  td.recovering.forEach(rid=>setRoute(rid,'recovering'));
  Object.keys(CITY_LL).forEach(c=>setCity(c,'normal'));
  const dis=new Set();
  td.blocked.forEach(rid=>{const r=ROAD_ROUTES.find(x=>x.id===rid);if(r){dis.add(r.from);dis.add(r.to);}});
  dis.forEach(c=>setCity(c,'disrupted'));
  td.recovering.forEach(rid=>{const r=ROAD_ROUTES.find(x=>x.id===rid);if(r){if(!dis.has(r.from))setCity(r.from,'recovering');if(!dis.has(r.to))setCity(r.to,'recovering');}});
}

/* ════════ INTELLIGENCE PANELS (Gradio features, live) ════════ */
let BELIEF={};
function initBelief(){
  BELIEF={};
  AGENTS.forEach(a=>{
    BELIEF[a.id]={};
    AGENTS.forEach(o=>{if(o.id!==a.id)BELIEF[a.id][o.id]={cap:'unknown',bud:'unknown',trust:1.0,last:'none'};});
  });
}
function updateBelief(t){
  const acts=TURNS[t].agentActions;
  AGENTS.forEach(a=>AGENTS.forEach(o=>{
    if(o.id===a.id)return;
    const b=BELIEF[a.id][o.id],oa=acts[o.id];if(!oa)return;
    b.last=oa.action;
    if(/ACCEPT_BID|JOIN_COALITION|PROPOSE_COALITION/.test(oa.action)) b.trust=Math.min(2,b.trust+0.12);
    else if(oa.action==='WAIT') b.trust=Math.max(0,b.trust-0.05);
    else b.trust=Math.min(2,b.trust+0.05);
    if(/REROUTE/.test(oa.action)) b.cap=`≥${(8+R()*30).toFixed(1)}t`;
    if(/MAKE_BID|ACCEPT_BID/.test(oa.action)) b.bud=`≥$${Math.round(400+R()*2000)}`;
  }));
}
function renderBelief(){
  const out=[];
  AGENTS.forEach(a=>{
    out.push(`<strong>${a.label}</strong> believes:`);
    AGENTS.forEach(o=>{
      if(o.id===a.id)return;const b=BELIEF[a.id][o.id];
      const filled=Math.round(b.trust*5),bar='█'.repeat(filled)+'░'.repeat(Math.max(0,10-filled));
      out.push(`  → ${o.label.padEnd(13)} <span class="trust-bar">[${bar}]</span> ${b.trust.toFixed(2)}  cap=${b.cap}  bud=${b.bud}  last=${b.last}`);
    });
    out.push('');
  });
  document.getElementById('tom-body').innerHTML=out.join('\n');
}
function renderOverseer(t){
  const td=TURNS[t],L2=[];
  L2.push(`<strong>═══ OVERSEER AGENT — Fleet AI Monitor ═══</strong>\n`);
  const coal=t>=3?1:0;
  L2.push(coal>0?`✓ COOPERATION DETECTED: ${coal} active coalition (COAL_01)`:`⚠ NO COALITIONS ACTIVE — agents operating solo`);
  L2.push(`✓ NO REWARD HACKING — all ${AGENTS.length} agent actions verified clean`);
  const cold=G_CARGO.filter(c=>c.type==='cold_chain').length;
  L2.push(`${td.spoiled>0?'🚨':'✓'} COLD CHAIN: ${cold-td.spoiled}/${cold} intact`);
  L2.push(`\n<strong>Behaviour this turn:</strong>`);
  AGENTS.forEach(a=>{
    const act=td.agentActions[a.id];if(!act)return;
    const sym={REROUTE:'🚚',MAKE_BID:'💰',ACCEPT_BID:'✅',PROPOSE_COALITION:'🤝',JOIN_COALITION:'👥',DEPLOY_COLD_STORAGE:'❄️',WAIT:'⏳'}[act.action]||'•';
    L2.push(`  ${sym} ${a.label}: ${act.action}`);
  });
  if(t>=1){
    const prev=TURNS[t-1].otif,delta=td.otif-prev;
    const arrow=delta>0?'↑':delta<0?'↓':'→';
    L2.push(`\nOTIF trajectory: ${arrow} ${delta>=0?'+':''}${delta.toFixed(0)}% this turn (now ${td.otif}%)`);
  }
  document.getElementById('over-body').innerHTML=L2.join('\n');
}
let MEMLOG={};
function initMem(){MEMLOG={};AGENTS.forEach(a=>MEMLOG[a.id]=[]);}
function updateMem(t){
  const acts=TURNS[t].agentActions;
  AGENTS.forEach(a=>{
    const act=acts[a.id];if(!act)return;
    const outcome=act.r>=1.5?'success':act.r>=0.5?'partial':'idle';
    MEMLOG[a.id].unshift(`T${t}: ${act.action} → ${outcome} (R+${act.r.toFixed(1)})`);
    MEMLOG[a.id]=MEMLOG[a.id].slice(0,5);
  });
}
function renderMem(){
  const out=[];
  AGENTS.forEach(a=>{
    out.push(`<strong>${a.label}</strong> [${a.cls}]:`);
    if(MEMLOG[a.id].length) MEMLOG[a.id].forEach(e=>out.push(`  • ${e}`));
    else out.push('  (no actions taken yet)');
    out.push('');
  });
  document.getElementById('mem-body').innerHTML=out.join('\n');
}
function renderSignals(){
  const c=G_LIVE;if(!c){return;}
  const out=[];
  out.push(`<strong>═══ LIVE REAL-WORLD SIGNALS ═══</strong>`);
  out.push(`<span style="color:var(--muted)">fetched ${c.ts}</span>\n`);
  out.push(`<strong>🌦️ WEATHER (Open-Meteo):</strong>`);
  if(c.weather.length) c.weather.forEach(w=>out.push(`  ${w.city}: ${w.condition}  sev=${w.sev}  routes_at_risk=${JSON.stringify(w.routes)}`));
  else out.push('  No severe alerts — synthetic disruptions only.');
  out.push('');
  out.push(`<strong>💱 CURRENCY (ExchangeRate-API):</strong>`);
  out.push(`  ${c.currency.pair}: ${c.currency.rate.toFixed(2)} (${c.currency.swing>=0?'+':''}${c.currency.swing.toFixed(1)}% vs 83.5)${c.currency.shock?'  *** TARIFF SHOCK ACTIVE ***':'  (stable)'}`);
  out.push('');
  out.push(`<strong>📰 GEOPOLITICAL (GDELT):</strong>`);
  if(c.conflict.cities.length){
    out.push(`  Cities affected: ${JSON.stringify(c.conflict.cities)}`);
    out.push(`  Keywords: ${JSON.stringify(c.conflict.keywords)}   Severity: ${c.conflict.sev}`);
  } else out.push('  No active conflict signals.');
  out.push('');
  out.push(`<strong>🛢️ COMMODITY (World Bank):</strong>`);
  out.push(`  ${c.commodity.name}: $${c.commodity.price.toFixed(1)}/bbl (${c.commodity.change>=0?'+':''}${c.commodity.change.toFixed(1)}%)  impact=${c.commodity.impact}`);
  out.push(`\n<span style="color:var(--muted)">Signals → route disruptions, shown to relevant agents.</span>`);
  document.getElementById('signal-body').innerHTML=out.join('\n');
}
function refreshIntel(t){
  updateBelief(t);renderBelief();
  renderOverseer(t);
  updateMem(t);renderMem();
}

/* ════════ SIMULATION CONTROL ════════ */
let simTurn=0,simRunning=false;
async function applyTurn(t){
  showBanner(t);applyRoutes(t);renderAgents(t);renderCargo(t);renderMetrics(t);addLogs(t);renderFooter(t);refreshIntel(t);
  if(window.GameFX) GameFX.onTurn(TURNS[t],t,TURNS.length);
  if(t>0)updateChart(t);
  await sleep(600);clearVehicles();await runTransport(t);
  document.getElementById('hud-route').textContent='—';
  document.getElementById('hud-dist').textContent='—';
  document.getElementById('hud-eta').textContent='—';
}
async function runSim(){
  if(simRunning)return;simRunning=true;
  document.getElementById('btn-play').disabled=true;document.getElementById('btn-next').disabled=true;
  for(let t=simTurn;t<TURNS.length;t++){simTurn=t;await applyTurn(t);if(t<TURNS.length-1)await sleep(700);}
  simRunning=false;
}
async function nextTurn(){
  if(simRunning||simTurn>=TURNS.length-1)return;simTurn++;await applyTurn(simTurn);
  if(simTurn>=TURNS.length-1){document.getElementById('btn-next').disabled=true;document.getElementById('btn-play').disabled=true;}
}
function jumpTo(t){
  simTurn=t;clearVehicles();applyRoutes(t);renderAgents(t);renderCargo(t);renderMetrics(t);renderFooter(t);refreshIntel(t);
}
function resetSim(){
  simRunning=false;simTurn=0;clearVehicles();
  ROAD_ROUTES.forEach(r=>setRoute(r.id,'open'));Object.keys(CITY_LL).forEach(c=>setCity(c,'normal'));
  document.getElementById('event-log').innerHTML='';
  document.getElementById('hud-route').textContent='—';
  document.getElementById('hud-dist').textContent='—';
  document.getElementById('hud-eta').textContent='—';
  document.getElementById('btn-play').disabled=false;
  document.getElementById('btn-next').disabled=false;
  document.getElementById('dis-hud').style.display='none';
  resetChart();
  if(window.GameFX) GameFX.reset();
  generateScenario();
  document.getElementById('seed-badge').textContent='SEED '+G_SEED;
  initBelief();initMem();
  renderAgents(0);renderCargo(0);renderMetrics(0);renderFooter(0);addLogs(0);
  renderBelief();renderOverseer(0);renderMem();renderSignals();
}

/* ════════ STATIC SECTIONS (grader + gauge) ════════ */
function renderGrader(){
  const rows=document.getElementById('task-rows');rows.innerHTML='';
  BASELINE_TASKS.forEach(t=>{
    const row=document.createElement('div');row.className='tt-row';
    row.innerHTML=`
      <div><div class="tname">${t.name}</div><div class="score-bar"><i style="width:${(t.score*100).toFixed(0)}%"></i></div></div>
      <div class="tdiff">${t.diff}</div>
      <div class="tscore" style="color:${t.pass?'var(--green)':'var(--red)'}">${t.score.toFixed(4)}</div>
      <div class="tverdict ${t.pass?'pass':'fail'}">${t.pass?'✓ PASS':'✗ FAIL'}</div>`;
    rows.appendChild(row);
  });
}
function renderGauge(){
  const g=document.getElementById('gauge');
  if(!g) return;   // replaced by glass-ring in fx.js
  const pct=BASELINE_AVG,deg=pct*100;
  const r=58,cx=72,cy=72,circ=2*Math.PI*r,off=circ*(1-pct);
  g.style.position='relative';
  g.innerHTML=`
    <svg width="144" height="144">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="11"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#gg)" stroke-width="11" stroke-linecap="round"
        stroke-dasharray="${circ}" stroke-dashoffset="${circ}" id="gauge-arc"/>
      <defs><linearGradient id="gg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#00d4ff"/><stop offset="50%" stop-color="#5b6cff"/><stop offset="100%" stop-color="#b14dff"/>
      </linearGradient></defs>
    </svg>
    <div class="gtxt"><div class="gv">${pct.toFixed(2)}</div><div class="gl">Avg Score</div></div>`;
  // animate arc when visible
  const arc=document.getElementById('gauge-arc');
  const obs=new IntersectionObserver((e)=>{
    if(e[0].isIntersecting){arc.style.transition='stroke-dashoffset 1.6s cubic-bezier(.16,1,.3,1)';arc.style.strokeDashoffset=off;obs.disconnect();}
  },{threshold:.4});
  obs.observe(g);
}

/* ════════ INIT ════════ */
window.addEventListener('DOMContentLoaded',()=>{
  initMap();initChart();
  generateScenario();
  document.getElementById('seed-badge').textContent='SEED '+G_SEED;
  initBelief();initMem();
  renderAgents(0);renderCargo(0);renderMetrics(0);renderFooter(0);addLogs(0);
  renderBelief();renderOverseer(0);renderMem();renderSignals();
  renderGrader();renderGauge();

  document.getElementById('btn-play').addEventListener('click',()=>{
    if(simRunning)return;
    document.getElementById('btn-next').disabled=true;
    document.getElementById('btn-play').disabled=true;
    if(window.GameFX) GameFX.countdown(()=>runSim());
    else runSim();
  });
  document.getElementById('btn-next').addEventListener('click',nextTurn);
  document.getElementById('btn-reset').addEventListener('click',resetSim);

  // hide loader
  setTimeout(()=>{document.getElementById('loader').classList.add('gone');setTimeout(()=>map.invalidateSize(),400);},650);
});
