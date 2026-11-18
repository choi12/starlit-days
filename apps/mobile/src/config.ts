// 앱이 부르는 api 주소와 구글 로그인 클라이언트 ID. 앱 안에 그대로 들어가는 공개 값이다
// 개발 빌드는 맥의 로컬 api(Android 에뮬레이터는 adb reverse tcp:3000 tcp:3000으로 같은 주소), 배포 빌드는 운영 api.
// 실제 기기처럼 다른 주소가 필요하면 EXPO_PUBLIC_API_URL로 바꾼다(빌드할 때 값이 들어간다)
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (__DEV__ ? 'http://localhost:3000' : 'https://api.starlitdays.com');

// 웹 체험판 빌드에서만 켠다(EXPO_PUBLIC_DEMO=1, 빌드할 때 값이 들어간다). 로그인 화면에 「체험해 보기」가 생긴다
export const DEMO_ENABLED = process.env.EXPO_PUBLIC_DEMO === '1';

// 문의·이의 제기를 받는 공개 연락처. 설정의 「문의하기」와 이용 규칙 화면에 보인다
export const CONTACT_EMAIL = 'hello@starlitdays.com';

// 구글 클라우드 프로젝트 starlit-days의 클라이언트. 서버는 ID 토큰의 aud가 웹(서버용) 클라이언트 ID인지 본다
export const GOOGLE_WEB_CLIENT_ID =
  '742881785759-pvsj624jctm3fga4mvdsvouim66sboie.apps.googleusercontent.com';
export const GOOGLE_IOS_CLIENT_ID =
  '742881785759-d070p5kotectvujs2vthir3upnjbit14.apps.googleusercontent.com';
