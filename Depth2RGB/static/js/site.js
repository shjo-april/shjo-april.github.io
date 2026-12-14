(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = q => Array.from(document.querySelectorAll(q));
  const q = s => document.querySelector(s);
  const text = (node, value) => { node.textContent = value; };
  const swap = (img, path, alt) => { img.src=path; img.alt=alt; };
  function buttons(attr, action) {
    const items=all('[data-'+attr+']');
    items.forEach(b => b.addEventListener('click', () => {
      items.forEach(t=>t.setAttribute('aria-pressed',String(b===t)));
      action(b.dataset[attr]);
    }));
  }
  // Each model uses a pair of recorded outputs for one input (Fig. D8).
  const editors={
    flux:['FLUX.3-Klein','0.154 to 0.071','19.3 to 23.1 dB'],
    qwen:['Qwen-Image-2.1-Turbo','0.129 to 0.076','20.4 to 22.8 dB']
  };
  buttons('editor', key=>{
    const model=editors[key];
    const prefix='static/images/results/cup-'+key+'-';
    swap($('plain'),prefix+'rgb.webp',model[0]+' with RGB-only fine-tuning removes the hand.');
    swap($('guided'),prefix+'d2r.webp',model[0]+' with depth conditioning keeps the cup on the hand.');
    ['model','error','psnr'].forEach((x,i)=>text($(x),model[i]));
  });
  $('zoom').addEventListener('click',()=>{
    const on=$('cup').classList.toggle('zoomed');
    $('zoom').setAttribute('aria-pressed',String(on));
    text(q('#zoom span'),on?'Show Full Scene':'Inspect Contact');
  });

  const pair=$('pair'),split=$('split');
  let scene='bear',view='scene';
  const captions={
    bg:'Input Background (RGB)',before:'Background Depth',pred:'Stage-1 Composite Depth',
    rgb:'Output Composite Result (RGB)',gt:'Ground-Truth Composite Depth'
  };
  const scenes={
    bear:['a teddy bear on a rock','the empty rock',
          "The rock starts empty. The bear's head and paws appear in the predicted depth before the renderer adds the fur and shadow.",
          "Compare the head and paws with the target from the paired photograph. Full-frame Stage-1 AbsRel is 0.04386."],
    fork:['a fork on a patterned table','the empty tabletop',
          "The handle lies almost flat against the table. In the depth map, it is only slightly warmer than the surface below it.",
          "Compare the handle with the target from the paired photograph. Full-frame Stage-1 AbsRel is 0.01356."]
  };
  function position() {
    const x=Number(split.value), tilt=Math.min(36,x,100-x);
    pair.style.setProperty('--right',(x+tilt)+'%');
    pair.style.setProperty('--left',(x-tilt)+'%');
    pair.style.setProperty('--center',x+'%');
    all('.divider line').forEach(line=>{
      line.setAttribute('x1',x+tilt);
      line.setAttribute('x2',x-tilt);
    });
    all('.divider').forEach(e=>e.style.visibility=(x===0||x===100)?'hidden':'');
    all('.plane .first').forEach(el=>el.hidden=x<31);
    all('.plane .last').forEach(el=>el.hidden=x>69);
    split.setAttribute('aria-valuetext',x+'% depth, '+(100-x)+'% RGB');
  }
  function update() {
    const [object,bg,observation,target]=scenes[scene], path='static/images/'+scene+'/';
    const file=k=>path+k+'.webp';
    swap($('ref'),file('ref'),'Reference for '+object);
    swap($('mask'),file('mask'),'Placement mask for '+object);
    [['before',...(view==='scene'?['before','bg']:['pred','rgb'])],
     ['after',...(view==='scene'?['pred','rgb']:['gt','rgb'])]].forEach(([id,top,lower])=>{
      const parent=$(id);
      const set=(selector,k,label)=>{
        swap(parent.querySelector(selector),file(k),captions[k]+' showing '+(/^(before|bg)$/.test(k)?bg:object));
        text(parent.querySelector(label),captions[k]);
      };
      set('.upper',top,'.first');set('.lower',lower,'.last');
    });
    text($('scene-note'),view==='scene'?observation:target+' Both overlays use the same rendered RGB image.');
    position();
  }
  buttons('scene',name=>{scene=name;update();});
  buttons('view',name=>{view=name;split.value=view==='target'?100:50;update();});
  split.addEventListener('input',position);
  for(const [id,n] of [['rgb-mode',0],['depth-mode',100],['reset',50]]) {
    $(id).addEventListener('click',()=>{split.value=n;position();});
  }
  // Either image can be dragged. A mouse moves the split at once. A touch moves it only after a
  // sideways drag or on a tap, so that a vertical swipe still scrolls the page.
  for(const plane of all('.plane')){
    let pointer,grab;
    function drag(event){
      if(pointer!==event.pointerId)return;
      const r=plane.getBoundingClientRect(), x=(event.clientX-r.left)/r.width, y=(event.clientY-r.top)/r.height;
      split.value=Math.round(100*Math.min(1,Math.max(0,x+(y-.5)*Math.min(.72,2*x,2*(1-x)))));
      position();
    }
    plane.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      pointer=e.pointerId;plane.setPointerCapture(pointer);
      grab={x:e.clientX,y:e.clientY,live:e.pointerType==='mouse'||undefined};
      if(grab.live)drag(e);
    });
    plane.addEventListener('pointermove',e=>{
      if(pointer!==e.pointerId||!grab)return;
      if(grab.live===undefined){
        const dx=Math.abs(e.clientX-grab.x),dy=Math.abs(e.clientY-grab.y);
        if(Math.max(dx,dy)<10)return;
        grab.live=dx>dy;
      }
      if(grab.live)drag(e);
    });
    plane.addEventListener('pointerup',e=>{
      if(pointer===e.pointerId&&grab&&grab.live===undefined)drag(e);
    });
    plane.addEventListener('pointercancel',()=>{grab=undefined;});
    plane.addEventListener('lostpointercapture',()=>{pointer=undefined;grab=undefined;});
  }
  position();

  const marks=all('#maps img');
  const defaultMarks=marks.map(i=>[i.getAttribute('src'),i.alt]);
  const depthMarks=['input','paired-rgb','flux','d2r','paired'];
  const descriptions=['Bare background depth','','FLUX composite depth','Stage-1 Composite Depth','Ground-Truth Composite Depth estimated from the paired photograph'];
  buttons('map',mode=>{
    const change=mode==='change';
    marks.forEach((img,i)=>{
      if(i===1)return;
      const entry=change?defaultMarks[i]:['static/relative/'+depthMarks[i]+'-depth.webp',descriptions[i]];
      swap(img,...entry);
    });
    text($('input-cap'),change?'Input Background (RGB) + Mask':'Background Depth');
    text($('paired-cap'),change?'Paired Target':'Ground-Truth Composite Depth');
    all('#maps .values').forEach(x=>x.hidden=!change);
    $('maps').classList.toggle('absolute-depth',!change);
    $('change-key').hidden=!change;
    $('depth-key').hidden=change;
  });
  // Six decoded one-step estimates, indexed in paper order. No interpolation.
  const frames={"jointRGB": ["static/paper/jointRGB0.jpg", "static/paper/jointRGB1.png", "static/paper/jointRGB2.png", "static/paper/jointRGB3.jpg", "static/paper/jointRGB4.jpg", "static/paper/jointRGB5.jpg"], "jointDepth": ["static/paper/jointDepth0.jpg", "static/paper/jointDepth1.jpg", "static/paper/jointDepth2.jpg", "static/paper/jointDepth3.jpg", "static/paper/jointDepth4.jpg", "static/paper/jointDepth5.jpg"], "fixedRGB": ["static/paper/fixedRGB0.jpg", "static/paper/fixedRGB1.png", "static/paper/fixedRGB2.png", "static/paper/fixedRGB3.jpg", "static/paper/fixedRGB4.jpg", "static/paper/fixedRGB5.jpg"]};
  const times=['1.00','0.98','0.97','0.40','0.20','0.00'];
  let playing=false, timer=0, ticket=0, cache;
  const timeline=$('time'),play=$('play');
  function preload(){
    if(!cache) cache=Promise.all(Object.values(frames).flat().map(src=>{
      const pic=new Image();pic.src=src;
      return pic.decode().then(()=>pic);
    })).catch(()=>{cache=undefined;});
    return cache;
  }
  function stop(){
    clearTimeout(timer);ticket++;playing=false;
    text(play,'Replay Sampling');
  }
  function show(i){
    const final=i===5;
    for(const [key,list] of Object.entries(frames)) {
      const description=({jointRGB:'Joint RGB',jointDepth:'Joint depth',fixedRGB:'D2R RGB'})[key];
      swap($(key),list[i],description+' estimate at t = '+times[i]);
    }
    text($('j-caption'),final?'Chest Lifted off the Sand':'Joint RGB Estimate');
    text($('d-caption'),final?'Chest Rests on the Sand':'D2R RGB Estimate');
    $('j-caption').classList.toggle('loss',final);$('d-caption').classList.toggle('gain',final);
    timeline.value=i;timeline.setAttribute('aria-valuetext','t = '+times[i]);text($('t-value'),'t = '+times[i]);
  }
  timeline.addEventListener('input',()=>{stop();show(Number(timeline.value));});
  timeline.setAttribute('aria-valuetext','t = 0.00');
  play.addEventListener('click',async()=>{
    if(playing){stop();text(play,'Resume Sampling');return;}
    const from=Number(timeline.value);
    const run=++ticket;
    playing=true;text(play,'Pause Sampling');
    await preload();
    function tick(i){
      if(run!==ticket||!playing)return;
      show(i);if(i===5){stop();return;}
      timer=setTimeout(()=>tick(i+1),1000);
    }
    tick(from===5?0:from);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop();});

  const aliases={'#explorer':'#method','#results-stage1':'#predictors','#results-depth-backbones':'#backbones',
    '#results-stage2':'#stage2','#results-editors':'#editors','#results-cost':'#cost','#results-rgb':'#geometry',
    '#results-title':'#results','#presentation-title':'#presentation','#d2r-light-title':'#application',
    '#relative-background-title':'#relative-background-depth','#d2r-gallery-heading':'#gallery'};
  // Native fragment links leave every comparison in the document.
  function followLegacyLink(){
    const fragment = aliases[location.hash];
    if(fragment) $(fragment.slice(1))?.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',followLegacyLink);
  const video=$('presentation-player');
  // A page opened from disk cannot load the caption track, so the cues of static/media/english.vtt are repeated here.
  if(location.protocol==='file:') {
    const url=URL.createObjectURL(new Blob(["WEBVTT\n\n00:00:00.000 --> 00:00:02.300\nInput Background (RGB) shows the empty yard.\nCompare Background Depth with the ladder placement.\n\n00:00:02.300 --> 00:00:04.200\nStage-1 Composite Depth reveals the rails and rungs.\nThe yard remains visible through the gaps.\n\n00:00:04.200 --> 00:00:09.800\nStage-1 Composite Depth stays fixed as the RGB panel\nreplays all 28 estimates from the same run.\n\n00:00:09.800 --> 00:00:12.000\nOutput Composite Result (RGB) shows the ladder in the yard.\n\n00:00:12.000 --> 00:00:14.300\nThe reference cat is standing. Input Background (RGB)\nshows the floor where the placement mask is drawn.\n\n00:00:14.300 --> 00:00:16.200\nStage-1 Composite Depth shows the cat reclining on the floor.\n\n00:00:16.200 --> 00:00:21.800\nWith that depth held fixed, the eyes and fur become\ndistinct across 28 saved clean-image estimates.\n\n00:00:21.800 --> 00:00:24.000\nOutput Composite Result (RGB) shows the reclining cat.\n\n00:00:24.000 --> 00:00:35.000\nSupervising features of the completed scene reduces depth error\ninside the object and at its boundary. The same pattern holds\nwhen training is matched.\n\n00:00:35.000 --> 00:00:43.000\nA frozen decoder predicts Stage-1 Composite Depth once.\nThe renderer uses it to generate the Output Composite Result (RGB).\n\n00:00:43.000 --> 00:00:54.000\nSupplying depth helps. Training on depth structure and RGB-depth\nconsistency together gives the lowest error of the variants\nshown.\n\n00:00:54.000 --> 00:01:04.000\nWith one fixed renderer, Stage-1 Composite Depth improves\non heuristic fusion. Its full-frame advantage over a blank\ninput is inconclusive.\n\n00:01:04.000 --> 00:01:11.000\nFor the picture frame, compare Stage-1 Composite Depth with\nGround-Truth Composite Depth. Feature supervision has higher\ninterior and boundary error than decoded-depth supervision.\n"],{type:'text/vtt'}));
    video.querySelector('track').src=url;
  }
  for(const a of all('.presentation-chapters a')){
    a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      video.currentTime=Number(a.dataset.time);
      video.play().catch(()=>video.focus());
    });
  }
  video.addEventListener('timeupdate',()=>{
    const chapters=all('.presentation-chapters a');
    chapters.forEach((a,i)=>{
      if(video.currentTime>=Number(a.dataset.time) && (!chapters[i+1]||video.currentTime<Number(chapters[i+1].dataset.time)))a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    });
  });
  let reset;
  $('copy').addEventListener('click',async()=>{
    const code=$('citation-text');
    let copied=false;
    try {await navigator.clipboard.writeText(code.textContent);copied=true;}
    catch {
      const range=document.createRange();range.selectNodeContents(code);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      try{copied=document.execCommand('copy');}catch{}
      if(copied)selection.removeAllRanges();
    }
    const msg=copied?'Copied':'BibTeX Selected';
    text($('copy'),msg);text($('copied'),msg);clearTimeout(reset);
    reset=setTimeout(()=>text($('copy'),'Copy BibTeX'),2000);
  });
  // A vertical swipe that starts on a slider scrolls the page. The browser then cancels the
  // pointer, and the slider goes back to the value it had before the touch.
  for(const input of [split,timeline]){
    let before;
    input.addEventListener('pointerdown',e=>{before=e.pointerType==='touch'?input.value:undefined;});
    input.addEventListener('pointercancel',()=>{
      if(before!==undefined&&input.value!==before){input.value=before;input.dispatchEvent(new Event('input'));}
      before=undefined;
    });
  }
  document.documentElement.classList.add('ready');
  if(aliases[location.hash])requestAnimationFrame(followLegacyLink);
})();
