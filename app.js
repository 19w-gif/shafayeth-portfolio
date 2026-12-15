(function () {
  'use strict';

  const DATA = window.PORTFOLIO_DATA;
  if (!DATA) return;

  const root = document.documentElement;
  const finePointer = window.matchMedia('(pointer: fine)');
  const noHover = window.matchMedia('(hover: none)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktopNav = window.matchMedia('(min-width: 821px)');

  /* ---------- Safe Storage ---------- */
  function readStorage(kind, key) {
    try {
      const store = kind === 'session' ? window.sessionStorage : window.localStorage;
      return store ? store.getItem(key) : null;
    } catch {
      return null;
    }
  }

  function writeStorage(kind, key, value) {
    try {
      const store = kind === 'session' ? window.sessionStorage : window.localStorage;
      if (store) store.setItem(key, value);
    } catch {
      // Ignore blocked storage in sandboxed iframes or strict privacy modes.
    }
  }

  /* ---------- Small DOM helper ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function getFocusable(container) {
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((node) => node.offsetParent !== null);
  }

  /* ---------- Scroll Lock ---------- */
  const headerEl = document.querySelector('header');
  const mainEl = document.querySelector('main');
  const footerEl = document.querySelector('footer');
  const mobNav = document.getElementById('mobNav');
  const drawerBg = document.getElementById('drawerBg');
  const cvModalBg = document.getElementById('cvModalBg');
  const gateEl = document.getElementById('gate');

  function syncBodyScroll() {
    const locked =
      mobNav.classList.contains('open') ||
      drawerBg.classList.contains('open') ||
      cvModalBg.classList.contains('open') ||
      !gateEl.classList.contains('open');
    document.body.classList.toggle('no-scroll', locked);
  }

  function setBackgroundInert(isInert) {
    [headerEl, mainEl, footerEl].forEach((node) => {
      if (!node) return;
      if (isInert) {
        node.setAttribute('inert', '');
      } else {
        node.removeAttribute('inert');
      }
    });
  }

  /* ---------- Sound Effects (opt-in, gesture-safe) ---------- */
  let sfxOn = readStorage('local', 'sf_sfx') === '1';
  let actx = null;
  const sfxBtn = document.getElementById('sfxBtn');
  const sfxIconOn = document.getElementById('sfxIconOn');
  const sfxIconOff = document.getElementById('sfxIconOff');

  function renderSfxBtn() {
    sfxBtn.setAttribute('aria-pressed', String(sfxOn));
    sfxBtn.setAttribute(
      'aria-label',
      sfxOn ? 'Mute UI sound effects' : 'Enable UI sound effects'
    );
    sfxBtn.title = sfxOn ? 'Mute UI Sounds' : 'Enable UI Sounds';
    sfxIconOn.style.display = sfxOn ? 'block' : 'none';
    sfxIconOff.style.display = sfxOn ? 'none' : 'block';
  }

  function playTick(freq = 520, dur = 0.032, fromGesture = false) {
    if (!sfxOn) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!actx) {
        if (!fromGesture) return;
        actx = new AudioCtx();
      }
      if (actx.state === 'suspended') {
        if (!fromGesture) return;
        actx.resume().catch(() => {});
      }
      if (actx.state !== 'running') return;
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.03, actx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      osc.connect(gain);
      gain.connect(actx.destination);
      osc.start();
      osc.stop(actx.currentTime + dur);
    } catch {
      // Ignore audio errors on restricted devices.
    }
  }

  sfxBtn.addEventListener('click', () => {
    sfxOn = !sfxOn;
    writeStorage('local', 'sf_sfx', sfxOn ? '1' : '0');
    renderSfxBtn();
    if (sfxOn) playTick(580, 0.04, true);
  });
  renderSfxBtn();

  /* ---------- Splash Gate ---------- */
  const gateCounter = document.getElementById('gateCounter');
  const gateBtn = document.getElementById('gateEnterBtn');
  let gateTimer = null;

  function hideGateImmediately() {
    if (gateTimer) {
      window.clearInterval(gateTimer);
      gateTimer = null;
    }
    gateEl.classList.add('open');
    gateEl.setAttribute('aria-hidden', 'true');
    gateEl.setAttribute('inert', '');
    setBackgroundInert(false);
    syncBodyScroll();
  }

  function openGate() {
    playTick(680, 0.06, true);
    writeStorage('session', 'sf_entered', '1');
    root.setAttribute('data-gate-entered', '1');
    hideGateImmediately();
    const skipTarget = document.querySelector('.brand');
    if (skipTarget) skipTarget.focus({ preventScroll: true });
  }

  if (root.getAttribute('data-gate-entered') === '1' || readStorage('session', 'sf_entered') === '1') {
    hideGateImmediately();
  } else {
    setBackgroundInert(true);
    syncBodyScroll();
    gateBtn.focus({ preventScroll: true });

    if (reducedMotion.matches) {
      gateCounter.textContent = 'ARCHIVE READY 100';
    } else {
      let cnt = 0;
      gateTimer = window.setInterval(() => {
        cnt = Math.min(100, cnt + 5);
        gateCounter.textContent =
          cnt < 100
            ? 'PORTFOLIO ARCHIVE ' + String(cnt).padStart(3, '0')
            : 'ARCHIVE READY 100';
        if (cnt >= 100) {
          window.clearInterval(gateTimer);
          gateTimer = null;
        }
      }, 24);
    }
  }

  gateBtn.addEventListener('click', openGate);

  /* ---------- Theme Toggle ---------- */
  const themeBtn = document.getElementById('themeBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');

  function renderThemeBtn() {
    const isObsidian = root.getAttribute('data-theme') !== 'stone';
    themeBtn.setAttribute('aria-pressed', String(!isObsidian));
    themeBtn.setAttribute(
      'aria-label',
      isObsidian ? 'Switch to light stone theme' : 'Switch to dark obsidian theme'
    );
    themeBtn.title = isObsidian ? 'Switch to Stone theme' : 'Switch to Obsidian theme';
    themeIconSun.style.display = isObsidian ? 'block' : 'none';
    themeIconMoon.style.display = isObsidian ? 'none' : 'block';
  }

  themeBtn.addEventListener('click', () => {
    playTick(440, 0.03, true);
    const next = root.getAttribute('data-theme') === 'stone' ? 'obsidian' : 'stone';
    root.setAttribute('data-theme', next);
    writeStorage('local', 'sf_theme', next);
    renderThemeBtn();
    drawFxStaticIfReduced();
  });
  renderThemeBtn();

  /* ---------- Mobile Nav ---------- */
  const mobMenuBtn = document.getElementById('mobMenuBtn');

  function setMobNav(open) {
    mobNav.classList.toggle('open', open);
    mobMenuBtn.setAttribute('aria-expanded', String(open));
    mobMenuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (open) {
      mobNav.removeAttribute('inert');
    } else {
      mobNav.setAttribute('inert', '');
    }
    syncBodyScroll();
  }

  mobMenuBtn.addEventListener('click', () => {
    playTick(480, 0.03, true);
    setMobNav(!mobNav.classList.contains('open'));
  });

  mobNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMobNav(false));
  });

  desktopNav.addEventListener('change', (e) => {
    if (e.matches && mobNav.classList.contains('open')) setMobNav(false);
  });

  /* ---------- Dhaka Live Clock ---------- */
  const bdTimeEl = document.getElementById('bdTime');
  function updateClock() {
    try {
      const formatted = new Date().toLocaleTimeString('en-US', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      bdTimeEl.textContent = 'BD · ' + formatted;
    } catch {
      bdTimeEl.textContent = 'Asia/Dhaka';
    }
  }
  updateClock();
  window.setInterval(updateClock, 30000);

  /* ---------- Toast ---------- */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('show');
      toastTimer = null;
    }, 2400);
  }

  /* ---------- Copy Email (honest async + fallback) ---------- */
  async function copyEmail() {
    const email = DATA.profile.email;
    let copied = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(email);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = email;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      showToast('Copied ' + email);
    } else {
      showToast('Copy failed — email: ' + email);
    }
  }

  document.getElementById('footerEmailBtn').addEventListener('click', copyEmail);

  /* ---------- Custom Cursor (fine pointer only, sleeps when idle) ---------- */
  const cRing = document.getElementById('cRing');
  let cx = -200;
  let cy = -200;
  let rx = -200;
  let ry = -200;
  let cursorRaf = null;

  function stepCursor() {
    const dx = cx - rx;
    const dy = cy - ry;
    rx += dx * 0.2;
    ry += dy * 0.2;
    cRing.style.left = rx + 'px';
    cRing.style.top = ry + 'px';
    if (Math.hypot(dx, dy) > 0.15) {
      cursorRaf = window.requestAnimationFrame(stepCursor);
    } else {
      rx = cx;
      ry = cy;
      cRing.style.left = rx + 'px';
      cRing.style.top = ry + 'px';
      cursorRaf = null;
    }
  }

  function startCursorLoop() {
    if (!finePointer.matches || reducedMotion.matches) return;
    if (!cursorRaf) cursorRaf = window.requestAnimationFrame(stepCursor);
  }

  document.addEventListener('mousemove', (e) => {
    cx = e.clientX;
    cy = e.clientY;
    if (finePointer.matches && !reducedMotion.matches) {
      cRing.classList.add('visible');
      startCursorLoop();
    }
  });

  document.addEventListener('mouseleave', () => {
    cRing.classList.remove('visible', 'active');
    cRing.textContent = '';
  });

  function bindCursorTarget(node) {
    node.addEventListener('mouseenter', () => {
      if (!finePointer.matches || reducedMotion.matches) return;
      cRing.classList.add('active');
      cRing.textContent = node.dataset.cursor || '';
    });
    node.addEventListener('mouseleave', () => {
      cRing.classList.remove('active');
      cRing.textContent = '';
    });
  }

  document.querySelectorAll('[data-cursor]').forEach(bindCursorTarget);

  /* ---------- Background Constellation Canvas ---------- */
  const canvas = document.getElementById('fxCanvas');
  const ctx = canvas.getContext('2d');
  let nodes = [];
  let canvasW = 0;
  let canvasH = 0;
  let fxRaf = null;

  function resizeCanvas(forceInit = false) {
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    const widthChanged = Math.abs(nextW - canvasW) > 12;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvasW = nextW;
    canvasH = nextH;
    canvas.width = Math.floor(nextW * dpr);
    canvas.height = Math.floor(nextH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (forceInit || widthChanged || nodes.length === 0) {
      const count = nextW < 640 ? 22 : 36;
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * canvasW,
        y: Math.random() * canvasH,
        vx: (Math.random() - 0.5) * 0.36,
        vy: (Math.random() - 0.5) * 0.36,
      }));
    } else {
      nodes.forEach((n) => {
        if (n.x > canvasW) n.x = canvasW * Math.random();
        if (n.y > canvasH) n.y = canvasH * Math.random();
      });
    }
  }

  function drawFxFrame(advance) {
    ctx.clearRect(0, 0, canvasW, canvasH);
    const isDark = root.getAttribute('data-theme') !== 'stone';
    ctx.fillStyle = isDark ? 'rgba(217, 119, 69, 0.28)' : 'rgba(23, 21, 20, 0.16)';
    ctx.strokeStyle = isDark ? 'rgba(217, 119, 69, 0.11)' : 'rgba(23, 21, 20, 0.08)';
    ctx.lineWidth = 0.65;

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      if (advance) {
        a.x += a.vx;
        a.y += a.vy;
        if (a.x < 0 || a.x > canvasW) a.vx *= -1;
        if (a.y < 0 || a.y > canvasH) a.vy *= -1;
        const dx = cx - a.x;
        const dy = cy - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 140) {
          a.x -= dx * 0.007;
          a.y -= dy * 0.007;
        }
      }

      ctx.beginPath();
      ctx.arc(a.x, a.y, 1.7, 0, Math.PI * 2);
      ctx.fill();

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 115) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  function drawFxStaticIfReduced() {
    if (reducedMotion.matches && ctx) drawFxFrame(false);
  }

  function stopFxLoop() {
    if (fxRaf) {
      window.cancelAnimationFrame(fxRaf);
      fxRaf = null;
    }
  }

  function runFxLoop() {
    if (reducedMotion.matches || document.hidden) {
      stopFxLoop();
      if (reducedMotion.matches) drawFxFrame(false);
      return;
    }
    drawFxFrame(true);
    fxRaf = window.requestAnimationFrame(runFxLoop);
  }

  if (ctx) {
    resizeCanvas(true);
    runFxLoop();
    window.addEventListener('resize', () => {
      resizeCanvas(false);
      drawFxStaticIfReduced();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopFxLoop();
      } else {
        runFxLoop();
      }
    });
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches) {
        cRing.classList.remove('visible', 'active');
        stopFxLoop();
        drawFxFrame(false);
      } else {
        runFxLoop();
      }
    });
  }

  /* ---------- Portrait Stage (tilt on desktop, tap-for-color on touch) ---------- */
  const pStage = document.getElementById('portraitStage');
  pStage.addEventListener('mousemove', (e) => {
    if (reducedMotion.matches || !finePointer.matches) return;
    const r = pStage.getBoundingClientRect();
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 10;
    const rx = -((e.clientY - r.top) / r.height - 0.5) * 10;
    pStage.style.transform = `perspective(900px) rotateY(${ry}deg) rotateX(${rx}deg)`;
  });
  pStage.addEventListener('mouseleave', () => {
    pStage.style.transform = '';
  });
  pStage.addEventListener('click', () => {
    if (noHover.matches) {
      pStage.classList.toggle('color-on');
      playTick(500, 0.025, true);
    }
  });

  /* ---------- Coursework Tabs (DOM-safe from data.js) ---------- */
  const courseChips = document.getElementById('courseChips');
  const courseTabs = Array.from(document.querySelectorAll('.ptab[data-course-key]'));

  function showCourses(key, activeBtn) {
    const list = DATA.courses[key];
    if (!list) return;
    courseTabs.forEach((btn) => {
      const isActive = btn === activeBtn;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    clearChildren(courseChips);
    list.forEach((name) => courseChips.appendChild(el('span', 'chip', name)));
  }

  courseTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      playTick(560, 0.025, true);
      showCourses(btn.dataset.courseKey, btn);
    });
  });
  if (courseTabs[0]) showCourses('finance', courseTabs[0]);

  /* ---------- Doors & Case-Study Drawer (with focus trap & restore) ---------- */
  const dEyebrow = document.getElementById('dEyebrow');
  const dTitle = document.getElementById('dTitle');
  const dSub = document.getElementById('dSub');
  const dList = document.getElementById('dList');
  const dTags = document.getElementById('dTags');
  const dCloseBtn = document.getElementById('drawerCloseBtn');
  const drawerPanel = drawerBg.querySelector('.drawer');
  let activeDrawer = 0;
  let lastTrigger = null;

  function renderDrawer(idx) {
    const spec = DATA.doors[idx];
    if (!spec) return;
    activeDrawer = idx;
    dEyebrow.textContent = spec.eyebrow;
    dTitle.textContent = spec.title;
    dSub.textContent = spec.sub;

    clearChildren(dList);
    spec.items.forEach((item) => dList.appendChild(el('li', '', item)));

    clearChildren(dTags);
    spec.tags.forEach((tag) => dTags.appendChild(el('span', 'chip', tag)));
  }

  function openDrawer(idx, triggerEl) {
    playTick(620, 0.04, true);
    if (triggerEl) lastTrigger = triggerEl;
    renderDrawer(idx);
    drawerBg.classList.add('open');
    drawerBg.removeAttribute('inert');
    syncBodyScroll();
    dCloseBtn.focus({ preventScroll: true });
  }

  function closeDrawer() {
    if (!drawerBg.classList.contains('open')) return;
    drawerBg.classList.remove('open');
    drawerBg.setAttribute('inert', '');
    syncBodyScroll();
    if (lastTrigger) {
      lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    }
  }

  const doorCasings = Array.from(document.querySelectorAll('.door-casing'));
  doorCasings.forEach((casing, idx) => {
    const hitBtn = casing.querySelector('.door-hit');
    if (!hitBtn) return;

    hitBtn.addEventListener('click', () => {
      if (noHover.matches && !casing.classList.contains('touch-open')) {
        doorCasings.forEach((d) => d.classList.remove('touch-open'));
        casing.classList.add('touch-open');
        playTick(360, 0.03, true);
        return;
      }
      openDrawer(idx, hitBtn);
    });

    casing.addEventListener('mouseenter', () => playTick(360, 0.02, false));
  });

  document.addEventListener('click', (e) => {
    if (!noHover.matches) return;
    if (!e.target.closest('.door-casing')) {
      doorCasings.forEach((d) => d.classList.remove('touch-open'));
    }
  });

  dCloseBtn.addEventListener('click', closeDrawer);
  drawerBg.addEventListener('click', (e) => {
    if (e.target === drawerBg) closeDrawer();
  });
  document.getElementById('prevDrawerBtn').addEventListener('click', () => {
    playTick(520, 0.03, true);
    renderDrawer((activeDrawer - 1 + DATA.doors.length) % DATA.doors.length);
  });
  document.getElementById('nextDrawerBtn').addEventListener('click', () => {
    playTick(560, 0.03, true);
    renderDrawer((activeDrawer + 1) % DATA.doors.length);
  });

  /* ---------- CV Modal (with focus trap & restore) ---------- */
  const cvCloseBtn = document.getElementById('cvCloseBtn');
  const cvSheet = cvModalBg.querySelector('.cv-sheet');

  function openCv(triggerEl) {
    playTick(640, 0.035, true);
    setMobNav(false);
    if (triggerEl) lastTrigger = triggerEl;
    cvModalBg.classList.add('open');
    cvModalBg.removeAttribute('inert');
    syncBodyScroll();
    cvCloseBtn.focus({ preventScroll: true });
  }

  function closeCv() {
    if (!cvModalBg.classList.contains('open')) return;
    cvModalBg.classList.remove('open');
    cvModalBg.setAttribute('inert', '');
    syncBodyScroll();
    if (lastTrigger) {
      lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    }
  }

  document.querySelectorAll('[data-open-cv]').forEach((btn) => {
    btn.addEventListener('click', () => openCv(btn));
  });
  cvCloseBtn.addEventListener('click', closeCv);
  document.getElementById('cvPrintBtn').addEventListener('click', () => window.print());
  cvModalBg.addEventListener('click', (e) => {
    if (e.target === cvModalBg) closeCv();
  });

  /* ---------- Global Keyboard Handling (Escape, Drawer Arrows, Focus Trap) ---------- */
  function trapTabKey(e, container) {
    const items = getFocusable(container);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (cvModalBg.classList.contains('open')) {
        closeCv();
      } else if (drawerBg.classList.contains('open')) {
        closeDrawer();
      } else if (mobNav.classList.contains('open')) {
        setMobNav(false);
        mobMenuBtn.focus({ preventScroll: true });
      }
      return;
    }

    if (drawerBg.classList.contains('open')) {
      if (e.key === 'ArrowRight') {
        renderDrawer((activeDrawer + 1) % DATA.doors.length);
      } else if (e.key === 'ArrowLeft') {
        renderDrawer((activeDrawer - 1 + DATA.doors.length) % DATA.doors.length);
      } else if (e.key === 'Tab') {
        trapTabKey(e, drawerPanel);
      }
    } else if (cvModalBg.classList.contains('open') && e.key === 'Tab') {
      trapTabKey(e, cvSheet);
    }
  });

  /* ---------- Timeline Active Chapter Observer ---------- */
  const tlItems = Array.from(document.querySelectorAll('.tl-item'));
  const tlBig = document.getElementById('tlBig');
  const tlProg = document.getElementById('tlProg');
  const tlTotal = String(tlItems.length).padStart(2, '0');

  function setTimelineStep(step) {
    tlItems.forEach((item) => {
      item.classList.toggle('active', Number(item.dataset.step) === step);
    });
    clearChildren(tlBig);
    tlBig.appendChild(document.createTextNode(String(step).padStart(2, '0')));
    tlBig.appendChild(el('span', '', ' / ' + tlTotal));
    tlProg.style.width = (step / tlItems.length) * 100 + '%';
  }

  if ('IntersectionObserver' in window && tlItems.length > 0) {
    const tlObs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          setTimelineStep(Number(visible[0].target.dataset.step));
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: 0 }
    );
    tlItems.forEach((item) => tlObs.observe(item));
  }

  /* ---------- Foil Credential Card (tilt separated from flip!) ---------- */
  const cardScene = document.getElementById('cardScene');
  const cardTilt = document.getElementById('cardTilt');
  const foilCard = document.getElementById('foilCard');
  const foilFlipBtn = document.getElementById('foilFlipBtn');
  const foilGlare = document.getElementById('foilGlare');

  foilFlipBtn.addEventListener('click', () => {
    playTick(540, 0.04, true);
    const flipped = foilCard.classList.toggle('flipped');
    foilFlipBtn.setAttribute('aria-pressed', String(flipped));
  });

  cardScene.addEventListener('mousemove', (e) => {
    if (reducedMotion.matches || !finePointer.matches) return;
    const r = cardScene.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cardTilt.style.transform = `rotateY(${(px - 0.5) * 20}deg) rotateX(${-(py - 0.5) * 16}deg)`;
    foilGlare.style.background = `radial-gradient(circle at ${px * 100}% ${py * 100}%, rgba(233, 186, 130, 0.28), transparent 55%)`;
  });

  cardScene.addEventListener('mouseleave', () => {
    cardTilt.style.transform = '';
  });

  /* ---------- Inquiry Wizard (DOM-safe, full reset, Back on step 3) ---------- */
  const wData = { topic: '', time: '' };
  let wStep = 0;
  const wStepEl = document.getElementById('wStep');
  const wQEl = document.getElementById('wQ');
  const wOptsEl = document.getElementById('wOpts');
  const wNoteWrap = document.getElementById('wNoteWrap');
  const wNoteInput = document.getElementById('wNote');
  const wActEl = document.getElementById('wAct');

  function buildMailUrls() {
    const note = wNoteInput.value.trim();
    const sub = encodeURIComponent(`${wData.topic} (${wData.time})`);
    const extra = note ? `\n\nNote from visitor: ${note}` : '';
    const body = encodeURIComponent(
      `Hi Shafayeth,\n\nI explored your portfolio and would like to discuss ${wData.topic} (Timeline: ${wData.time}).${extra}`
    );
    const email = encodeURIComponent(DATA.profile.email);
    return {
      gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${email}&su=${sub}&body=${body}`,
      mailto: `mailto:${DATA.profile.email}?subject=${sub}&body=${body}`,
    };
  }

  function updateMailLinks() {
    const urls = buildMailUrls();
    const gBtn = document.getElementById('gmailDraftBtn');
    const mBtn = document.getElementById('mailtoDraftBtn');
    if (gBtn) gBtn.href = urls.gmail;
    if (mBtn) mBtn.href = urls.mailto;
  }

  wNoteInput.addEventListener('input', updateMailLinks);

  function resetWizard() {
    playTick(440, 0.025, true);
    wData.topic = '';
    wData.time = '';
    wNoteInput.value = '';
    wStep = 0;
    renderW();
  }

  function renderW() {
    clearChildren(wOptsEl);
    clearChildren(wActEl);

    if (wStep < DATA.wizardFlow.length) {
      const cur = DATA.wizardFlow[wStep];
      wStepEl.textContent = cur.lbl;
      wQEl.textContent = cur.q;
      wNoteWrap.classList.remove('visible');

      cur.opts.forEach((opt) => {
        const btn = el('button', 'wiz-btn', opt);
        btn.type = 'button';
        btn.addEventListener('click', () => {
          playTick(600, 0.03, true);
          wData[cur.k] = opt;
          wStep += 1;
          renderW();
        });
        wOptsEl.appendChild(btn);
      });

      if (wStep > 0) {
        const backBtn = el('button', 'icon-btn', '← Back');
        backBtn.type = 'button';
        backBtn.addEventListener('click', () => {
          playTick(460, 0.025, true);
          wStep -= 1;
          renderW();
        });
        wActEl.appendChild(backBtn);
      }
      return;
    }

    wStepEl.textContent = 'STEP 3 OF 3 • READY TO SEND';
    wQEl.textContent = `Selected: ${wData.topic} • ${wData.time}`;
    wNoteWrap.classList.add('visible');

    const urls = buildMailUrls();

    const gmailLink = el('a', 'cta-pill btn-md', 'Open in Gmail ↗');
    gmailLink.id = 'gmailDraftBtn';
    gmailLink.target = '_blank';
    gmailLink.rel = 'noopener noreferrer';
    gmailLink.href = urls.gmail;
    wActEl.appendChild(gmailLink);

    const mailtoLink = el('a', 'icon-btn btn-md', 'Email App →');
    mailtoLink.id = 'mailtoDraftBtn';
    mailtoLink.href = urls.mailto;
    wActEl.appendChild(mailtoLink);

    const copyBtn = el('button', 'icon-btn btn-md', 'Copy Email');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', copyEmail);
    wActEl.appendChild(copyBtn);

    const backBtn = el('button', 'icon-btn btn-md', '← Back');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      playTick(460, 0.025, true);
      wStep -= 1;
      renderW();
    });
    wActEl.appendChild(backBtn);

    const resetBtn = el('button', 'icon-btn btn-md', 'Reset');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', resetWizard);
    wActEl.appendChild(resetBtn);
  }

  renderW();

  /* ---------- Scroll Progress Bar (passive + rAF + div-by-zero safe) ---------- */
  const scrollBar = document.getElementById('scrollBar');
  let scrollRaf = null;

  function updateScrollBar() {
    scrollRaf = null;
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - doc.clientHeight);
    const pct = Math.min(100, Math.max(0, (doc.scrollTop / maxScroll) * 100));
    scrollBar.style.width = pct + '%';
  }

  window.addEventListener(
    'scroll',
    () => {
      if (!scrollRaf) scrollRaf = window.requestAnimationFrame(updateScrollBar);
    },
    { passive: true }
  );
  updateScrollBar();

  /* ---------- Progressive Scroll Reveal ---------- */
  const revealItems = Array.from(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    const revObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((en, idx) => {
          if (en.isIntersecting) {
            window.setTimeout(() => {
              en.target.classList.remove('reveal-pending');
              en.target.classList.add('in');
            }, idx * 45);
            revObs.unobserve(en.target);
          }
        });
      },
      { threshold: 0.08 }
    );

    revealItems.forEach((item) => {
      const rect = item.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.96) {
        item.classList.add('reveal-pending');
        revObs.observe(item);
      } else {
        item.classList.add('in');
      }
    });
  } else {
    revealItems.forEach((item) => item.classList.add('in'));
  }
})();
