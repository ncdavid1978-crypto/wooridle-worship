import React, { useEffect, useState } from 'react'
import { FileCheck2, Mail, RotateCcw, Scale, Shield, X } from 'lucide-react'

export const LEGAL_OPERATOR_NAME =
  (import.meta.env.VITE_OPERATOR_NAME || '').trim() || '워십북 (Worship-Book) 운영팀'
export const LEGAL_CONTACT_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL || '').trim() || 'ncdavid1978@gmail.com'
const EFFECTIVE_DATE = '2026년 12월 26일'

function normalizeTab(input) {
  if (input === 'privacy' || input === 'refund') return input
  return 'copyright'
}

export default function LegalNoticeModal({ isOpen, initialTab = 'copyright', onClose }) {
  const [tab, setTab] = useState(() => normalizeTab(initialTab))

  useEffect(() => {
    if (isOpen) {
      setTab(normalizeTab(initialTab))
    }
  }, [isOpen, initialTab])

  if (!isOpen) return null

  return (
    <div
      id="modal-legal-notice"
      className="modal-backdrop no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-notice-title"
    >
      <div className="modal-panel legal-notice-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2 id="legal-notice-title">
              {tab === 'privacy' ? (
                <>
                  <Shield size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  개인정보처리방침
                </>
              ) : tab === 'refund' ? (
                <>
                  <RotateCcw size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  요금 및 환불 정책 (Refund Policy)
                </>
              ) : (
                <>
                  <Scale size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  이용약관 및 저작권 안내
                </>
              )}
            </h2>
            <p className="modal-subtitle">시행일: {EFFECTIVE_DATE} · 운영: {LEGAL_OPERATOR_NAME}</p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="legal-tab-bar" role="tablist">
          <button
            id="tab-legal-copyright"
            type="button"
            role="tab"
            aria-selected={tab === 'copyright'}
            className={`legal-tab-btn ${tab === 'copyright' ? 'active' : ''}`}
            onClick={() => setTab('copyright')}
          >
            <FileCheck2 size={14} />
            <span>이용약관 · 저작권</span>
          </button>
          <button
            id="tab-legal-privacy"
            type="button"
            role="tab"
            aria-selected={tab === 'privacy'}
            className={`legal-tab-btn ${tab === 'privacy' ? 'active' : ''}`}
            onClick={() => setTab('privacy')}
          >
            <Shield size={14} />
            <span>개인정보처리방침</span>
          </button>
          <button
            id="tab-legal-refund"
            type="button"
            role="tab"
            aria-selected={tab === 'refund'}
            className={`legal-tab-btn ${tab === 'refund' ? 'active' : ''}`}
            onClick={() => setTab('refund')}
          >
            <RotateCcw size={14} />
            <span>환불 정책</span>
          </button>
        </div>

        <div className="modal-body legal-modal-body">
          {tab === 'copyright' ? (
            <div className="legal-doc">
              <section>
                <h3>1. 서비스 자체의 저작권</h3>
                <p>
                  <strong>워십북 (Worship-Book)</strong>의 소스코드, 화면 디자인(UI/UX), 편집 도구, 로고 등 서비스
                  자체에 관한 모든 저작권 및 지식재산권은 제작자({LEGAL_OPERATOR_NAME})에게 귀속됩니다.
                  무단 복제·배포·상업적 도용을 금합니다.
                </p>
              </section>

              <section>
                <h3>2. 예배 준비 도구(플랫폼)로서의 성격</h3>
                <p>
                  워십북은 악보·가사·음원 콘텐츠를 직접 판매하거나 무단 배포하는 서비스가 아니라,
                  교회 찬양팀이 <strong>적법하게 보유하거나 구매한 악보와 가사를 정리·필기·공유할 수 있도록 돕는 도구</strong>입니다.
                </p>
              </section>

              <section>
                <h3>3. 이용자가 업로드하는 악보·가사의 저작권 책임</h3>
                <ul>
                  <li>
                    이용자가 앱에 업로드·저장·공유하는 악보 이미지, PDF, 가사의 저작권(한국음악저작권협회 KOMCA,
                    CCLI 교회 저작권 라이선스, 정식 악보 구매 권리 등) 준수 책임은 업로더 및 해당 교회·찬양팀에 있습니다.
                  </li>
                  <li>
                    타인의 저작권을 침해하는 자료를 무단으로 외부 공개하거나 상업적으로 배포하는 행위를 금지합니다.
                  </li>
                </ul>
              </section>

              <section>
                <h3>4. 외부 검색 및 YouTube 콘텐츠 고지</h3>
                <p>
                  앱 내 실시간 찬양·베스트, 레퍼런스 듣기, 선곡집 연결 기능은 YouTube 공식 임베드 플레이어 및
                  공개 피드를 통해 연결되며, 모든 영상·음원·썸네일의 저작권은 원저작권자 및 각 공식 채널에 귀속됩니다.
                </p>
              </section>

              <section>
                <h3>5. 저작권 침해 신고 및 게시중단 요청</h3>
                <p>
                  본 서비스와 관련하여 저작권 침해가 의심되는 자료가 있거나 권리자의 삭제(게시중단) 요청이 있는 경우
                  아래 연락처로 알려주시면 확인 후 신속하게 조치하겠습니다.
                </p>
                <div className="legal-contact-box">
                  <Mail size={14} />
                  <span>
                    권리침해 신고 · 문의: <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
                  </span>
                </div>
              </section>
            </div>
          ) : tab === 'privacy' ? (
            <div className="legal-doc">
              <section>
                <h3>1. 수집하는 개인정보 항목</h3>
                <ul>
                  <li>
                    <strong>회원가입·로그인 시:</strong> 이름(닉네임), 이메일 주소, 비밀번호(암호화하여 저장)
                  </li>
                  <li>
                    <strong>서비스 이용 시:</strong> 소속 찬양팀 정보(팀명, 파트/악기), 사용자가 생성·저장한 콘티,
                    악보, 악보집, 필기 데이터
                  </li>
                </ul>
              </section>

              <section>
                <h3>2. 개인정보의 수집 및 이용 목적</h3>
                <ul>
                  <li>회원 식별, 로그인 유지, 비밀번호 재설정 및 본인 확인</li>
                  <li>찬양팀 초대·가입 승인·편집 권한 관리</li>
                  <li>PC·아이패드·모바일 등 기기 간 콘티·악보·필기 실시간 클라우드 동기화</li>
                </ul>
              </section>

              <section>
                <h3>3. 보유 및 이용 기간과 파기</h3>
                <ul>
                  <li>회원 탈퇴 요청 시 지체 없이 계정 및 개인 데이터를 파기합니다.</li>
                  <li>
                    사용자가 삭제한 콘티·악보집은 실수 방지를 위해 휴지통에 <strong>30일간</strong> 보관된 후
                    자동으로 영구 삭제됩니다.
                  </li>
                  <li>로그인하지 않은 상태의 임시 데이터는 브라우저 기기 내 저장소(localStorage)에만 보관됩니다.</li>
                </ul>
              </section>

              <section>
                <h3>4. 개인정보 처리 위탁 및 국외 이전 고지</h3>
                <p>안정적인 클라우드 동기화와 서비스 운영을 위해 아래 외부 인프라를 사용합니다.</p>
                <ul>
                  <li>
                    <strong>Supabase Inc. (미국 등 해외 클라우드):</strong> 회원 인증, 콘티·팀 데이터 저장 및 실시간 동기화
                  </li>
                  <li>
                    <strong>Vercel Inc. (미국 등 글로벌 엣지):</strong> 웹앱 호스팅 및 API 서버 운영
                  </li>
                  <li>
                    <strong>Paddle.com (영국 등 해외 결제 대행, Merchant of Record):</strong> 1년 이용권 결제 처리,
                    세금(VAT) 정산, 영수증 발행 및 환불 처리 지원
                  </li>
                  <li>
                    <strong>Google LLC (Gemini API):</strong> 이용자가 <em>가사 자동 추출(OCR)</em> 버튼을 직접
                    실행한 경우에 한해 해당 악보 이미지를 텍스트 추출 목적의 일회성 분석용으로 전송합니다.
                  </li>
                </ul>
              </section>

              <section>
                <h3>5. 이용자의 권리와 행사 방법</h3>
                <p>
                  이용자는 언제든지 본인의 개인정보 열람·수정·삭제 및 회원 탈퇴를 요청할 수 있습니다.
                  관련 요청은 아래 개인정보 보호책임자 이메일로 접수해 주시면 지체 없이 처리합니다.
                </p>
                <div className="legal-contact-box">
                  <Mail size={14} />
                  <span>
                    개인정보 보호책임자: {LEGAL_OPERATOR_NAME} ·{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
                  </span>
                </div>
              </section>
            </div>
          ) : tab === 'refund' ? (
            <div className="legal-doc">
              <section>
                <h3>1. 요금 안내 (Pricing)</h3>
                <ul>
                  <li>
                    <strong>7일(1주일) 무료 체험 (7-Day Free Trial):</strong> 신규 가입 후 7일간 모든 기능을 무료로 체험할 수 있습니다.
                  </li>
                  <li>
                    <strong>1년 이용권 (1-Year Pass):</strong> 국내 <strong>₩15,000</strong> / 해외 <strong>$12</strong> (1회 결제 · <strong>자동결제 없음</strong> · 365일 이용).
                  </li>
                  <li>
                    <strong>공유 링크 무료 열람:</strong> 이용자가 공유한 콘티 링크(<code>?view=...</code>)를 받은 팀원은 결제 없이 해당 콘티를 무료로 열람할 수 있습니다.
                  </li>
                </ul>
              </section>

              <section>
                <h3>2. 결제 대행 안내 (Merchant of Record)</h3>
                <p>
                  해외 및 글로벌 온라인 결제는 <strong>Paddle.com</strong>을 통해 안전하게 처리되며,
                  Paddle이 결제 대행(Merchant of Record)으로서 영수증 발행·세금(VAT)·환불 처리를 함께 지원합니다.
                </p>
              </section>

              <section>
                <h3>3. 14일 환불 정책 (14-Day Refund Policy)</h3>
                <p>
                  결제일로부터 <strong>14일 이내</strong>에는 사유를 불문하고 전액 환불을 요청하실 수 있습니다.
                  환불을 원하실 경우 아래 이메일로 가입 이메일 또는 결제 영수증(주문번호)을 보내주시면 영업일 기준 3일 이내에 처리해 드립니다.
                </p>
                <p>
                  <em>
                    <strong>English Summary:</strong> Worship-Book offers a 7-day free trial followed by a one-time
                    1-Year Pass (₩15,000 KRW / $12 USD, no automatic renewal). Refunds may be requested within
                    <strong> 14 days</strong> of purchase by contacting{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>. Orders processed via Paddle
                    are also eligible for Paddle&apos;s buyer support and refund processing.
                  </em>
                </p>
                <div className="legal-contact-box">
                  <Mail size={14} />
                  <span>
                    환불·결제 문의: {LEGAL_OPERATOR_NAME} ·{' '}
                    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
                  </span>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
