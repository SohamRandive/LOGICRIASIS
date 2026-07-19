'use strict';
/* ════════════════════════════════════════════════════════════════
   FX ENGINE — custom cursor, 3D tilt+glare, magnetic buttons,
   live-signal ticker. Auto-enhances elements by selector.
   ════════════════════════════════════════════════════════════════ */
(function(){
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* ── Custom cursor ── */
  if(fine){
    const dot=document.createElement('div'); dot.className='cursor-dot';
    const ring=document.createElement('div'); ring.className='cursor-ring';
    document.body.append(dot,ring);
    let dx=innerWidth/2,dy=innerHeight/2,rx=dx,ry=dy;
    addEventListener('mousemove',e=>{ dx=e.clientX;dy=e.clientY;
      dot.style.transform=`translate(${dx}px,${dy}px) translate(-50%,-50%)`; });
    addEventListener('mousedown',()=>ring.classList.add('press'));
    addEventListener('mouseup',()=>ring.classList.remove('press'));
    const hot='a,button,.ctl,.btn,.turn-step,.tt-row,.tilt';
    document.addEventListener('mouseover',e=>{ if(e.target.closest(hot)) ring.classList.add('hot'); });
    document.addEventListener('mouseout',e=>{ if(e.target.closest(hot)) ring.classList.remove('hot'); });
    (function loop(){ rx+=(dx-rx)*0.18; ry+=(dy-ry)*0.18;
      ring.style.transform=`translate(${rx}px,${ry}px) translate(-50%,-50%)`; requestAnimationFrame(loop); })();
  }

  /* ── 3D tilt + glare ── */
  function enhanceTilt(el,opts){
    opts=opts||{};
    const max=opts.max||10, depth=opts.depth!==false;
    el.classList.add('tilt'); if(depth) el.classList.add('depth');
    const glare=document.createElement('div'); glare.className='glare'; el.appendChild(glare);
    let raf=null;
    el.addEventListener('mousemove',e=>{
      const r=el.getBoundingClientRect();
      const px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height;
      const rotY=(px-0.5)*max*2, rotX=-(py-0.5)*max*2;
      glare.style.setProperty('--gx',(px*100).toFixed(1)+'%');
      glare.style.setProperty('--gy',(py*100).toFixed(1)+'%');
      if(raf)cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{
        el.style.transform=`perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(6px)`;
      });
    });
    el.addEventListener('mouseenter',()=>{el.classList.add('tilting');el.style.transition='transform .08s';});
    el.addEventListener('mouseleave',()=>{
      el.classList.remove('tilting');el.style.transition='transform .6s cubic-bezier(.16,1,.3,1)';
      el.style.transform='';
    });
  }
  if(!reduce){
    document.querySelectorAll('.reward-card,.flow-node,.panel,.hstat,.gpanel,.task-table').forEach(el=>enhanceTilt(el,{max:8}));
    // agent + metric cards get a tighter tilt; re-applied after dynamic render
    const tiltDynamic=()=>document.querySelectorAll('.agent-card:not(.tilt),.metric-card:not(.tilt),.reward-card:not(.tilt)').forEach(el=>enhanceTilt(el,{max:12,depth:false}));
    tiltDynamic();
    // agent grid re-renders each turn → observe and re-enhance
    const grid=document.getElementById('agent-grid');
    if(grid){ new MutationObserver(()=>tiltDynamic()).observe(grid,{childList:true}); }
  }

  /* ── Magnetic buttons ── */
  if(fine && !reduce){
    document.querySelectorAll('.btn,.ctl,.cta').forEach(b=>{
      b.classList.add('mag');
      b.addEventListener('mousemove',e=>{
        const r=b.getBoundingClientRect();
        const mx=(e.clientX-r.left-r.width/2)/r.width;
        const my=(e.clientY-r.top-r.height/2)/r.height;
        b.style.transform=`translate(${(mx*14).toFixed(1)}px,${(my*10).toFixed(1)}px)`;
      });
      b.addEventListener('mouseleave',()=>{ b.style.transform=''; });
    });
  }

  /* ── Glow border on key cards ── */
  document.querySelectorAll('.reward-card,.flow-node,.panel').forEach(el=>el.classList.add('glow-border'));

  /* ── Animated glass % ring (uses BASELINE_AVG) ── */
  const ringHost=document.getElementById('glass-ring-host');
  if(ringHost && typeof BASELINE_AVG!=='undefined'){
    const pct=BASELINE_AVG, r=74, c=2*Math.PI*r, off=c*(1-pct);
    ringHost.innerHTML=`
      <div class="glass-ring">
        <svg width="170" height="170" viewBox="0 0 170 170">
          <circle cx="85" cy="85" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>
          <circle id="gr-arc" cx="85" cy="85" r="${r}" fill="none" stroke="url(#grg)" stroke-width="9"
            stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}"/>
          <defs><linearGradient id="grg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#00d4ff"/><stop offset=".5" stop-color="#5b6cff"/><stop offset="1" stop-color="#b14dff"/>
          </linearGradient></defs>
        </svg>
        <div style="position:relative;text-align:center">
          <div class="gr-num">${pct.toFixed(2)}</div><div class="gr-lbl">Avg Score</div>
        </div>
      </div>`;
    const arc=document.getElementById('gr-arc');
    new IntersectionObserver(es=>{ if(es[0].isIntersecting){
      arc.style.transition='stroke-dashoffset 1.8s cubic-bezier(.16,1,.3,1)'; arc.style.strokeDashoffset=off;
    }},{threshold:.4}).observe(ringHost);
  }

  /* ── Live-signal ticker ── */
  const tickHost=document.getElementById('ticker-host');
  if(tickHost){
    const items=[
      ['🌦️','Open-Meteo','real-time weather → floods'],
      ['💱','ExchangeRate-API','USD/INR tariff shocks'],
      ['📰','GDELT 2.0','strike & protest signals'],
      ['🛢️','World Bank','crude-oil transport cost'],
      ['🛰️','Overseer','reward-hacking audit: clean'],
      ['🧠','Theory-of-Mind','trust · capacity · budget'],
      ['❄️','Cold-Chain','pharma integrity tracked'],
      ['🤝','Coalitions','fair reward-split convoys'],
    ];
    const one=items.map(i=>`<span class="ticker-item"><span class="pip"></span>${i[0]} <b>${i[1]}</b> — ${i[2]}</span>`).join('');
    tickHost.innerHTML=`<div class="ticker-track">${one}${one}</div>`;
  }
})();
