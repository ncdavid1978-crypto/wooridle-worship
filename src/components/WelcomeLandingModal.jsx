import React from 'react'
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  CloudOff,
  LogIn,
  Radio,
  Sparkles,
  X,
} from 'lucide-react'

import { FULL_WORSHIP_SONG_INDEX } from '../data/worshipSongIndex'

const SONG_COUNT_LABEL = FULL_WORSHIP_SONG_INDEX.length.toLocaleString('ko-KR')

const FEATURES = [
  {
    icon: CloudOff,
    tone: 'teal',
    title: '실시간 팀 동기화 · 오프라인 저장',
    desc: '아이패드·갤럭시탭·PC·폰 어디서나 즉시 동기화되고, 예배당 와이파이가 끊겨도 악보가 그대로 열립니다.',
  },
  {
    icon: Radio,
    tone: 'amber',
    title: '인도자 따라가기 · 역할별 뷰 모드',
    desc: '인도자가 곡을 넘기면 팀원 화면도 자동 이동! 세션(악보·펜슬) · 보컬(큰 가사·키) · 방송실(자막) + 발판 지원.',
  },
  {
    icon: BookOpen,
    tone: 'ink',
    title: `${SONG_COUNT_LABEL}곡 선곡집 · 앱 자체 플레이어`,
    desc: `코드별 ${SONG_COUNT_LABEL}곡 선곡집과 유튜브 찬양 신곡·주간/월간 베스트를 유튜브 이동 없이 전체·랜덤 재생합니다.`,
  },
  {
    icon: BookMarked,
    tone: 'teal',
    title: '나만의 악보집 · A4 출력 · 가사 PPT',
    desc: '맞춤 악보집 제작, A4 세로 책자 출력, 방송실 가사 PPT 자동 생성, 삭제 콘티 30일 휴지통 복원까지.',
  },
]

export default function WelcomeLandingModal({
  isOpen,
  stageDark = false,
  onStart,
  onOpenAuth,
}) {
  if (!isOpen) return null

  return (
    <div
      id="modal-welcome-landing"
      className={`welcome-backdrop no-print ${stageDark ? 'stage-dark' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-hero-title"
      onClick={onStart}
    >
      <div className="welcome-card" onClick={(e) => e.stopPropagation()}>
        <button
          id="btn-welcome-skip"
          type="button"
          className="welcome-skip-btn"
          onClick={onStart}
          aria-label="소개 건너뛰기"
        >
          <span>건너뛰기</span>
          <X size={15} />
        </button>

        <header className="welcome-hero">
          <img src="/logo.png" alt="워십북 로고" className="welcome-logo" />
          <span className="welcome-eyebrow">
            <Sparkles size={12} /> ALL-IN-ONE WORSHIP TOOLKIT
          </span>
          <h1 id="welcome-hero-title">워십북 (Worship-Book)</h1>
          <p className="welcome-lead">
            찬양팀 예배 콘티 준비부터 아이패드 필기, 실시간 팀 동기화, 방송실 자막까지
            <br />
            <strong>앱 설치 없이 링크 하나로</strong> 바로 시작하세요.
          </p>
        </header>

        <div className="welcome-feature-grid">
          {FEATURES.map((f) => {
            const Icon = f.icon
            return (
              <article key={f.title} className="welcome-feature-item">
                <div className={`welcome-feature-icon tone-${f.tone}`}>
                  <Icon size={18} />
                </div>
                <div className="welcome-feature-copy">
                  <strong>{f.title}</strong>
                  <p>{f.desc}</p>
                </div>
              </article>
            )
          })}
        </div>

        <footer className="welcome-actions">
          <button id="btn-welcome-start" type="button" className="welcome-btn-primary" onClick={onStart}>
            <span>무료로 시작하기</span>
            <ArrowRight size={16} />
          </button>
          <button id="btn-welcome-auth" type="button" className="welcome-btn-secondary" onClick={onOpenAuth}>
            <LogIn size={15} />
            <span>로그인 · 회원가입</span>
          </button>
        </footer>

        <p className="welcome-footnote">
          처음 방문 시 한 번만 표시됩니다 · 언제든 홈 상단 <strong>사용설명서</strong>에서 자세히 볼 수 있어요
        </p>
      </div>
    </div>
  )
}
