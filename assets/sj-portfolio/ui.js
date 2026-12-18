(() => {
  'use strict';
  const q = (s, root = document) => root.querySelector(s);
  const all = (s, root = document) => Array.from(root.querySelectorAll(s));
  const listen = (el, type, fn) => el.addEventListener(type, fn);
  const current = (el, value) => value ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current');
  const menu = q('#menu');
  const toggle = q('.menu-toggle');
  const isCV = document.body.classList.contains('cv');
  function showMenu(visible) {
    toggle.setAttribute('aria-expanded', String(visible));
    menu.classList.toggle('open', visible);
  }
  listen(toggle, 'click', () => showMenu(!menu.classList.contains('open')));
  listen(document, 'click', e => { if (!e.target.closest('.menu-toggle')) showMenu(false); });
  listen(document, 'keydown', e => {
    if (q('dialog[open]')) return;
    if (e.key === 'Escape' && menu.classList.contains('open')) {
      showMenu(false);
      toggle.focus();
    }
    if (e.key === '/' && !e.altKey && !e.ctrlKey && !e.metaKey &&
        !e.target.closest('input,textarea,select,[contenteditable]')) {
      e.preventDefault();
      const field = q('#term, #cv-search');
      if (!isCV) q('#publications').scrollIntoView({block:'start'});
      field.focus();
      field.select();
    }
  });
  const jump = q('#jump');
  const sections = all(isCV ? '.cv-main > section' : '#research,.part,#under-review,#preprints');
  const navLinks = all('#menu a,.index a');
  let pending = false;
  function followScroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      const belowHeader = q('.mast').getBoundingClientRect().bottom + (isCV && jump.offsetWidth ? q('.rail').offsetHeight : 0);
      let section = sections[0];
      for (const s of sections) {
        if (s.hidden) continue;
        const edge = s.getClientRects().length ? s : q('.group-title', s);
        if (edge?.getClientRects().length && edge.getBoundingClientRect().top <= belowHeader + 55) section = s;
      }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) section = sections.at(-1);
      let mainId = section.id;
      if (isCV && ['under-review','preprints'].includes(mainId)) mainId = 'publications';
      if (!isCV && mainId === 'preprints') mainId = 'under-review';
      navLinks.forEach(a => current(a, a.hash === '#' + (a.closest('.index') ? section.id : mainId)));
      if (jump && document.activeElement !== jump) jump.value = section.id;
      pending = false;
    });
  }
  listen(window, 'scroll', followScroll);
  listen(window, 'resize', followScroll);
  listen(window, 'load', followScroll);
  if (isCV) {
    buildCV();
  } else {
    const today = new Date();
    const years = today.getFullYear() - 2017 - Number(today < new Date(today.getFullYear(), 6, 10));
    if (years >= 9) q('#yearsAI').textContent = years + '+';
    buildLibrary();
    const map = q('[data-live-src]');
    if (map) listen(window, 'load', () => {
      const script = document.createElement('script');
      script.id = 'mapmyvisitors';
      script.src = map.dataset.liveSrc;
      script.async = true;
      script.onerror = () => {
        const message = document.createElement('p');
        message.className = 'map-error';
        message.textContent = 'The visitor map could not load. ';
        if (location.protocol === 'file:' || location.pathname.includes('/anonymous_materials/')) {
          const anchor = document.createElement('a');
          anchor.href = 'https://shjo-april.github.io/#visitor-map';
          anchor.textContent = 'View the Original Map';
          message.append(anchor);
        }
        q('#visitor-map').append(message);
      };
      q('#visitor-map').append(script);
    }, {once:true});
  }
  followScroll();

  function progress(input) {
    input.style.setProperty('--progress', 100 * input.valueAsNumber / Number(input.max) + '%');
  }

  function buildLab() {
    const cop = q('#cop'), depth = q('#d2r');
    const range = q('#reveal');
    const stop = typeof copRecord === 'object' ? buildRecording(copRecord) : () => {};
    function choose(id) {
      cop.hidden = id !== 'cop';
      depth.hidden = id !== 'd2r';
      if (cop.hidden) stop();
    }
    function reveal() {
      const value = range.valueAsNumber, pos = 2 * value - 50;
      progress(range);
      for (const [key, pct] of [['pos', pos], ['high', pos + 50], ['low', pos - 50]]) {
        depth.style.setProperty('--' + key, pct + '%');
      }
      const names = value <= 50 ? ['Input Background (RGB)', 'Output Composite Result (RGB)'] :
        ['Background Depth', 'Stage-1 Composite Depth'];
      all('figcaption span', depth).forEach((el, i) => {
        const line = names[i].split(' ');
        const first = line.shift();
        const br = document.createElement('br');
        br.className = 'small-split';
        el.replaceChildren(first + ' ', br, line.join(' '));
      });
      range.setAttribute('aria-valuetext', value === 100 ? 'Depth only' : value === 0 ? 'RGB only' : value + '% toward depth');
    }
    all('[data-depth]').forEach(btn => listen(btn,'click', () => { range.value = btn.dataset.depth; reveal(); }));
    listen(range,'input', reveal);
    reveal();
    return choose;
  }

  // Each mask is the recorded set of (row, start, length) runs. A zero ID adds no mask.
  function buildRecording({manual, seq, masks, points}) {
    const step = q('#step'), pair = q('#cop .pair'), play = q('.replay');
    const left = q('#manual').getContext('2d'), right = q('#auto').getContext('2d');
    q('img', right.canvas.parentElement).src = q('img', left.canvas.parentElement).src;
    const seeds = all('.seeds').map(box => points.map(([x, y]) => {
      const dot = document.createElement('i');
      dot.style.left = x / 10 + '%';
      dot.style.top = y / 10 + '%';
      box.append(dot);
      return dot;
    }));
    const zoom = all('.specimen').map(panel => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zoom-trigger';
      btn.setAttribute('aria-pressed','false');
      btn.setAttribute('aria-label','Zoom both tissue images at the same point');
      btn.title = 'Zoom both images';
      listen(btn,'click', e => setZoom(!pair.classList.contains('is-zoomed'), e));
      panel.append(btn);
      return btn;
    });
    function setZoom(active, e) {
      pair.style.setProperty('--cx', e?.detail ? e.offsetX / e.currentTarget.clientWidth * 100 + '%' : '50%');
      pair.style.setProperty('--cy', e?.detail ? e.offsetY / e.currentTarget.clientHeight * 100 + '%' : '50%');
      pair.style.setProperty('--magnification', active ? '2.5' : '1');
      pair.classList.toggle('is-zoomed', active);
      zoom.forEach(b => b.setAttribute('aria-pressed', String(active)));
    }
    listen(pair,'keydown', e => { if (e.key === 'Escape') setZoom(false); });
    function draw(ctx, runs, fill) {
      ctx.fillStyle = fill;
      for (let i = 0; i < runs.length; i += 3) ctx.fillRect(runs[i+1], runs[i], runs[i+2], 1);
    }
    let cursor = 0, humans = 0, autos = 0, found = 0;
    function render(n) {
      if (n < autos) {
        cursor = humans = autos = found = 0;
        for (const ctx of [left,right]) ctx.clearRect(0,0,1000,1000);
      }
      while (cursor < seq.length && (autos < n || seq[cursor][5])) {
        const [, , , , mask, human] = seq[cursor++];
        if (human) draw(left, manual[humans++], '#005591');
        else autos++;
        if (mask) {
          found++;
          draw(right, masks[mask], ['#006864e6','#009886e8','#006067ea','#007e76e8'][mask % 4]);
        }
      }
      seeds.forEach(group => group.forEach((dot, i) => dot.hidden = i >= humans));
      const plural = (number, unit) => number + ' ' + unit + (number === 1 ? '' : 's');
      q('#base-count').textContent = plural(humans, 'mask');
      q('#masks').textContent = plural(found, 'mask');
      left.canvas.setAttribute('aria-label', 'SAM3, ' + plural(humans,'mask'));
      right.canvas.setAttribute('aria-label', 'SAM3 with CoP, ' + plural(found,'mask'));
      q('#counts').textContent = plural(autos, 'auto prompt');
      q('#demo-note').textContent = plural(humans, 'human click') + ' · CoNSeP';
      step.value = autos;
      step.setAttribute('aria-valuetext', [plural(humans,'click'), plural(autos,'auto prompt'), plural(found,'mask')].join(', '));
      progress(step);
    }
    let frame = 0;
    const max = Number(step.max), icon = q('path',play), initial = icon.getAttribute('d');
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      q('span',play).textContent = autos === max ? 'Replay' : 'Play';
      icon.setAttribute('d', initial);
    }
    listen(play,'click', () => {
      if (frame) return stop();
      if (autos === max) render(0);
      const start = performance.now(), from = autos;
      q('span',play).textContent = 'Pause';
      icon.setAttribute('d','M8 5v14M16 5v14');
      function tick(now) {
        const n = Math.min(max, from + Math.floor(Math.max(0,now-start) / 29));
        if (n > autos) render(n);
        if (n === max) stop();
        else frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    });
    listen(step,'input', () => { render(step.valueAsNumber); stop(); });
    listen(document,'visibilitychange', () => { if (document.hidden) stop(); });
    render(step.valueAsNumber);
    return stop;
  }
  function buildLibrary() {
    const papers = all('.paper'), groups = all('.paper-group');
    const term = q('#term'), topic = q('#topic'), year = q('#year'), kind = q('#kind');
    const text = papers.map(p => (p.dataset.short + ' ' + p.dataset.alias + ' ' + p.textContent).toLowerCase().replace(/\s+/g,' '));
    const honor = q('#honor');
    const terms = [term, topic, year, kind, honor];
    const dialog = q('#viewer');
    function filter() {
      const words = term.value.toLowerCase().trim().split(/\s+/);
      let count = 0;
      papers.forEach((p,i) => {
        const data = p.dataset;
        p.hidden = !((!kind.value || data.status === kind.value) &&
          (!year.value || data.year === year.value) &&
          (!topic.value || data.kind.split(' ').includes(topic.value)) &&
          (!honor.value || data.badges.split(' ').includes(honor.value)) &&
          words.every(w => text[i].includes(w)));
        if (!p.hidden) count++;
      });
      for (const group of groups) {
        const subtotal = all('.paper:not([hidden])', group).length;
        q('.group-title span',group).textContent = subtotal;
        group.hidden = !subtotal;
        const summary = q('.honors',group);
        if (summary) summary.hidden = terms.some(el => el.value);
      }
      q('.found').hidden = terms.every(el => !el.value);
      q('#hits').textContent = count === 0 ? 'No matching papers' : count + ' of ' + papers.length + ' papers';
    }
    function resetRoleLink() {
      if (location.hash.startsWith('#role-')) history.replaceState(null,'','#publications');
    }
    listen(honor, 'input', resetRoleLink);
    function clear() {
      resetRoleLink();
      terms.forEach(i => i.value = '');
      filter();
    }
    for (const t of terms) listen(t,'input', filter);
    listen(term,'keydown', e => { if (e.key === 'Escape') { e.preventDefault(); clear(); } });
    listen(q('#reset-papers'),'click', () => { clear(); term.focus(); });
    const views = all('.layout button');
    const library = q('#publications');
    const root = document.documentElement;
    function setView(view) {
      root.classList.toggle('compact', view === 'compact');
      root.classList.toggle('figures', view === 'figures');
      views.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.view === view)));
    }
    const plainClick = e => !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
    views.forEach(btn => listen(btn,'click', () => {
      setView(btn.dataset.view);
      if (location.hash === '#figures' && btn.dataset.view !== 'figures') history.replaceState(null,'','#publications');
      if (btn.dataset.view === 'figures' && location.hash !== '#figures') history.replaceState(null,'','#figures');
    }));
    for (const a of all('.lead-highlights a:not([data-honor]), #menu a[href="#under-review"]')) listen(a,'click', e => {
      if (plainClick(e)) {clear();setView('plates');}
    });
    for (const a of all('a[data-topic], a[data-honor], a.all-figures')) listen(a,'click', e => {
      if (!plainClick(e)) return;
      e.preventDefault();
      clear();
      if (a.dataset.topic) topic.value = a.dataset.topic;
      if (a.dataset.honor) {honor.value = a.dataset.honor; kind.value = a.dataset.group;}
      const grid = a.classList.contains('all-figures');
      setView(grid ? 'figures' : 'plates');
      filter();
      history.pushState(null,'', grid ? '#figures' : '#publications');
      (grid ? library : q('.filters')).scrollIntoView();
      library.focus({preventScroll:true});
    });
    filter();
    if (!dialog.showModal) return;
    let index = 0, selection = [];
    const large = q('#big');
    const demo = q('.lab');
    const setup = buildLab();
    function showLab(key) {
      setup(key);
      demo.hidden = !key;
      large.hidden = !!key;
      const action = q('#study .demo-link');
      if (action) action.textContent = key ? 'Show Figure' : 'Interactive Demo';
      dialog.scrollTop = 0;
    }
    function display(i, demoKey = '') {
      index = (i + selection.length) % selection.length;
      const p = selection[index], img = q('.plate img',p);
      large.src = img.src;
      large.alt = img.alt;
      q('#paper-position').textContent = p.dataset.short + '  ·  ' + (index + 1) + ' / ' + selection.length;
      const copy = q('.pub-details',p).cloneNode(true);
      const title = q('h3',copy);
      q('.figure-name',copy).remove();
      title.textContent = title.textContent;
      title.id = 'study-title';
      const details = document.createElement('a');
      details.href = '#' + p.id;
      details.textContent = 'Paper Entry';
      details.className = 'entry-link';
      listen(details,'click', e => {
        if (!plainClick(e)) return;
        e.preventDefault();
        dialog.close();
        if (p.hidden) clear();
        setView('plates');
        history.pushState(null,'',details.hash);
        p.scrollIntoView();
      });
      q('.pub-line',copy).append(details);
      const action = q('.demo-link', copy);
      if (action) listen(action,'click', e => {
        if (!plainClick(e)) return;
        e.preventDefault();
        showLab(demo.hidden ? action.dataset.demo : '');
      });
      q('#study').replaceChildren(...copy.children);
      for (const btn of all('[data-prev],[data-next]',dialog)) btn.disabled = selection.length === 1;
      showLab(demoKey);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
    for (const a of all('.index-paper,.paper .plate,.paper .open-study,.paper .demo-link')) listen(a,'click', e => {
      if (!plainClick(e)) return;
      e.preventDefault();
      const isIndex = a.classList.contains('index-paper');
      const target = isIndex ? document.getElementById(a.hash.slice(1)) : a.closest('.paper');
      selection = isIndex ? papers : papers.filter(p => !p.hidden);
      display(selection.indexOf(target), a.dataset.demo);
    });
    listen(q('[data-close]'),'click', () => dialog.close());
    listen(q('[data-prev]'),'click', () => display(index - 1));
    listen(q('[data-next]'),'click', () => display(index + 1));
    listen(dialog,'click', e => { if (e.target === dialog) dialog.close(); });
    listen(dialog,'close', () => {
      showLab('');
      if (['#cop','#d2r'].includes(location.hash)) history.replaceState(null,'','#research');
    });
    listen(dialog,'keydown', e => {
      if (e.target.matches('input,select')) return;
      if (e.key === 'ArrowLeft') display(index - 1);
      if (e.key === 'ArrowRight') display(index + 1);
    });
    function visit() {
      const key = location.hash.slice(1);
      const dest = document.getElementById(key);
      const role = key.startsWith('role-') && [...honor.options].find(o => o.value && 'role-' + o.value === key);
      if (role) {
        terms.forEach(t => t.value = '');
        honor.value = role.value;
        setView('plates');
        filter();
        q('.filters').scrollIntoView({block:'start'});
      } else if (key === 'figures') {
        clear(); setView('figures'); library.scrollIntoView();
      } else if (key === 'cop' || key === 'd2r') {
        selection = papers;
        display(selection.findIndex(p => q('.demo-link[data-demo="'+key+'"]',p)), key);
      } else if (dest && dest.matches('.paper,.paper-group')) {
        if (dest.hidden) clear();
        setView('plates');
        dest.scrollIntoView();
      }
    }
    listen(window,'hashchange',visit);
    visit();
  }

  function buildCV() {
    const search = q('#cv-search'), body = q('.cv-main'), results = q('.result-nav');
    const details = q('#highlights details');
    let rows = [], selected = -1, openedBySearch = false;
    listen(q('#print'),'click', () => window.print());
    listen(jump,'change', () => {
      const id = jump.value;
      jump.blur();
      location.hash = id;
      document.getElementById(id).scrollIntoView({block:'start'});
    });
    function show(index) {
      if (!rows.length) return;
      if (selected >= 0) rows[selected].classList.remove('current');
      selected = (index + rows.length) % rows.length;
      rows[selected].classList.add('current');
      rows[selected].scrollIntoView({block:'center',behavior:'instant'});
      q('#matches').textContent = (selected + 1) + ' / ' + rows.length;
    }
    function highlight() {
      const query = search.value.toLowerCase().trim().replace(/\s+/g, ' ');
      for (const mark of rows) {
        const parent = mark.parentNode;
        mark.replaceWith(mark.textContent);
        parent.normalize();
      }
      if (openedBySearch) details.open = openedBySearch = false;
      rows = [];
      selected = -1;
      results.hidden = !query;
      if (!query) return;
      const iterator = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (iterator.nextNode()) {
        const n = iterator.currentNode;
        if (n.data.toLowerCase().replace(/\s/g,' ').includes(query) && !n.parentElement.closest('.roll,.pat-nav,.role-key,.brief-cv,.print-roll')) nodes.push(n);
      }
      for (const n of nodes) {
        if (details.contains(n) && !details.open) details.open = openedBySearch = true;
        const fragment = document.createDocumentFragment();
        let start = 0, ix;
        while ((ix = n.data.toLowerCase().replace(/\s/g,' ').indexOf(query, start)) !== -1) {
          const mark = document.createElement('mark');
          mark.textContent = n.data.slice(ix, ix + query.length);
          fragment.append(n.data.slice(start, ix), mark);
          rows.push(mark);
          start = ix + query.length;
        }
        fragment.append(n.data.slice(start));
        n.replaceWith(fragment);
      }
      // Allow searches for project names that are absent from official titles.
      const alias = {cop:'c5', d2r:'c1', rsepm:'preprint-1'}[query];
      for (const entry of all('.citation')) {
        if (entry.dataset.short.toLowerCase() !== query && entry.parentNode.id !== alias) continue;
        const label = q('.ttl',entry);
        if (!q('mark',label)) {
          const emphasis = document.createElement('mark');
          emphasis.textContent = label.textContent;
          label.replaceChildren(emphasis);
          rows.unshift(emphasis);
        }
      }
      for (const btn of all('[data-skip]')) btn.disabled = rows.length < 2;
      if (rows.length) show(0);
      else q('#matches').textContent = 'No matches';
    }
    listen(search,'input',highlight);
    listen(search,'keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); show(selected + (e.shiftKey ? -1 : 1)); }
      if (e.key === 'Escape') { e.preventDefault(); search.value = ''; highlight(); }
    });
    for (const btn of all('[data-skip]')) listen(btn,'click', () => show(selected + Number(btn.dataset.skip)));
  }
})();
