-- 사전 신청 명단을 저장하는 D1 테이블
CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  goal TEXT,
  newsletter_opt_in INTEGER NOT NULL DEFAULT 0,
  newsletter_consent_at TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  consent_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);
