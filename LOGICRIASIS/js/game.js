'use strict';
/* ════════════════════════════════════════════════════════════════
   GAME FX — cinematic, gamified layer over the simulation:
   launch countdown, delivery bursts + score pop-ups, screen shake,
   combo streaks, XP bar. Exposed as window.GameFX, called from app.js.
   ════════════════════════════════════════════════════════════════ */
(function(){
  const mapWrap=()=>document.querySelector('.map-wrap');

  function el(cls,host){const d=document.createElement('div');d.className=cls;(host||document.body).appendChild(d);return d;}

  /* ── Launch countdown overlay ── */
  function countdown(done){
    const mw=mapWrap(); if(!mw){done&&done();return;}
    const ov=el('mission-overlay',mw);
    const seq=['3','2','1','DEPLOY'];
    let i=0;
    ov.innerHTML=`<div class="mission-ring"></div><div class="mission-num">3</div><div class="mission-sub">MISSION START</div>`;
    const num=ov.querySelector('.mission-num');
    const step=()=>{
      if(i>=seq.length){ ov.classList.add('out'); setTimeout(()=>ov.remove(),500); done&&done(); return; }
      num.textContent=seq[i];
      num.classList.toggle('go', seq[i]==='DEPLOY');
      num.style.animation='none'; void num.offsetWidth; num.style.animation='mnum .7s cubic-bezier(.16,1,.3,1)';
      i++; setTimeout(step, seq[i-1]==='DEPLOY'?650:560);
    };
    step();
  }

  /* ── Screen shake on the map ── */
  function shake(intensity){
    const mw=mapWrap(); if(!mw) return;
    mw.style.setProperty('--shake',(intensity||6)+'px');
    mw.classList.remove('shaking'); void mw.offsetWidth; mw.classList.add('shaking');
    setTimeout(()=>mw.classList.remove('shaking'),520);
  }

  /* ── Disruption flash ── */
  function flash(color){
    const mw=mapWrap(); if(!mw) return;
    const f=el('crisis-flash',mw); f.style.background=`radial-gradient(circle at 50% 45%,${color||'rgba(255,68,102,.28)'},transparent 70%)`;
    requestAnimationFrame(()=>f.classList.add('on'));
    setTimeout(()=>{f.classList.remove('on');setTimeout(()=>f.remove(),400);},420);
  }

  /* ── Floating score pop-ups ── */
  function popup(text,color){
    const mw=mapWrap(); if(!mw) return;
    const p=el('score-pop',mw); p.textContent=text;
    p.style.color=color||'#00ff9d';
    p.style.left=(28+Math.random()*44)+'%';
    p.style.top=(34+Math.random()*30)+'%';
    requestAnimationFrame(()=>p.classList.add('rise'));
    setTimeout(()=>p.remove(),1500);
  }

  /* ── Delivery burst (expanding ring) ── */
  function burst(){
    const mw=mapWrap(); if(!mw) return;
    const b=el('deliver-burst',mw);
    b.style.left=(34+Math.random()*36)+'%';
    b.style.top=(36+Math.random()*28)+'%';
    requestAnimationFrame(()=>b.classList.add('go'));
    setTimeout(()=>b.remove(),900);
  }

  /* ── Combo streak ── */
  let combo=0, comboTimer=null;
  function bumpCombo(n){
    combo+=n; if(combo<2){return;}
    const mw=mapWrap(); if(!mw) return;
    let c=mw.querySelector('.combo-badge');
    if(!c){ c=el('combo-badge',mw); }
    c.innerHTML=`<span class="cx">×${combo}</span><span class="cl">COMBO</span>`;
    c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
    clearTimeout(comboTimer);
    comboTimer=setTimeout(()=>{combo=0;c&&c.remove();},2600);
  }

  /* ── XP / mission-progress bar ── */
  function xp(pct){
    const bar=document.getElementById('xp-fill'); if(bar) bar.style.width=Math.max(0,Math.min(100,pct))+'%';
    const lab=document.getElementById('xp-pct'); if(lab) lab.textContent=Math.round(pct)+'%';
  }

  let lastDelivered=0, lastDisrupt=0;
  function reset(){ combo=0; lastDelivered=0; lastDisrupt=0; xp(0);
    const mw=mapWrap(); mw&&mw.querySelectorAll('.combo-badge,.score-pop,.deliver-burst,.crisis-flash,.mission-overlay').forEach(n=>n.remove()); }

  /* ── Per-turn hook ── */
  function onTurn(td,t,maxTurns){
    // XP from OTIF
    xp(td.otif);
    // disruptions increased → crisis
    if(td.disruptions>lastDisrupt){ shake(9); flash('rgba(255,68,102,.30)'); popup('⚠ DISRUPTION','#ff4466'); }
    lastDisrupt=td.disruptions;
    // new deliveries → bursts + score + combo
    const newDel=td.delivered-lastDelivered;
    if(newDel>0){
      for(let i=0;i<Math.min(newDel,4);i++){ setTimeout(()=>{burst();popup('+1 DELIVERED','#00ff9d');},i*180); }
      bumpCombo(newDel);
      if(td.otif>=70) setTimeout(()=>popup('OTIF TARGET ✓','#00d4ff'),300);
    }
    lastDelivered=td.delivered;
    // spoilage
    if(td.spoiled>0 && t>=3 && lastDisrupt) { /* subtle */ }
    // finale
    if(t===maxTurns-1){ setTimeout(()=>{ flash('rgba(0,255,157,.22)'); popup('MISSION COMPLETE 🏆','#00ff9d'); },400); }
  }

  window.GameFX={countdown,shake,flash,popup,burst,bumpCombo,xp,onTurn,reset};
})();
