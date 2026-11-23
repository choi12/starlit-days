// 밤하늘에 별을 뿌리고 스크롤에 맞춰 카드를 나타내며, 방문과 사전 신청을 api 서버로 보내는 스크립트
(() => {
  // 사이트와 api는 출처가 다르다. 로컬 개발 서버(pnpm dev)에서 열면 로컬 api로 보낸다.
  const API_ORIGIN =
    location.hostname === 'localhost'
      ? 'http://localhost:3000'
      : 'https://api.starlitdays.com';
  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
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
      // 브라우저가 사이트 데이터를 막으면 저장소에 손대는 순간 오류가 난다. 기억하지 않고 넘어가야 폼이 그대로 동작한다.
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

  // 첫 화면과 맺음 칸의 밤하늘에 반짝이는 도트 별을 뿌린다
  for (const sky of document.querySelectorAll('[data-stars]')) {
    for (let i = 0; i < STAR_COUNT; i++) {
      const s = document.createElement('span');
      const size = Math.random() < 0.2 ? 3 : 2;
      s.className = 'star';
      s.style.cssText = `left:${Math.random() * 99}%;top:${Math.random() * 70}%;width:${size}px;height:${size}px;opacity:${0.35 + Math.random() * 0.55};animation-delay:${Math.random() * 4}s`;
      sky.appendChild(s);
    }
  }

  // 키울 물건을 누르면 그 물건이 그날 끝낸 날 1·7·14·30일에 자라는 모습으로 바꾼다
  const growth = document.querySelector('[data-growth]');
  const growButtons = [...document.querySelectorAll('[data-grow]')];
  // 도트 한 칸이 기기 화소의 정수 배가 되게 그림 크기를 정한다(앱의 fitCell과 같다)
  const fitGrowth = () => {
    const max = parseFloat(
      getComputedStyle(growth).getPropertyValue('--growth-height'),
    );
    const dpr = window.devicePixelRatio || 1;
    for (const svg of growth.querySelectorAll('[data-grow-stage]')) {
      const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
      const room = svg.parentElement.clientWidth - 8;
      const cell =
        Math.max(1, Math.floor(Math.min(room / w, max / h) * dpr)) / dpr;
      svg.setAttribute('width', w * cell);
      svg.setAttribute('height', h * cell);
    }
  };
  fitGrowth();
  addEventListener('resize', fitGrowth);
  for (const button of growButtons) {
    button.addEventListener('click', () => {
      const kind = button.dataset.grow;
      for (const b of growButtons)
        b.setAttribute('aria-pressed', String(b === button));
      const viewBox = document
        .getElementById(`grow-${kind}-1`)
        .getAttribute('viewBox');
      for (const svg of growth.querySelectorAll('[data-grow-stage]')) {
        svg.setAttribute('viewBox', viewBox);
        svg
          .querySelector('use')
          .setAttribute('href', `#grow-${kind}-${svg.dataset.growStage}`);
      }
      fitGrowth();
      growth.setAttribute(
        'aria-label',
        `그날 끝낸 날이 쌓이면 자라는 ${button.textContent.trim()}`,
      );
    });
  }

  // 펫을 누르면 내 캐릭터 옆 펫을 그 펫으로 바꾼다
  const pal = document.querySelector('[data-pal]');
  const petButtons = [...document.querySelectorAll('[data-pet]')];
  for (const button of petButtons) {
    button.addEventListener('click', () => {
      for (const b of petButtons)
        b.setAttribute('aria-pressed', String(b === button));
      pal
        .querySelector('use')
        .setAttribute('href', `#pal-me-${button.dataset.pet}`);
      pal.setAttribute(
        'aria-label',
        `내 캐릭터와 ${button.textContent.trim()}`,
      );
    });
  }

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
