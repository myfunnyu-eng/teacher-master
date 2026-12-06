/* =====================================================================
 * 통합앱 설정 — 세 앱의 파이어베이스 웹 설정(공개용 값, 비밀 아님)
 *  - hub(포트폴리오 프로젝트): 통합앱이 만드는 평어·설정을 저장하는 곳 (tm 컬렉션)
 *  - diary, praise: 읽기만 합니다. 원래 앱의 자료를 바꾸지 않습니다.
 * 실제 접근 제한은 각 프로젝트의 Firestore 보안 규칙(선생님 이메일)이 담당합니다.
 * ===================================================================== */
window.TM_CONFIG = {
  hub: {
    apiKey: "AIzaSyBWSZGfc_5FRe7YLmxCrxVv9xq6L41MHcY",
    authDomain: "smart-portfolio-2026.firebaseapp.com",
    projectId: "smart-portfolio-2026",
    storageBucket: "smart-portfolio-2026.firebasestorage.app",
    messagingSenderId: "589530715430",
    appId: "1:589530715430:web:1df59c2a11556a2e999de7"
  },
  diary: {
    apiKey: "AIzaSyBgcipXpIoG7as19wMbyNXkK4CLyQ_g1b8",
    authDomain: "one-diary-ba4fe.firebaseapp.com",
    projectId: "one-diary-ba4fe",
    storageBucket: "one-diary-ba4fe.firebasestorage.app",
    messagingSenderId: "1059898932675",
    appId: "1:1059898932675:web:e12fbcf232a1d12aca1176"
  },
  praise: {
    apiKey: "AIzaSyCHeLvtGAl4d3kPawGjHZPZcF_kOFuTx2k",
    authDomain: "praise-class2.firebaseapp.com",
    projectId: "praise-class2",
    storageBucket: "praise-class2.firebasestorage.app",
    messagingSenderId: "11147176102",
    appId: "1:11147176102:web:36b48eb38a3ebdf6feac67"
  },
  apps: {
    diary: "https://myfunnyu-eng.github.io/diary/",
    praise: "https://myfunnyu-eng.github.io/praise/",
    portfolio: "https://myfunnyu-eng.github.io/smart-portfolio/"
  }
};
