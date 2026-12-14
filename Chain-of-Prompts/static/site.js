'use strict';
(()=>{
  const q=(s,e=document)=>e.querySelector(s);
  const all=(s,e=document)=>Array.from(e.querySelectorAll(s));
  const label=n=>n+(n===1?' click':' clicks');
  const scores=n=>'<b>'+n.toFixed(3)+'</b> AJI';
  const stopAll=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function install(r){
    const root=q('#'+r.tag+'-fields'),cols=all('.field',root);
    const [W,H]=r.dim,t=r.seeds.length;
    const replay=q('[data-replay="'+r.tag+'"]'),toggle=q('[data-toggle="'+r.tag+'"]');
    const progress=q('#'+r.tag+'-progress'),seek=q('input',progress);
    const sets=[];
    // Group the saved events by starting click and recursion round.
    for (const [i,d,x,y,id,human] of r.events) {
      if(!sets.length||sets.at(-1).i!==i||sets.at(-1).d!==d)sets.push({i,d,human,points:[],ids:[]});
      const a=sets.at(-1);a.points.push([x,y]);if(id)a.ids.push(id);
    }
    const strip=q('#'+r.tag+'-focus');
    let focus=-1;
    function magnify(index){
      const zoom=index===-1?1:4;
      focus=index;
      const [x,y]=r.seeds[Math.max(index,0)];
      const tx=Math.max(0,Math.min(1,(x/W*zoom-.5)/(zoom-1)))||0;
      const ty=Math.max(0,Math.min(1,(y/H*zoom-.5)/(zoom-1)))||0;
      root.style.setProperty('--origin',(tx*100)+'% '+(ty*100)+'%');
      root.classList.toggle('zoom',zoom>1);
      strip.hidden=index<0;
      q('span',strip).textContent=index<0?'':'Click '+(index+1)+' · 4× Detail in All Three Images';
      all('.pin',root).forEach(pin=>{
        const button=q('button',pin);
        const selected=+button.dataset.seed===index;
        button.setAttribute('aria-pressed',String(selected));
        button.setAttribute('aria-label',selected?'Show full field':'Magnify click '+(+button.dataset.seed+1)+' in all three images');
        pin.classList.toggle('picked',selected);
      });
    }
    for(const button of all('[data-seed]',root)){
      button.onclick=()=>{pause();magnify(focus===+button.dataset.seed?-1:+button.dataset.seed)};
    }
    q('button',strip).onclick=()=>{
      const prev=focus;magnify(-1);
      if(!raw)q('[data-seed="'+prev+'"]',cols[1]).focus({preventScroll:true});
    };
    root.addEventListener('keydown',e=>{if(e.key==='Escape')magnify(-1)});
    const final=sets.length;seek.max=final;
    let step=final,timer=null,raw=false;
    function paint(k,ids,dots=[],targets=[]){
      const c=q('canvas',cols[k]),g=c.getContext('2d');
      const set=r.masks[k===2?1:0];
      const index=new Uint16Array(W*H);
      for(const id of ids){
        if(id<=0)continue;
        const spans=set[id];
        for(let j=0;j<spans.length;j+=3){
          const start=spans[j]*W+spans[j+1];
          index.fill(id,start,start+spans[j+2]);
        }
      }
      const layer=g.createImageData(W,H),pixels=layer.data;
      const color=k===2?[0,145,126]:[28,76,177];
      for(let j=0;j<index.length;j++){
        const id=index[j];if(!id)continue;
        const edge=index[j-1]!==id||index[j+1]!==id||index[j-W]!==id||index[j+W]!==id;
        const pos=j*4;
        pixels[pos]=edge?255:color[0];pixels[pos+1]=edge?255:color[1];
        pixels[pos+2]=edge?255:color[2];pixels[pos+3]=edge?242:211;
      }
      g.putImageData(layer,0,0);
      // Yellow dots are measured user positions. Diamonds mark automatic prompts only.
      for(const [x,y] of dots){
        g.beginPath();g.arc(x,y,W*.0046,0,Math.PI*2);
        g.fillStyle='#ffdb3d';g.fill();g.strokeStyle='#18324e';g.lineWidth=W*.0024;g.stroke();
      }
      for(const [x,y] of targets){
        const D=W*.013;
        g.beginPath();g.moveTo(x,y-D);g.lineTo(x+D,y);g.lineTo(x,y+D);g.lineTo(x-D,y);g.closePath();
        g.lineWidth=W*.008;g.strokeStyle='#063840';g.stroke();
        g.lineWidth=W*.004;g.strokeStyle='#b0fff3';g.stroke();
      }
    }
    function base(i){
      const [n,val]=r.curve[i],part=r.sam.slice(0,n);
      paint(0,part.map(p=>p[2]),part.slice(t));
      q('.clicks',cols[0]).textContent=label(n);
      q('.protocol',cols[0]).textContent=n===r.sam.length?'Per Cell':n===t?'Initial Clicks Only':'Selected Budget';
      q('.aji',cols[0]).innerHTML=scores(val);
      q('canvas',cols[0]).setAttribute('aria-label','SAM3, '+label(n)+', AJI '+val.toFixed(3));
    }
    function display(){
      const done=step===final,block=sets[Math.min(step,final-1)];
      const seen=sets.slice(0,step+1),click=done?t:block.i+1;
      paint(2,seen.flatMap(x=>x.ids),[],done||block.human?[]:block.points);
      all('.pin',cols[2]).forEach((p,i)=>{
        p.hidden=i>=click;
        p.classList.toggle('current',!done&&block.human&&i===click-1);
      });
      q('.clicks',cols[2]).textContent=label(click);
      q('.protocol',cols[2]).textContent=done?(t===1?'Per Image':'Per Type'):block.human?'User Click '+click:'Search '+block.d;
      const sent=seen.reduce((n,v)=>n+v.points.length,0);
      q('.aji',cols[2]).innerHTML=done?scores(r.score):'<b>'+sent+'</b> '+(sent===1?'prompt':'prompts');
      const state=done?'Final masks · '+label(t):block.human?'User click '+click:'Click '+click+' · Search '+block.d;
      q('.progress-label',progress).textContent=state;
      seek.value=step;seek.setAttribute('aria-valuetext',state);
      q('canvas',cols[2]).setAttribute('aria-label','SAM3 + CoP, '+state);
      replay.textContent=timer!==null?'Pause':done?'Replay CoP':'Resume';
    }
    function pause(){
      clearTimeout(timer);timer=null;
      replay.textContent=step===final?'Replay CoP':'Resume';
    }
    function input(on){
      raw=on;root.classList.toggle('raw',on);
      toggle.setAttribute('aria-pressed',String(on));toggle.textContent=on?'Show Masks':'Show Input';
      if(on)pause();
    }
    function tick(){
      if(step===final){pause();display();return;}
      const delay=sets[step].human?850:sets[step].d===1?520:145;
      timer=setTimeout(()=>{step++;tick()},reduced.matches?Math.max(300,delay):delay);
      display();
    }
    stopAll.push(pause);
    toggle.onclick=()=>input(!raw);
    replay.onclick=()=>{
      if(timer!==null){pause();return}
      stopAll.forEach(stop=>stop());
      input(false);progress.hidden=false;
      magnify(-1);if(step===final)step=0;
      tick();
    };
    seek.oninput=()=>{pause();input(false);step=Number(seek.value);display()};
    q('button',progress).onclick=()=>{
      pause();input(false);step=final;display();progress.hidden=true;replay.focus({preventScroll:true});
    };
    paint(1,r.sam.slice(0,t).map(e=>e[2]));
    display();
    if(r.tag==='live'){base(r.curve.length-1);return;}
    const slider=q('#user-range'),curve=q('#curve'),end=r.curve.length-1;
    slider.max=end;slider.value=end;
    function plot(i){
      const width=Math.max(260,curve.clientWidth),h=120,x=n=>33+(n-t)/(r.sam.length-t)*(width-44),y=a=>108-171*a;
      curve.setAttribute('viewBox','0 0 '+width+' '+h);
      const [n,aji]=r.curve[i];
      const parts=[0,.25,.5].map(v=>'<path d="M33 '+y(v)+'H'+(width-10)+'" stroke="#d6dee4"/><text x="0" y="'+(y(v)+4)+'">'+v.toFixed(2)+'</text>');
      parts.push('<path d="M33 '+y(r.score)+'H'+(width-10)+'" stroke="#04786b" stroke-width="2" stroke-dasharray="5 4"/>');
      parts.push('<text x="36" y="14" class="label-teal">CoP · 3 clicks · 0.451 AJI</text>');
      parts.push('<polyline points="'+r.curve.map(([u,v])=>x(u)+','+y(v)).join(' ')+'" fill="none" stroke="#224f9b" stroke-width="2.5" stroke-linejoin="round"/>');
      parts.push('<path d="M'+x(n)+' '+y(aji)+'V108" stroke="#25467b"/><circle cx="'+x(n)+'" cy="'+y(aji)+'" r="5.5" stroke="#fff" stroke-width="2" fill="#164490"/>');
      curve.innerHTML=parts.join('');
    }
    function setBudget(i,user=true){
      if(user)input(false);
      const [n,aji]=r.curve[i];slider.value=i;
      const status='SAM3 · '+label(n)+' · '+aji.toFixed(3)+' AJI';
      q('#chart-score').textContent=status;slider.setAttribute('aria-valuetext',status);
      for(const b of all('[data-jump]'))b.setAttribute('aria-pressed',String(Number(b.dataset.jump)===n));
      plot(i);base(i);
    }
    slider.oninput=()=>setBudget(Number(slider.value));
    for(const b of all('[data-jump]'))b.onclick=()=>setBudget(r.curve.findIndex(e=>e[0]===+b.dataset.jump));
    curve.addEventListener('click',e=>{
      const n=t+(e.clientX-curve.getBoundingClientRect().left-33)/(curve.clientWidth-44)*(r.sam.length-t);
      const nearest=r.curve.reduce((a,row,i)=>Math.abs(row[0]-n)<Math.abs(r.curve[a][0]-n)?i:a,0);
      setBudget(nearest);
    });
    new ResizeObserver(()=>plot(+slider.value)).observe(curve);
    setBudget(end,false);
  }
  experiments.forEach(install);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll.forEach(stop=>stop())});
  const video=q('#player');
  // Standalone file previews need same-origin text tracks, even when the video plays locally.
  for(const el of all('track',video)){
    const id=el.kind==='chapters'?'vtt':'cc';
    el.src=location.protocol==='file:'?URL.createObjectURL(new Blob(
      [document.getElementById(id).textContent.trim()+'\n'],{type:'text/vtt'}
    )):el.dataset.url;
  }
  const english=q('track[kind=captions]',video).track;
  const spoken=q('#spoken');
  // Display spoken lines below the image so that neither the AJI nor the masks are covered.
  if(english.mode==='disabled')english.mode='hidden';
  function subtitle(){
    const cue=english.activeCues?.[0];
    const text=cue?.text||(video.currentTime<.2?english.cues?.[0]?.text:'');
    spoken.textContent=english.mode==='hidden'&&text?text:'';
  }
  english.addEventListener('cuechange',subtitle);
  video.textTracks.addEventListener('change',subtitle);
  video.addEventListener('seeked',subtitle);
  q('track[kind=captions]',video).addEventListener('load',subtitle);
  const chapters=all('.chapters a');
  for(const link of chapters)link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey)return;
    e.preventDefault();video.currentTime=Number(link.dataset.time);
    video.play().catch(()=>video.focus());
  };
  video.ontimeupdate=()=>{
    const current=chapters.filter(a=>+a.dataset.time<=video.currentTime).at(-1);
    chapters.forEach(a=>{if(a===current)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
  };
  let reset;
  q('#copy').onclick=async()=>{
    const code=q('#bibtexCode');let ok=false;
    try{await navigator.clipboard.writeText(code.textContent);ok=true}catch{
      const s=getSelection(),range=document.createRange();range.selectNodeContents(code);s.removeAllRanges();s.addRange(range);
      try{ok=document.execCommand('copy')}catch{}
      if(ok)s.removeAllRanges();
    }
    q('#copy-state').textContent=q('#copy').textContent=ok?'Copied':'Select & Copy';
    clearTimeout(reset);reset=setTimeout(()=>q('#copy').textContent='Copy BibTeX',2400);
  };
  document.documentElement.classList.add('ready');
})();
