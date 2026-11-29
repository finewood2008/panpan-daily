(() => {
  const $ = (id) => document.getElementById(id);
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const asset = (path) => `assets/${path}`;
  const featureIcon = (id) => asset(`ui-icons/${id}.webp`);
  const placeIcon = (item) => item.image ? asset(item.image) : featureIcon(item.id);
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  const places = [
    { id: 'photo', name: '大头贴铺', tip: '和潘潘拍一张四格合影', x: 25, y: 57, gate: 'secondhand', view: 'play' },
    { id: 'home', name: '潘潘小屋', tip: '去房间坐坐，翻一翻手记', x: 48, y: 39, gate: 'home', view: 'play' },
    { id: 'books', name: '二手漫画摊', tip: '去摊位翻漫画，和摊主聊聊', x: 45, y: 78, gate: 'stall', view: 'play' },
    { id: 'fortune', name: '潘半仙', tip: '抽一支签，听潘潘解签', x: 55, y: 75, gate: 'fortune', view: 'play' },
    { id: 'shop', name: '巷尾杂货铺', tip: '看看货架和生活小物', x: 68, y: 29, gate: 'pack', view: 'play' },
    { id: 'noodle', name: '巷口面馆', tip: '到面馆坐坐，也可以看短动画', image: 'panpan-2d/bowl-table.webp', x: 72, y: 65, gate: 'noodle', view: 'play' },
  ];
  const placeById = Object.fromEntries(places.map((item) => [item.id, item]));
  const playables = {
    photo: ['大头贴铺', '榕树旁', 'world/?visit=photo-studio'],
    fortune: ['潘半仙', '巷口算命摊', 'world/?visit=fortune-stall'],
    shop: ['巷尾杂货铺', '街坊铺子', 'world/?visit=variety-shop'],
    home: ['潘潘小屋', '二楼', 'world/?visit=home'],
    noodle: ['巷口面馆', '面馆放映角', 'world/?visit=noodle'],
    books: ['二手漫画摊', '路口', 'world/?visit=stall'],
    follow: ['跟着潘潘', '城中村', 'world/?visit=follow'],
    games: ['深圳浮生记', '游戏角 · 单机版', 'games/hustle/'],
    model: ['潘潘达 3D 角色', '小屋相册', 'models/'],
  };

  const viewport = $('scene-viewport');
  const art = $('map-art');
  const player = $('map-player');
  const drawer = $('drawer');
  const drawerBody = $('drawer-body');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 960px)');
  const stack = [];
  let focusFrom = null;
  let playerPosition = PanpanStreet.rest;
  let scheduledGate;
  let walkingAnimation;
  let currentDay = -1;
  let visited = new Set();

  function button(label, view, target = '', primary = false) {
    return `<button class="btn btn-${primary ? 'primary' : 'secondary'}" type="button" data-open="${view}" data-target="${target}">${escape(label)}</button>`;
  }

  function tile(image, title, desc, view, target = '') {
    return `<button class="tile" type="button" data-open="${view}" data-target="${target}">
      <img src="${image}" alt="" loading="lazy"><span class="tile-copy"><strong>${escape(title)}</strong>
      ${desc ? `<small>${escape(desc)}</small>` : ''}</span>
    </button>`;
  }

  const grid = (tiles) => `<div class="collection-grid">${tiles.join('')}</div>`;
  const { books, films, notes } = PanpanCatalog;
  const visitProgress = () => `今日足迹 ${visited.size} / ${places.length}`;
  const catalogs = {
    books: () => ['二手漫画摊', '漫画', grid(books.map((item) =>
      tile(item.cover, item.title, item.description, 'book', item.id)))],
    films: () => ['面馆放映角', '短动画', grid(films.map((item) =>
      tile(item.cover, item.title, '12 秒', 'film', item.id)))],
    notes: () => ['生活手记', '潘潘小屋', grid(notes.map((item) =>
      tile(item.cover, item.title, '', 'note', item.id)))],
    places: () => ['地点', '老街巷口', `<p class="place-progress" id="place-progress">${visitProgress()}</p>
      <div class="place-list">${places.map((item) => `
        <button type="button" class="place-row" data-travel="${item.id}"><img src="${placeIcon(item)}" width="44" height="44" alt="" loading="lazy">
        <span><strong>${escape(item.name)}</strong><small>${escape(item.tip)}</small></span>
        <small class="place-visited"${visited.has(item.id) ? '' : ' hidden'}>已到访</small>${icon('arrow')}</button>
      `).join('')}
        <button type="button" class="place-row" data-open="panpan"><img src="${featureIcon('follow')}" width="44" height="44" alt="" loading="lazy">
        <span><strong>潘潘现在</strong><small>看看他的近况</small></span>${icon('arrow')}</button>
      </div>`],
    panpan: () => ['潘潘现在', '城中村', `<div class="panpan-panel">
      <img src="${featureIcon('follow')}" width="70" height="70" alt="">
      <p id="panpan-status">${escape(PanpanGame.snapshot(PanpanTime.minuteNow()).label)}</p>
      ${button('跟着潘潘', 'play', 'follow', true)}
    </div>`],
  };

  function reader(view, id) {
    const entries = { book: books, film: films, note: notes }[view];
    const item = entries.find((entry) => entry.id === id);
    if (view === 'book') {
      const frames = item.frames.map(([src, alt, captions]) => `<figure>
        <img src="${src}" alt="${escape(alt)}" width="768" height="512" loading="lazy">
        <figcaption>${captions.map((text) => `<p>${escape(text)}</p>`).join('')}</figcaption></figure>`).join('');
      return [item.title, '二手漫画摊 · 四格漫画', `<div class="reader"><p class="reader-lead">${escape(item.description)}</p>
        <div class="reader-grid">${frames}</div></div>`];
    }
    if (view === 'film') {
      const captions = item.id === 'zaima' ? '<track kind="captions" src="assets/zaima/zaima-zh.vtt" srclang="zh" label="简体中文" default>' : '';
      return [item.title, '面馆放映角 · 12 秒短动画', `<div class="reader">
        <video src="${item.src}" poster="${item.cover}" controls playsinline preload="metadata">${captions}</video></div>`];
    }
    return [item.title, '潘潘小屋 · 生活手记', `<div class="reader"><img src="${item.cover}" alt="">
      <div class="letter">${item.paragraphs.map((text) => `<p>${escape(text)}</p>`).join('')}</div></div>`];
  }

  function clockPanel() {
    const minute = PanpanTime.minuteNow();
    const state = PanpanGame.snapshot(minute);
    const speeds = PanpanTime.speeds.map((speed) => `<button class="btn btn-secondary" type="button" data-speed="${speed}" aria-pressed="${PanpanTime.speedNow() === speed}">${speed}×</button>`);
    return ['巷子时间', '时间与日程', `<div class="clock-panel">
      <div><h3><span class="num">${PanpanTime.clockText(minute)}</span> · ${state.weatherName}</h3>
      <p>${PanpanTime.dayText(minute)} · ${state.periodName}</p></div>
      <div><h3>时间速度</h3><p>1× 时，现实 1 秒是巷子里的 1 分钟。</p>
      <div class="speed-row">${speeds.join('')}</div></div></div>`];
  }

  function renderView(restoreScroll = 0) {
    const { view, id } = stack.at(-1);
    let content;
    if (view === 'play') {
      const [title, location, src] = playables[id];
      const url = new URL(src, document.baseURI);
      if (url.pathname.endsWith('/world/')) {
        url.searchParams.set('embed', '1');
        url.searchParams.set('v', '20261130-scenes');
      }
      content = [title, location, `<iframe class="game-frame" title="${escape(title)}" src="${escape(url.href)}" allow="camera; fullscreen; autoplay"></iframe>`];
    } else if (view === 'clock') content = clockPanel();
    else if (view in catalogs) content = catalogs[view]();
    else content = reader(view, id);

    const [title, location, html] = content;
    $('drawer-title').textContent = title;
    $('drawer-location').textContent = location;
    drawerBody.innerHTML = html;
    drawerBody.scrollTop = restoreScroll;
    $('drawer-back').disabled = stack.length < 2;
    drawer.classList.toggle('embed', view === 'play');
    if (!drawer.open) drawer.showModal();
    $('drawer-close').focus({ preventScroll: true });
  }

  function openView(view, id = '') {
    const active = stack.at(-1);
    if (active) active.scroll = drawerBody.scrollTop;
    else focusFrom = document.activeElement;
    stack.push({ view, id, scroll: 0 });
    if (placeById[view]) registerVisit(view);
    if (view === 'play' && placeById[id]) registerVisit(id);
    renderView();
  }

  function closeDrawer() {
    stack.length = 0;
    if (drawer.open) drawer.close();
    drawerBody.replaceChildren();
    focusFrom?.focus({ preventScroll: true });
    focusFrom = null;
  }

  function back() {
    if (stack.length < 2) return closeDrawer();
    stack.pop();
    renderView(stack.at(-1).scroll);
  }

  const visitKey = () => `panpan.h5.visits.${currentDay}`;

  function loadVisits(day) {
    currentDay = day;
    try {
      const saved = JSON.parse(localStorage.getItem(visitKey())) || [];
      visited = new Set(saved.map((id) => id === 'films' ? 'noodle' : id).filter((id) => placeById[id]));
    } catch { visited = new Set(); }
  }

  function registerVisit(id) {
    if (visited.has(id)) return;
    visited.add(id);
    try { localStorage.setItem(visitKey(), JSON.stringify([...visited])); } catch {}
    renderVisits();
  }

  function renderVisits() {
    const summary = $('place-progress');
    if (!summary) return;
    summary.textContent = visitProgress();
    for (const row of drawerBody.querySelectorAll('.place-row[data-travel]')) {
      row.querySelector('.place-visited').hidden = !visited.has(row.dataset.travel);
    }
  }

  function renderTime() {
    const minute = PanpanTime.minuteNow();
    const state = PanpanGame.snapshot(minute);
    $('clock').textContent = PanpanTime.clockText(minute);
    $('weather').textContent = state.weatherName;
    const status = $('panpan-status');
    if (status) status.textContent = state.label;
    movePanpan(state.place);
    art.style.setProperty('--light', String(1 - (state.darkness || 0) * .35));
    art.style.setProperty('--saturation', String(1 - (state.rain || 0) * .22));
    if (currentDay !== state.day) {
      loadVisits(state.day);
      renderVisits();
    }
  }

  function panTo(x, immediate = false) {
    viewport.scrollTo({ left: art.offsetWidth * x / 100 - viewport.clientWidth / 2, behavior: immediate || motion.matches ? 'auto' : 'smooth' });
  }

  function updatePanControls() {
    const end = viewport.scrollWidth - viewport.clientWidth;
    document.querySelector('[data-pan="-1"]').disabled = viewport.scrollLeft <= 2;
    document.querySelector('[data-pan="1"]').disabled = viewport.scrollLeft >= end - 2;
  }

  function placePlayer(position) {
    player.style.left = `${position[0]}%`;
    player.style.top = `${position[1]}%`;
  }

  function travel(id) {
    const place = placeById[id];
    if (drawer.open) closeDrawer();
    const marker = $('map-pins').querySelector(`[data-travel="${id}"]`);
    if (compact.matches) panTo(place.x);
    registerVisit(id);
    marker.focus({ preventScroll: true });
    openView(place.view, id);
  }

  function movePanpan(scene) {
    const gate = scene === 'bathroom' ? 'home' : scene;
    if (gate === scheduledGate) return;
    const previous = scheduledGate;
    scheduledGate = gate;
    if (!previous) return;
    const route = PanpanStreet.route(playerPosition, gate);
    if (route.length < 2) return;

    walkingAnimation?.cancel();
    playerPosition = route.at(-1);
    placePlayer(playerPosition);
    if (motion.matches) {
      player.classList.remove('walking');
      $('map-status').textContent = '';
      return;
    }

    const place = places.find((item) => item.gate === gate);
    $('map-status').textContent = place ? `潘潘正走向${place.name}…` : '';
    player.classList.add('walking');
    walkingAnimation = player.animate(route.map(([x, y]) => ({ left: `${x}%`, top: `${y}%` })), {
      duration: Math.min(3800, 1200 + route.length * 150), easing: 'ease-in-out'
    });
    walkingAnimation.onfinish = () => {
      player.classList.remove('walking');
      $('map-status').textContent = '';
    };
  }

  $('map-pins').innerHTML = places.map((item) => `
    <button class="pin" type="button" data-travel="${item.id}" style="--x:${item.x}%;--y:${item.y}%;" aria-label="${item.name}">
      <span class="pin-symbol"><img src="${placeIcon(item)}" width="38" height="38" alt="" loading="lazy"></span><span class="pin-label" aria-hidden="true">${item.name}</span>
    </button>`).join('');

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.travel) return void travel(target.dataset.travel);
    if (target.dataset.open === 'map') return panTo(46.5);
    if (target.dataset.open) return openView(target.dataset.open, target.dataset.target);
    if (target.dataset.pan) {
      viewport.scrollBy({ left: Number(target.dataset.pan) * viewport.clientWidth * .68, behavior: motion.matches ? 'auto' : 'smooth' });
    }
    if (target.dataset.speed) {
      PanpanTime.setSpeed(Number(target.dataset.speed));
      renderView();
      renderTime();
    }
  });

  $('drawer-back').addEventListener('click', back);
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== drawerBody.querySelector('iframe')?.contentWindow) return;
    if (event.data === 'panpan:scene:notes') openView('notes');
    if (event.data === 'panpan:scene:films') openView('films');
    if (event.data === 'panpan:scene:model') openView('play', 'model');
  });
  $('drawer-close').addEventListener('click', closeDrawer);
  drawer.addEventListener('cancel', (event) => { event.preventDefault(); back(); });
  drawer.addEventListener('click', (event) => { if (event.target === drawer) closeDrawer(); });
  viewport.addEventListener('scroll', updatePanControls, { passive: true });
  viewport.addEventListener('keydown', (event) => {
    if (event.target !== viewport || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    viewport.scrollBy({ left: event.key === 'ArrowLeft' ? -100 : 100, behavior: motion.matches ? 'auto' : 'smooth' });
  });
  compact.addEventListener('change', () => {
    panTo(46.5, true);
    updatePanControls();
  });

  placePlayer(playerPosition);
  renderTime();
  setInterval(renderTime, 1000);
  requestAnimationFrame(() => {
    if (compact.matches) panTo(46.5, true);
    updatePanControls();
  });
})();
