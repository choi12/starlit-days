// 창문 불빛 장면과 직접 켜 보기 체험을 재생하고, 방문과 사전 신청을 api 서버로 보내는 스크립트
(() => {
  // 사이트와 api는 출처가 다르다. 로컬 개발 서버(pnpm dev)에서 열면 로컬 api로 보낸다.
  const API_ORIGIN =
    location.hostname === 'localhost'
      ? 'http://localhost:3000'
      : 'https://api.starlitdays.com';
  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  const WINDOW_COUNT = 24;
  const MINE_INDEX = 6;
  const NEIGHBORS_LIT = 12;
  const STAR_COUNT = 40;
  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  // 광고 링크의 UTM 값은 처리방침을 보고 돌아와도 남도록 탭이 닫힐 때까지 기억한다.
  const params = new URLSearchParams(location.search);
  if (UTM_KEYS.some((k) => params.has(k))) {
    const utm = {};
    for (const k of UTM_KEYS) if (params.get(k)) utm[k] = params.get(k);
    try {
      sessionStorage.setItem('utm', JSON.stringify(utm));
    } catch {
      // 브라우저가 사이트 데이터를 막으면 저장소에 손대는 순간 오류가 난다. 기억하지 않고 넘어가야 장면과 폼이 그대로 동작한다.
    }
  }
  const readUtm = () => {
    try {
      return JSON.parse(sessionStorage.getItem('utm')) || {};
    } catch {
      return {};
    }
  };

  // 탭에서 처음 열릴 때 한 번만 방문으로 센다. 새로 고침하거나 처리방침을 보고 돌아와도 다시 세지 않는다.
  // 저장소가 막혀 이 탭을 이미 셌는지 알 수 없으면 세지 않는다.
  try {
    if (!sessionStorage.getItem('visitCounted')) {
      sessionStorage.setItem('visitCounted', '1');
      fetch(`${API_ORIGIN}/visits`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(readUtm()),
      }).catch(() => {});
    }
  } catch {
    // 저장소가 막혔다
  }

  const makeWindows = (parent, count, mineIndex) => {
    const list = [];
    for (let i = 0; i < count; i++) {
      const w = document.createElement('span');
      w.className = 'window' + (i === mineIndex ? ' is-mine' : '');
      parent.appendChild(w);
      list.push(w);
    }
    return list;
  };
  const shuffled = (list) =>
    list
      .map((v) => [Math.random(), v])
      .sort((a, b) => a[0] - b[0])
      .map((p) => p[1]);
  // 이웃 창문은 불빛과 안쪽 모습이 조금씩 달라야 사람 사는 집처럼 보인다. 스탠드 불은 집중하고 있는 이웃이다.
  const WINDOW_VIEWS = ['has-curtain', 'has-person', 'has-cat', 'has-plant'];
  const lightNeighbor = (w) => {
    const r = Math.random();
    if (r < 0.2) w.classList.add('is-cream');
    else if (r < 0.36) w.classList.add('is-lamp');
    if (Math.random() < 0.7)
      w.classList.add(
        WINDOW_VIEWS[Math.floor(Math.random() * WINDOW_VIEWS.length)],
      );
    w.classList.add('is-on');
  };
  const resetWindow = (w) =>
    w.classList.remove('is-on', 'is-cream', 'is-lamp', ...WINDOW_VIEWS);
  // 내 창문에서 별 하나가 하늘로 올라간다. endTop은 틀 위쪽에서 잰 도착 높이다.
  const riseFrom = (star, target, frame, endTop) => {
    const f = frame.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    star.style.transition = 'none';
    star.classList.remove('is-rising');
    star.style.left = `${t.left + t.width / 2 - f.left - 4}px`;
    star.style.top = `${t.top - f.top}px`;
    if (reduceMotion) {
      star.style.opacity = '1';
      star.style.top = `${endTop}px`;
      return;
    }
    star.getBoundingClientRect();
    star.style.transition = '';
    star.classList.add('is-rising');
    star.style.top = `${endTop}px`;
  };

  // 첫 화면 장면: 이웃 창문이 무작위 순서로 켜지고, 마지막에 내 창문이 켜진다.
  const scene = document.querySelector('[data-scene]');
  const hero = document.querySelector('[data-hero]');
  const caption = document.querySelector('[data-caption]');
  const rise = document.querySelector('[data-rise]');
  const sky = document.querySelector('[data-stars]');
  for (let i = 0; i < STAR_COUNT; i++) {
    const s = document.createElement('span');
    const size = Math.random() < 0.2 ? 2.4 : 1.3;
    s.className = 'star';
    s.style.cssText = `left:${Math.random() * 99}%;top:${Math.random() * 52}%;width:${size}px;height:${size}px;opacity:${0.4 + Math.random() * 0.5};animation-delay:${Math.random() * 4}s`;
    sky.appendChild(s);
  }
  const windows = makeWindows(
    document.querySelector('[data-windows]'),
    WINDOW_COUNT,
    MINE_INDEX,
  );
  let timers = [];

  function playScene() {
    timers.forEach(clearTimeout);
    timers = [];
    scene.classList.remove('is-done');
    hero.classList.remove('is-done');
    rise.classList.remove('is-rising');
    rise.style.cssText = '';
    windows.forEach(resetWindow);
    caption.textContent = '밤 11시, 오늘을 끝낸 이웃들';

    const neighbors = shuffled(
      windows.filter((_, i) => i !== MINE_INDEX),
    ).slice(0, NEIGHBORS_LIT);
    const finish = () => {
      windows[MINE_INDEX].classList.add('is-on');
      scene.classList.add('is-done');
      hero.classList.add('is-done');
      caption.textContent = '그리고 오늘, 내 창문에도';
      riseFrom(
        rise,
        windows[MINE_INDEX],
        scene,
        caption.getBoundingClientRect().top -
          scene.getBoundingClientRect().top -
          4,
      );
    };
    if (reduceMotion) {
      neighbors.forEach(lightNeighbor);
      finish();
      return;
    }
    neighbors.forEach((w, n) => {
      timers.push(
        setTimeout(() => lightNeighbor(w), 500 + n * 230 + Math.random() * 160),
      );
    });
    timers.push(setTimeout(finish, 500 + neighbors.length * 230 + 700));
  }
  scene.addEventListener('click', playScene);
  playScene();

  // 직접 켜 보기: 할 일을 누르면 별이 유리병으로 날아가고, 셋 다 끝내면 내 창문에 불이 켜진다. 아무것도 저장하지 않는다.
  const stage = document.querySelector('[data-stage]');
  const tasks = [...document.querySelectorAll('[data-task]')];
  const jar = document.querySelector('[data-jar]');
  const jarStars = [...jar.querySelectorAll('.jar-star')];
  const starCount = document.querySelector('[data-star-count]');
  const bubble = document.querySelector('[data-bubble]');
  const done = document.querySelector('[data-play-done]');
  const after = document.querySelector('[data-play-after]');
  const stageRise = document.querySelector('[data-stage-rise]');
  const STAGE_MINE = 5;
  const stageWindows = makeWindows(
    document.querySelector('[data-stage-windows]'),
    12,
    STAGE_MINE,
  );
  const BUBBLES = [
    '오늘은 뭐부터 해 볼까요?',
    '좋아요, 별 하나!',
    '벌써 둘이에요!',
    '오늘도 해냈어요!',
  ];
  let finished = 0;
  let playTimers = [];

  function resetPlay() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
    finished = 0;
    tasks.forEach((t) => t.setAttribute('aria-pressed', 'false'));
    jarStars.forEach((s) => s.classList.remove('is-in'));
    stageWindows.forEach(resetWindow);
    // 처음에도 이미 하루를 끝낸 이웃이 몇 명 있다.
    [0, 7, 10].forEach((i) => lightNeighbor(stageWindows[i]));
    starCount.textContent = '0';
    bubble.textContent = BUBBLES[0];
    done.textContent = '';
    after.hidden = true;
    stageRise.classList.remove('is-rising');
    stageRise.style.cssText = '';
  }

  const flyToJar = (from) => {
    if (reduceMotion) return Promise.resolve();
    const a = from.getBoundingClientRect();
    const b = jar.getBoundingClientRect();
    const star = document.createElement('span');
    star.className = 'fly-star';
    star.innerHTML = '<svg aria-hidden="true"><use href="#star"/></svg>';
    document.body.appendChild(star);
    const x0 = a.left + a.width / 2 - 15;
    const y0 = a.top + a.height / 2 - 15;
    const x1 = b.left + b.width / 2 - 15;
    const y1 = b.top + b.height * 0.62 - 15;
    return star
      .animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(0.5)`, opacity: 0 },
          {
            transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 46}px) scale(1.25) rotate(90deg)`,
            opacity: 1,
            offset: 0.55,
          },
          {
            transform: `translate(${x1}px, ${y1}px) scale(0.7) rotate(180deg)`,
            opacity: 1,
          },
        ],
        { duration: 680, easing: 'cubic-bezier(0.35, 0.1, 0.3, 1)' },
      )
      .finished.then(() => star.remove());
  };

  function finishPlay() {
    bubble.textContent = BUBBLES[3];
    stageWindows[STAGE_MINE].classList.add('is-on');
    riseFrom(stageRise, stageWindows[STAGE_MINE], stage, 14);
    const rest = shuffled(
      stageWindows.filter(
        (w, i) => i !== STAGE_MINE && !w.classList.contains('is-on'),
      ),
    ).slice(0, 4);
    rest.forEach((w, n) => {
      if (reduceMotion) lightNeighbor(w);
      else playTimers.push(setTimeout(() => lightNeighbor(w), 500 + n * 320));
    });
    done.innerHTML =
      '<strong>내 창문에 불이 켜졌어요.</strong> <span>출시되면 이 순간을 매일 밤 만날 수 있어요.</span>';
    after.hidden = false;
  }

  tasks.forEach((task) => {
    task.addEventListener('click', async () => {
      if (task.getAttribute('aria-pressed') === 'true') return;
      task.setAttribute('aria-pressed', 'true');
      const order = ++finished;
      const round = playTimers;
      await flyToJar(task);
      if (round !== playTimers) return; // 별이 날아가는 동안 다시 해 보기를 눌렀다.
      jarStars[order - 1].classList.add('is-in');
      starCount.textContent = String(
        jarStars.filter((s) => s.classList.contains('is-in')).length,
      );
      if (order < tasks.length) bubble.textContent = BUBBLES[order];
      else finishPlay();
    });
  });
  document
    .querySelector('[data-play-reset]')
    .addEventListener('click', resetPlay);
  resetPlay();

  // 스크롤해서 화면에 들어온 카드를 차례로 나타낸다. 관찰 기능이 없는 브라우저에서는 바로 보인다.
  const revealItems = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    revealItems.forEach((el, i) => {
      el.style.transitionDelay = `${(i % 4) * 80}ms`;
      io.observe(el);
    });
  } else {
    revealItems.forEach((el) => el.classList.add('is-visible'));
  }

  // 사전 신청 폼
  const form = document.querySelector('[data-signup]');
  const message = document.querySelector('[data-message]');
  const ERRORS = {
    email: '이메일 주소를 다시 확인해 주세요.',
    demo: '시연 사이트라 example.com 주소만 받아요.',
    age: '만 14세 이상만 신청할 수 있어요.',
    privacy: '개인정보 수집·이용에 동의해야 신청할 수 있어요.',
    tooMany: '잠깐 사이에 요청이 많았어요. 1분쯤 뒤에 다시 시도해 주세요.',
    server: '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요.',
    network: '인터넷 연결을 확인하고 다시 시도해 주세요.',
  };
  const show = (text, ok) => {
    message.textContent = text;
    message.className = 'form__message ' + (ok ? 'is-ok' : 'is-error');
  };
  // 같은 주소는 다시 저장하지 않으므로, 신청할 때마다 다른 시연 주소를 채운다.
  const fillDemoEmail = () => {
    form.elements.email.value = `demo-${Math.random().toString(36).slice(2, 8)}@example.com`;
  };
  fillDemoEmail();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const payload = {
      email: String(data.get('email') || ''),
      goal: data.get('goal') || null,
      ageConfirmed: form.elements.ageConfirmed.checked,
      privacyConsent: form.elements.privacyConsent.checked,
      newsletter: form.elements.newsletter.checked,
      website: String(data.get('website') || ''),
      utm: readUtm(),
    };
    if (!payload.ageConfirmed) return show(ERRORS.age);
    if (!payload.privacyConsent) return show(ERRORS.privacy);

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const res = await fetch(`${API_ORIGIN}/signups`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (body.ok) {
        form.reset();
        fillDemoEmail();
        show('신청됐어요! 시연 사이트라 메일은 보내지 않아요.', true);
      } else if (res.status === 429) {
        // api의 요청 제한(같은 곳에서 1분에 10번)에 걸렸다
        show(ERRORS.tooMany);
      } else {
        show(ERRORS[body.error] || ERRORS.server);
      }
    } catch {
      show(ERRORS.network);
    } finally {
      button.disabled = false;
    }
  });
})();
