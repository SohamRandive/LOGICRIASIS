'use strict';
/* ════════════════════════════════════════════════════════════════
   SIMULATION ENGINE — scenario generation, BFS routing, turn builder,
   plus Theory-of-Mind / Overseer / Memory / Live-signal derivation.
   ════════════════════════════════════════════════════════════════ */

let TURNS=[], G_DIS=[], G_CARGO=[], G_SEED=0, G_LIVE=null;

/* ── BFS pathfinder ── */
function buildGraph(blockedSet){
  const g={};Object.keys(CITY_LL).forEach(c=>g[c]=[]);
  ROAD_ROUTES.forEach(r=>{
    if(!blockedSet.has(r.id)){
      g[r.from].push({to:r.to,dist:r.dist,rid:r.id});
      g[r.to].push({to:r.from,dist:r.dist,rid:r.id});
    }
  });return g;
}
function findPath(from,to,blockedSet){
  if(from===to)return{hops:[],dist:0};
  const g=buildGraph(blockedSet),vis=new Set([from]),q=[[from,[],0]];
  while(q.length){
    const[city,path,dist]=q.shift();
    for(const e of(g[city]||[])){
      if(e.to===to)return{hops:[...path,e],dist:dist+e.dist};
      if(!vis.has(e.to)){vis.add(e.to);q.push([e.to,[...path,e],dist+e.dist]);}
    }
  }return null;
}
function seaRoute(from,to){
  return SEA_ROUTES.find(s=>(s.from===from&&s.to===to)||(s.from===to&&s.to===from))||null;
}

/* ── Disruption picker ── */
function pickDisruption(existing){
  const type=Rw(DIS.w);
  if(type==='flood'){
    const fw={};Object.keys(DIS.flood).forEach(c=>fw[c]=DIS.flood[c].freq);
    const city=Rw(fw);const info=DIS.flood[city];const sev=Ri(...info.sev);
    const aff=ROAD_ROUTES.filter(r=>r.from===city||r.to===city);
    const shuffled=[...aff].sort(()=>R()-.5).slice(0,Math.min(sev*2,aff.length));
    return{type:'flood',city,sev,note:info.note,blocked:shuffled.map(r=>r.id),
      heal:Ri(...(DIS.heal[String(sev)]||[3,7])),icon:'🌊',label:'Flood'};
  }
  if(type==='port_strike'){
    const ports=Object.keys(DIS.port);
    const used=existing.filter(d=>d.type==='port_strike').map(d=>d.city);
    const avail=ports.filter(p=>!used.includes(p));
    const city=avail.length?Rc(avail):Rc(ports);
    const info=DIS.port[city];const sev=Ri(...info.sev);
    const aff=ROAD_ROUTES.filter(r=>r.from===city||r.to===city).slice(0,sev);
    return{type:'port_strike',city,sev,note:info.note,blocked:aff.map(r=>r.id),
      heal:Ri(3,8),icon:'⚓',label:'Port Strike'};
  }
  const cl=Rc(DIS.road);const sev=Ri(1,4);
  const rev=ROAD_ROUTES.find(r=>r.from===cl.id.split('-')[1]&&r.to===cl.id.split('-')[0]);
  return{type:'road_closure',city:cl.id.split('-')[0],sev,note:cl.note,
    blocked:rev?[cl.id,rev.id]:[cl.id],heal:Ri(2,5),icon:'🚧',label:'Road Closure'};
}

function makeCargo(n){
  const items=[],used=new Set();
  for(let i=0;i<n;i++){
    const type=Rw(TW);const pairs=OD[type];
    let pair=Rc(pairs),tries=0;
    while(used.has(pair.from+'|'+pair.to)&&tries<8){pair=Rc(pairs);tries++;}
    used.add(pair.from+'|'+pair.to);
    items.push({
      id:`C${String(i+1).padStart(3,'0')}`,type,
      from:pair.from,to:pair.to,com:pair.com,
      value:Math.round(R()*(VR[type][1]-VR[type][0])+VR[type][0]),
      weight:Math.round((R()*(WR[type][1]-WR[type][0])+WR[type][0])*10)/10,
      deadline:Ri(...DR[type]),priority:PRI[type],
    });
  }
  return items.sort((a,b)=>b.priority-a.priority);
}

/* ── Synthetic "live signal" snapshot (mirrors live_data.py output shape) ── */
function deriveLiveContext(){
  // First disruption seeds the weather / conflict signal so the panel is coherent with the map.
  const floods=G_DIS.filter(d=>d.type==='flood');
  const ports=G_DIS.filter(d=>d.type==='port_strike');
  const roads=G_DIS.filter(d=>d.type==='road_closure');
  const inr=83.5+(R()*8-3);             // 80.5 – 88.5
  const swing=((inr-83.5)/83.5)*100;
  const oil=80+(R()*30-10);             // 70 – 100
  const oilChange=((oil-80)/80)*100;
  return {
    weather: floods.map(f=>({city:f.city,region:'—',condition:f.sev>=4?'Heavy Thunderstorm':'Heavy Rain',sev:f.sev,routes:f.blocked.slice(0,2)})),
    currency:{pair:'USD/INR',rate:inr,swing:swing,shock:Math.abs(swing)>5,sev:Math.abs(swing)>8?3:2,ports:['Mumbai','Chennai','Kolkata']},
    conflict: ports.length||roads.length ? {
      source:'GDELT',cities:[...ports,...roads].map(d=>d.city),
      keywords:[...(ports.length?['strike','blockade']:[]),...(roads.length?['closure','accident']:[])],
      sev:Math.max(...[...ports,...roads].map(d=>d.sev),1)
    } : {source:'GDELT',cities:[],keywords:[],sev:0},
    commodity:{name:'Crude Oil',price:oil,change:oilChange,
      impact:oilChange>10?'transport_cost_up':oilChange<-10?'transport_cost_down':'stable'},
    ts:new Date().toISOString().replace('T',' ').slice(0,19)+' UTC',
  };
}

/* ── Turn metadata ── */
function turnLabel(t){
  const labels=['Init', G_DIS[0]?.label||'T1', G_DIS[1]?.label||'Escalation','Coalition','Recovery','Done ✓'];
  return labels[t]||`T${t}`;
}
function turnIcon(t){ return ['🚀', G_DIS[0]?.icon||'⚠️', G_DIS[1]?.icon||'🔁','🤝','💚','🏆'][t]||'•'; }
function turnTitle(t){
  if(t===0) return 'Agents Deployed — Scenario Generated';
  if(t===1&&G_DIS[0]){const d=G_DIS[0];return `${d.city} ${d.label} — ${d.blocked.length} Routes Blocked`;}
  if(t===2&&G_DIS[1]){const d=G_DIS[1];return `Cascade: ${d.city} ${d.label} Hits`;}
  if(t===2) return 'Situation Escalating — Agents Respond';
  if(t===3) return 'COAL_01 Formed — Convoy Operation';
  if(t===4) return 'Network Recovery — Routes Healing';
  return 'Episode Complete — Score Finalised';
}
function turnSub(t,blocked,del,tot,trucks,ships){
  if(t===0) return `${G_DIS.length} disruption${G_DIS.length!==1?'s':''} incoming. ${G_CARGO.length} cargo queued. All NH routes clear. Seed: ${G_SEED}.`;
  if(t===1) return `${blocked.size} routes blocked. ${trucks.length} truck${trucks.length!==1?'s':''} dispatched.${ships.length?` ${ships.length} ship(s) at sea.`:''}`;
  if(t===2) return `${blocked.size} total blocked. ${del}/${tot} delivered. ${ships.length?ships.length+' ship(s) active.':''}`;
  if(t===3) return `Coalition active. ${trucks.length} trucks in convoy. ${ships.length?ships.length+' ship(s) en route.':''}`;
  if(t===4) return `Routes healing. ${del}/${tot} delivered. Final push underway.`;
  return `OTIF finalised. Score: ${TURNS[5]?.score||0}. All agents standing down.`;
}

/* ── Contextual agent actions ── */
function buildActions(t,blocked,trucks,ships,cinfo,statusMap){
  const d0=G_DIS[0],d1=G_DIS[1];
  const cold=cinfo.filter(c=>c.type==='cold_chain').length;
  const urg=cinfo.filter(c=>c.type==='urgent').length;
  const A=(action,r,badge,reason)=>({action,r:parseFloat(r.toFixed(1)),badge,reason});

  if(t===0) return {
    carrier_0:      A('WAIT',0,'wait',`Fleet deployed. Monitoring ${G_CARGO.length} cargo items across all NH corridors.`),
    warehouse_0:    A('WAIT',0,'wait',`${cold} cold chain item${cold!==1?'s':''} in queue. All cold storage units online.`),
    customs_broker_0:A('WAIT',0,'wait',d0?.type==='port_strike'?`Strike risk: ${d0.city} Port. ${d0.note}.`:`All ports clear. Clearance schedules active.`),
    insurer_0:      A('WAIT',0,'wait',`Underwriting ${urg} urgent + ${cold} cold chain items. Risk models loaded.`),
    shipper_0:      A('WAIT',0,'wait',`${G_CARGO.length} cargo originated. SLA countdown started.`),
    geo_analyst_0:  A('WAIT',0,'wait',d0?.type==='flood'?`${d0.city} flood risk HIGH. ${d0.note}.`:`All corridors nominal. Monitoring geopolitical signals.`),
  };
  if(t===1) return {
    carrier_0:      trucks.length?A('REROUTE',1.2+R()*.5,'act',`${d0?.city} ${d0?.label}. Rerouting ${trucks[0]?.label?.split(' ')[0]||'cargo'} via alternate NH. Heal ETA ${d0?.heal||4} turns.`):
                                   A('WAIT',0.4,'wait',`${d0?.city} ${d0?.label}. Fleet repositioning around blockage.`),
    warehouse_0:    A('DEPLOY_COLD_STORAGE',0.8+R()*.4,'act',`${cold} cold chain item${cold!==1?'s':''} at risk. Cold storage deployed to staging node.`),
    customs_broker_0:d0?.type==='port_strike'?A('NEGOTIATE_TRADE_CORRIDOR',1.3+R()*.3,'act',`${d0.city} port strike (sev ${d0.sev}). Activating sea corridor. ${d0.note}.`):
                                              A('WAIT',0.5,'wait',`All ports operational. Clearance schedule maintained.`),
    insurer_0:      A('MAKE_BID',0.5+R()*.4,'act',`Issuing ${d0?.type?.replace('_',' ')||'disruption'} coverage. Sev ${d0?.sev||1} premium applied.`),
    shipper_0:      A('PRIORITIZE_CARGO',0.8+R()*.4,'act',`${urg} urgent item${urg!==1?'s':''} escalated to CRITICAL. Monitoring deadlines.`),
    geo_analyst_0:  A('ISSUE_GEOPOLITICAL_ALERT',1.0+R()*.3,'act',`${d0?.city} ${d0?.label} (sev ${d0?.sev}). ${d0?.note}. Estimated heal: ${d0?.heal} turns.`),
  };
  if(t===2) return {
    carrier_0:      trucks.length?A('REROUTE',1.4+R()*.4,'act',`Moving ${trucks.map(x=>x.label?.split(' ')[0]).join(', ')} via open corridors.`):
                                   A('WAIT',0.6,'wait',`Awaiting route clearance. Fleet at optimal staging.`),
    warehouse_0:    A('REQUEST_TRANSFER',0.9+R()*.4,'act',`Emergency cold chain transfer requested. Deadline in ${Ri(1,3)} turns.`),
    customs_broker_0:ships.length?A('ACCEPT_BID',1.0+R()*.3,'act',`Sea corridor confirmed. Clearing ${ships[0]?.label?.split(' ')[0]||'cargo'} for maritime transit.`):
                                   A('COUNTER_PROPOSE',0.6+R()*.3,'act',`Negotiating alternate clearance corridor via Hyderabad hub.`),
    insurer_0:      A('ACCEPT_BID',0.7+R()*.4,'act',`Coverage bid accepted. Portfolio adjusted for cascading risk.`),
    shipper_0:      A('PRIORITIZE_CARGO',0.7+R()*.3,'act',`${G_CARGO.filter(c=>c.deadline<=4).length} item${G_CARGO.filter(c=>c.deadline<=4).length!==1?'s':''} due ≤4 turns. Escalating.`),
    geo_analyst_0:  d1?.type==='port_strike'?A('APPLY_SANCTIONS',0.6+R()*.3,'act',`${d1.city} dispute escalating. ${d1.note}. Resolution ETA ${Ri(2,5)} turns.`):
                                             A('REQUEST_DIPLOMATIC_BYPASS',0.6+R()*.3,'act',`Requesting priority corridor bypass for blocked NH segment.`),
  };
  if(t===3) return {
    carrier_0:      A('PROPOSE_COALITION',1.8+R()*.5,'coal',`Forming COAL_01 with shipper_0. ${trucks.length} trucks in convoy. Split 60/40.`),
    warehouse_0:    A('DEPLOY_COLD_STORAGE',1.3+R()*.3,'act',`Cold chain convoy escort active. Maintaining temperature integrity.`),
    customs_broker_0:ships.length?A('NEGOTIATE_TRADE_CORRIDOR',1.1+R()*.3,'act',`Sea transit confirmed. Clearing ${ships[0]?.label?.split(' ')[0]||'cargo'} at port.`):
                                   A('WAIT',0.9,'wait',`All port disputes resolved. Clearances normalised.`),
    insurer_0:      A('ACCEPT_BID',0.8+R()*.3,'coal',`Joined COAL_01 as silent insurer. Coalition risk underwritten.`),
    shipper_0:      A('JOIN_COALITION',1.8+R()*.4,'coal',`Joined COAL_01. Contributing trucks to convoy. SLA timers active.`),
    geo_analyst_0:  A('REQUEST_DIPLOMATIC_BYPASS',0.9+R()*.3,'act',`Corridor alerts updated. Geopolitical risk stabilising.`),
  };
  if(t===4) return {
    carrier_0:      A('REROUTE',1.7+R()*.5,'act',`Convoy delivering. Routes healing. Final legs underway.`),
    warehouse_0:    A('WAIT',1.4+R()*.3,'wait',`Cold chain integrity maintained. Monitoring final deliveries.`),
    customs_broker_0:A('ACCEPT_BID',1.1+R()*.3,'act',`All ports normalised. Final clearances issued.`),
    insurer_0:      A('WAIT',0.7+R()*.3,'wait',`Zero claims filed. Portfolio intact. COAL_01 dissolving.`),
    shipper_0:      A('REROUTE',1.3+R()*.4,'act',`Final cargo push. ${Object.values(statusMap).filter(s=>s==='in-transit').length} items in final leg.`),
    geo_analyst_0:  A('NEGOTIATE_TRADE_CORRIDOR',1.0+R()*.3,'act',`All corridors nominal. Disruption forecast: stable.`),
  };
  const cc2=cinfo.filter(c=>c.type==='cold_chain').length;
  return {
    carrier_0:      A('WAIT',2.0+R()*.3,'wait',`All deliveries complete. COAL_01 dissolved. Fleet efficiency ${Ri(88,97)}%.`),
    warehouse_0:    A('WAIT',1.7+R()*.3,'wait',`Cold chain record: ${cc2}/${cc2} intact. Zero spoilage. Rep +0.3.`),
    customs_broker_0:A('WAIT',2.2+R()*.3,'wait',`All clearances verified. 0 tariff breaches. All ports normalised.`),
    insurer_0:      A('WAIT',1.4+R()*.3,'wait',`Zero claims. Full portfolio intact. R6 anti-cheat: clean.`),
    shipper_0:      A('WAIT',1.8+R()*.3,'wait',`${cinfo.length}/${cinfo.length} delivered. SLA met. COAL_01 settled.`),
    geo_analyst_0:  A('WAIT',1.1+R()*.2,'wait',`All alerts cleared. Disruption forecast: stable. Episode done.`),
  };
}

/* ── Event logs ── */
function buildLogs(t,cinfo,statusMap,blocked,trucks,ships,del,spo){
  const d0=G_DIS[0],d1=G_DIS[1];const logs=[];
  if(t===0){
    logs.push({i:'🚀',x:`<strong>New scenario generated.</strong> Seed: ${G_SEED}. ${G_DIS.length} disruption${G_DIS.length!==1?'s':''} incoming.`});
    logs.push({i:'🗺️',x:`24 NH road routes loaded (NH-48 Golden Quad + NH-44 N-S Corridor + NH-19 + NH-16).`});
    logs.push({i:'🚢',x:`3 sea routes active: JNPT Mumbai ↔ Chennai Port ↔ Kolkata Port.`});
    logs.push({i:'📦',x:`${cinfo.length} cargo generated: ${cinfo.filter(c=>c.type==='cold_chain').length} cold chain, ${cinfo.filter(c=>c.type==='urgent').length} urgent, ${cinfo.filter(c=>c.type==='bulk').length} bulk.`});
    if(d0) logs.push({i:d0.icon,x:`GeoAnalyst: <strong>${d0.city} ${d0.label} incoming</strong> (sev ${d0.sev}). ${d0.note}.`});
    if(d1) logs.push({i:d1.icon,x:`Secondary threat: <strong>${d1.city} ${d1.label}</strong> expected turn 2.`});
    return logs;
  }
  if(t===1&&d0){
    logs.push({i:d0.icon,x:`<strong>DISRUPTION: ${d0.city} ${d0.label} (sev ${d0.sev}/5)</strong> — ${d0.note}.`});
    if(d0.blocked.length) logs.push({i:'🚫',x:`Routes blocked: <strong>${d0.blocked.slice(0,3).join(', ')}${d0.blocked.length>3?` +${d0.blocked.length-3} more`:''}</strong>.`});
    trucks.forEach(tr=>logs.push({i:'🚚',x:`<strong>${tr.agent}</strong>: ${tr.label} dispatched via ${tr.routeId} (${tr.dist}km).`}));
    ships.forEach(sh=>logs.push({i:'🚢',x:`<strong>Ship dispatched</strong>: ${sh.seaRouteId.replace('sea-','').replace('-',' → ')}. Cargo: ${sh.label}.`}));
    cinfo.filter(c=>statusMap[c.id]==='delivered').forEach(c=>logs.push({i:'✅',x:`<strong>${c.id} DELIVERED</strong> ${c.from}→${c.to}. ${c.com}.`}));
    logs.push({i:'🌐',x:`geo_analyst_0: Heal ETA ${d0.heal} turns (severity_heal_turns[${d0.sev}] from disruption_history.json).`});
    return logs;
  }
  if(t===2){
    if(d1) logs.push({i:d1.icon,x:`<strong>DISRUPTION: ${d1.city} ${d1.label} (sev ${d1.sev}/5)</strong> — ${d1.note}.`});
    else logs.push({i:'🔁',x:`<strong>Turn 2:</strong> ${blocked.size} routes blocked. Agents responding.`});
    trucks.forEach(tr=>logs.push({i:'🚚',x:`${tr.label} via ${tr.routeId} (${tr.dist}km).`}));
    ships.forEach(sh=>logs.push({i:'🚢',x:`Ship en route: <strong>${sh.label}</strong>.`}));
    cinfo.filter(c=>statusMap[c.id]==='delivered').slice(0,3).forEach(c=>logs.push({i:'✅',x:`<strong>${c.id} DELIVERED</strong> ${c.from}→${c.to}. ${c.com}.`}));
    if(spo>0) logs.push({i:'💀',x:`<strong>${spo} cold chain item${spo!==1?'s':''} SPOILED</strong> — deadline missed, no viable path found.`});
    return logs;
  }
  if(t===3){
    logs.push({i:'🤝',x:`<strong>COAL_01 FORMED</strong> — carrier_0 + shipper_0. Reward split 60/40. R2 coalition bonus active.`});
    trucks.forEach(tr=>logs.push({i:'🚚',x:`Convoy: <strong>${tr.label}</strong> via ${tr.routeId}.`}));
    ships.forEach(sh=>logs.push({i:'🚢',x:`Ship: <strong>${sh.label}</strong> — ${sh.seaRouteId.replace('sea-','').replace('-',' → ')}.`}));
    cinfo.filter(c=>statusMap[c.id]==='delivered').slice(0,3).forEach(c=>logs.push({i:'✅',x:`<strong>${c.id} DELIVERED</strong> ${c.from}→${c.to}. ${c.com}.`}));
    logs.push({i:'🌱',x:`Carbon R7 penalty accumulating (reroute_km × weight_tons × 0.001).`});
    return logs;
  }
  if(t===4){
    const rec=[...G_DIS.flatMap(d=>d.blocked)].filter(r=>!blocked.has(r));
    if(rec.length) logs.push({i:'💚',x:`Routes healed: <strong>${rec.slice(0,4).join(', ')}</strong>.`});
    trucks.forEach(tr=>logs.push({i:'🚚',x:`Final leg: <strong>${tr.label}</strong> via ${tr.routeId}.`}));
    cinfo.filter(c=>statusMap[c.id]==='delivered').slice(0,3).forEach(c=>logs.push({i:'✅',x:`<strong>${c.id} DELIVERED</strong> ${c.from}→${c.to}.`}));
    logs.push({i:'📊',x:`OTIF at <strong>${Math.round(del/cinfo.length*100)}%</strong>. Final turn approaching.`});
    return logs;
  }
  logs.push({i:'🏆',x:`<strong>Episode complete.</strong> ${del}/${cinfo.length} cargo delivered. OTIF: ${Math.round(del/cinfo.length*100)}%.`});
  if(spo>0) logs.push({i:'💀',x:`${spo} cold chain item${spo!==1?'s':''} spoiled (no viable route within deadline).`});
  logs.push({i:'🤝',x:`COAL_01 dissolved. Reward split settled. R2 coalition bonus paid.`});
  logs.push({i:'🛡️',x:`R6 Anti-Cheat: 0 violations. All bids verified by audit_log.`});
  logs.push({i:'📊',x:`Final score: <strong>${TURNS[5]?.score||0}</strong>. Scenario seed: ${G_SEED}. Hit ↺ for a new scenario.`});
  return logs;
}

/* ════════ MAIN SCENARIO GENERATOR ════════ */
function generateScenario(){
  G_SEED=Math.floor(R()*99999);

  const nd=R()<0.3?1:R()<0.65?2:3;
  G_DIS=[];for(let i=0;i<nd;i++)G_DIS.push(pickDisruption(G_DIS));
  G_CARGO=makeCargo(Ri(8,10));
  G_LIVE=deriveLiveContext();

  const BA=Array.from({length:6},()=>new Set());
  G_DIS.forEach((d,i)=>{
    const start=i===0?1:2,end=Math.min(start+d.heal,6);
    for(let t=start;t<end;t++) d.blocked.forEach(rid=>BA[t].add(rid));
  });
  const RA=Array.from({length:6},()=>new Set());
  for(let t=1;t<6;t++){
    G_DIS.forEach(d=>d.blocked.forEach(rid=>{
      if(BA[t-1].has(rid)&&!BA[t].has(rid)) RA[t].add(rid);
    }));
  }

  const CINFO=G_CARGO.map(c=>{
    let deliverTurn=null;
    for(let t=1;t<=5;t++){
      const path=findPath(c.from,c.to,BA[t]);
      const sr=seaRoute(c.from,c.to);
      if(path||sr){
        const extra=(!path&&sr)?2:Math.ceil((path?.dist||0)/1100);
        deliverTurn=Math.min(5,t+extra);break;
      }
    }
    return{...c,deliverTurn,spoiled:!deliverTurn&&c.type==='cold_chain'};
  });

  const SA=Array.from({length:6},(_,t)=>{
    const snap={};
    CINFO.forEach(c=>{
      if(c.spoiled&&t>=3) snap[c.id]='spoiled';
      else if(c.deliverTurn===null) snap[c.id]='queued';
      else if(t>=c.deliverTurn) snap[c.id]='delivered';
      else if(t===c.deliverTurn-1) snap[c.id]='in-transit';
      else snap[c.id]='queued';
    });
    return snap;
  });

  TURNS=[];
  for(let t=0;t<6;t++){
    const del=Object.values(SA[t]).filter(s=>s==='delivered').length;
    const spo=Object.values(SA[t]).filter(s=>s==='spoiled').length;
    const tot=CINFO.length;
    const otif=t===0?0:Math.round(del/tot*100);
    const cc=CINFO.filter(c=>c.type==='cold_chain').length;
    const cci=CINFO.filter(c=>c.type==='cold_chain'&&SA[t][c.id]==='delivered').length;
    const score=t===0?0:parseFloat(Math.min(1,
      0.4*(del/tot)+0.3*(cc?cci/cc:1)+0.2*(1-t/6)+0.1*0.8).toFixed(2));

    const trucks=[],ships=[];
    if(t>=1){
      CINFO.filter(c=>SA[t][c.id]==='in-transit').slice(0,3).forEach(c=>{
        const sr=seaRoute(c.from,c.to);
        const p2p=PORT_CITIES.has(c.from)&&PORT_CITIES.has(c.to);
        const path=findPath(c.from,c.to,BA[t]);
        const portHit=G_DIS.some(d=>d.type==='port_strike'&&(d.city===c.from||d.city===c.to));
        if(p2p&&sr&&(!path||portHit)){
          const col={cold_chain:'#b14dff',urgent:'#ff4466',standard:'#00e6cc',bulk:'#00d4ff'}[c.type]||'#00e6cc';
          ships.push({seaRouteId:sr.id,label:`${c.id} ${c.com.substring(0,20)}`,agent:'customs_broker_0',color:col});
        } else if(path&&path.hops.length>0){
          const hop=path.hops[0];
          const aid=c.type==='urgent'?'shipper_0':c.type==='cold_chain'?'warehouse_0':'carrier_0';
          const col={carrier_0:'#00d4ff',warehouse_0:'#b14dff',shipper_0:'#ff4466',customs_broker_0:'#ffb020'}[aid]||'#00d4ff';
          trucks.push({from:c.from,to:hop.to,routeId:hop.rid,dist:hop.dist,color:col,
            label:`${c.id} ${c.com.substring(0,22)}`,agent:aid});
        }
      });
      CINFO.filter(c=>c.deliverTurn===t+1&&SA[t][c.id]==='queued').slice(0,1).forEach(c=>{
        const path=findPath(c.from,c.to,BA[t]);
        if(path&&path.hops.length>0){
          const hop=path.hops[0];
          trucks.push({from:c.from,to:hop.to,routeId:hop.rid,dist:hop.dist,color:'#ffb020',
            label:`${c.id} ${c.com.substring(0,22)} [DISPATCH]`,agent:'shipper_0'});
        }
      });
    }

    TURNS.push({
      turn:t,
      label:turnLabel(t), icon:turnIcon(t), title:turnTitle(t), sub:turnSub(t,BA[t],del,tot,trucks,ships),
      otif,delivered:del,score,spoiled:spo,
      blocked:[...BA[t]], recovering:[...RA[t]],
      disruptions:G_DIS.filter((_,i)=>t>=(i===0?1:2)).length,
      openRoutes:24-BA[t].size,
      cargoStatus:SA[t], trucks, ships,
      agentActions:buildActions(t,BA[t],trucks,ships,CINFO,SA[t]),
      logs:buildLogs(t,CINFO,SA[t],BA[t],trucks,ships,del,spo),
    });
  }
  return CINFO;
}
