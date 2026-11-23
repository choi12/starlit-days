// 웹 빌드에서 글꼴 CSS(public/web-fonts.css, scripts/web-fonts.mjs가 만든다)를 기다린다. public/index.html이 처음부터 link로 받고, 그 link가 없으면 붙인다.
// expo-font 설정 플러그인은 iOS·Android 빌드에만 글꼴을 넣는다.
// 글꼴을 글자 묶음 조각으로 나눠 두어 브라우저는 화면에 나온 글자가 든 조각만 받는다. 첫 화면은 CSS를 받을 때까지만(최대 1초) 기다리고,
// 조각을 받는 동안은 브라우저 글꼴로 보인다(font-display: swap)
import { useEffect, useState } from 'react';

const CSS_URL = '/web-fonts.css';
const MAX_WAIT_MS = 1000;

export function useAppFonts(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const link =
      document.querySelector<HTMLLinkElement>(`link[href="${CSS_URL}"]`) ??
      addStylesheet();
    const done = () => setReady(true);
    // 다시 그려질 때 이미 받은 CSS면 기다리지 않는다
    if (link.sheet) done();
    // CSS를 받지 못해도 화면은 브라우저 글꼴로 보인다
    link.addEventListener('load', done);
    link.addEventListener('error', done);
    const timer = setTimeout(done, MAX_WAIT_MS);
    return () => {
      clearTimeout(timer);
      link.removeEventListener('load', done);
      link.removeEventListener('error', done);
    };
  }, []);

  return ready;
}

function addStylesheet(): HTMLLinkElement {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = CSS_URL;
  document.head.appendChild(link);
  return link;
}
