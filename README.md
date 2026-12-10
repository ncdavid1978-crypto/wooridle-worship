# Wooridle Worship (우리들 워십)

찬양팀을 위한 악보 · 예배 콘티 공유 웹앱입니다.

## 주요 기능
- **대표 메뉴 중심 앱 메인 화면**: 악보 스튜디오 · 예배 전용 뷰어 · 악보 검색 · 팀 공유 · A4 출력 · 찬양팀/계정 관리
- **패드 · 핸드폰 화면 최적화**: 자동 / 패드 / 2쪽 펼침 / 핸드폰 뷰 및 PWA 홈 화면 설치 지원
- **애플 펜슬 필기 노트**: 필압 감지 펜, 투명 형광펜, 퀵 스탬프, 텍스트 메모, 팜 리젝션, 인도자 공유 표시 / 개인 필기 분리
- **악보 검색 · 추가**: 실시간 이미지 검색(Daum / Bing / DuckDuckGo fallback), 외부 검색 연동, 클립보드 붙여넣기, 사진·파일 업로드
- **ISO A4 용지 출력**: 콘티 표지 + 전곡 악보 + 필기 포함/제외 A4 세로 인쇄
- **실사용 회원가입 & 클라우드 동기화 (Supabase)**: 이메일 회원가입·로그인, 찬양팀 생성/초대코드 가입/승인, 콘티 클라우드 저장, PIN·팀 전용 공유 링크(`?view=...`)

## 실사용 배포 가이드 (Supabase + Vercel 무료 플랜)

### 1. Supabase 설정 (진짜 회원가입 · 팀 관리 · 클라우드 DB)
1. [Supabase](https://supabase.com)에서 무료 프로젝트 생성
2. 좌측 **SQL Editor**에서 [`supabase/schema.sql`](./supabase/schema.sql) 전체 내용을 복사해 실행 (`Run`)
3. **Project Settings → API**에서 `Project URL`과 `anon public` 키 확인

### 2. Vercel 연결 (실시간 악보 검색 API + 자동 배포)
1. [Vercel](https://vercel.com)에서 `ncdavid1978-crypto/wooridle-worship` GitHub 저장소 Import
2. **Environment Variables**에 아래 두 값을 추가 후 Deploy:
   - `VITE_SUPABASE_URL` = Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = Supabase anon public key

## 로컬 실행
```bash
npm install
npm run dev      # 로컬 개발 서버 (http://localhost:5173)
npm run build    # 프로덕션 빌드
npm start        # 프로덕션 서버 실행 (dist/ + /api/*)
```
