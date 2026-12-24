import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  Crown,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../utils/supabaseClient'
import { isOwnerUser } from '../utils/entitlement'

function formatShortDate(iso) {
  if (!iso) return '-'
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '-'
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  } catch {
    return '-'
  }
}

function generateGiftCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = (n) => {
    let s = ''
    for (let i = 0; i < n; i += 1) {
      s += chars[Math.floor(Math.random() * chars.length)]
    }
    return s
  }
  return `WB-${pick(4)}-${pick(4)}`
}

export default function AdminModal({ isOpen, onClose, user }) {
  const [tab, setTab] = useState('users') // 'users' | 'codes'
  const [loading, setLoading] = useState(false)
  const [needsSql, setNeedsSql] = useState(false)
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' })
  const [users, setUsers] = useState([])
  const [codes, setCodes] = useState([])
  const [query, setQuery] = useState('')
  const [grantEmail, setGrantEmail] = useState('')
  const [newCode, setNewCode] = useState(() => generateGiftCode())
  const [newNote, setNewNote] = useState('')
  const [newMaxUses, setNewMaxUses] = useState(1)
  const [busyKey, setBusyKey] = useState('')
  const [copiedCode, setCopiedCode] = useState('')

  const allowed = isOwnerUser(user)

  const loadOverview = useCallback(async () => {
    if (!allowed || !isSupabaseConfigured || !supabase) return
    setLoading(true)
    setNeedsSql(false)
    setStatusMsg({ type: '', text: '' })
    try {
      const { data, error } = await supabase.rpc('admin_list_overview')
      if (error) {
        const msg = String(error.message || '')
        if (/function.*admin_list_overview|could not find/i.test(msg)) {
          setNeedsSql(true)
        } else {
          setStatusMsg({ type: 'error', text: msg || '관리자 정보를 불러오지 못했습니다.' })
        }
        return
      }
      if (data?.ok === false) {
        setStatusMsg({ type: 'error', text: data.error || '접근 권한이 없습니다.' })
        return
      }
      setUsers(Array.isArray(data?.users) ? data.users : [])
      setCodes(Array.isArray(data?.codes) ? data.codes : [])
    } catch {
      setStatusMsg({ type: 'error', text: '네트워크 오류로 목록을 불러오지 못했습니다.' })
    } finally {
      setLoading(false)
    }
  }, [allowed])

  useEffect(() => {
    if (isOpen && allowed) {
      loadOverview()
    }
  }, [isOpen, allowed, loadOverview])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const stats = useMemo(() => {
    const now = Date.now()
    let lifetime = 0
    let trial = 0
    let expired = 0
    for (const u of users) {
      if (u.plan_type === 'lifetime') {
        lifetime += 1
      } else {
        const endsMs = u.trial_ends_at ? new Date(u.trial_ends_at).getTime() : 0
        if (endsMs > now) trial += 1
        else expired += 1
      }
    }
    return { total: users.length, lifetime, trial, expired }
  }, [users])

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.provider || '').toLowerCase().includes(q)
    )
  }, [users, query])

  if (!isOpen || !allowed) return null

  const handleSetUserPlan = async (targetEmail, newPlan) => {
    const cleaned = String(targetEmail || '').trim().toLowerCase()
    if (!cleaned || !cleaned.includes('@')) {
      setStatusMsg({ type: 'error', text: '올바른 이메일 주소를 입력해 주세요.' })
      return
    }
    setBusyKey(`plan:${cleaned}`)
    setStatusMsg({ type: '', text: '' })
    try {
      const { data, error } = await supabase.rpc('admin_set_user_plan', {
        target_email: cleaned,
        new_plan: newPlan,
      })
      if (error || data?.ok === false) {
        setStatusMsg({
          type: 'error',
          text: data?.error || error?.message || '권한 변경 중 오류가 발생했습니다.',
        })
        return
      }
      setStatusMsg({
        type: 'success',
        text:
          newPlan === 'lifetime'
            ? `${cleaned} 계정에 평생 무료 권한을 부여했습니다.`
            : `${cleaned} 계정을 체험 상태로 되돌렸습니다.`,
      })
      setGrantEmail('')
      await loadOverview()
    } finally {
      setBusyKey('')
    }
  }

  const handleCreateCode = async (e) => {
    e.preventDefault()
    const cleanedCode = String(newCode || '').trim().toUpperCase().replace(/\s+/g, '')
    if (cleanedCode.length < 4) {
      setStatusMsg({ type: 'error', text: '이용 코드는 4자 이상이어야 합니다.' })
      return
    }
    setBusyKey('create-code')
    setStatusMsg({ type: '', text: '' })
    try {
      const { data, error } = await supabase.rpc('admin_create_license_code', {
        input_code: cleanedCode,
        input_note: newNote.trim(),
        input_max_uses: Math.max(1, Number(newMaxUses) || 1),
      })
      if (error || data?.ok === false) {
        setStatusMsg({
          type: 'error',
          text: data?.error || error?.message || '코드 생성 중 오류가 발생했습니다.',
        })
        return
      }
      setStatusMsg({ type: 'success', text: `이용 코드 ${cleanedCode} 발급 완료!` })
      setNewCode(generateGiftCode())
      setNewNote('')
      setNewMaxUses(1)
      await loadOverview()
    } finally {
      setBusyKey('')
    }
  }

  const handleToggleCode = async (codeStr, currentActive) => {
    setBusyKey(`code:${codeStr}`)
    try {
      const { data, error } = await supabase.rpc('admin_toggle_license_code', {
        input_code: codeStr,
        input_active: !currentActive,
      })
      if (error || data?.ok === false) {
        setStatusMsg({ type: 'error', text: data?.error || error?.message || '변경 실패' })
        return
      }
      await loadOverview()
    } finally {
      setBusyKey('')
    }
  }

  const handleCopyCode = async (codeStr) => {
    try {
      await navigator.clipboard.writeText(codeStr)
      setCopiedCode(codeStr)
      window.setTimeout(() => setCopiedCode(''), 1800)
    } catch {
      // ignore
    }
  }

  const getUserPlanBadge = (u) => {
    if (u.plan_type === 'lifetime') {
      return { cls: 'is-lifetime', label: u.provider === 'owner' ? '관리자' : u.provider === 'gift' ? '평생 무료(부여)' : '평생 소장' }
    }
    const endsMs = u.trial_ends_at ? new Date(u.trial_ends_at).getTime() : 0
    const leftDays = Math.ceil((endsMs - Date.now()) / (24 * 60 * 60 * 1000))
    if (leftDays > 0) return { cls: 'is-trial', label: `체험 D-${leftDays}` }
    return { cls: 'is-expired', label: '만료' }
  }

  return (
    <div
      className="modal-backdrop admin-modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      onClick={onClose}
    >
      <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="admin-modal-header">
          <div className="admin-modal-title-group">
            <span className="admin-owner-badge">
              <Shield size={13} /> 관리자 전용
            </span>
            <h2 id="admin-modal-title">워십북 회원 · 무료 권한 관리</h2>
          </div>
          <div className="admin-header-actions">
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={loadOverview}
              disabled={loading}
              title="목록 새로고침"
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
              <span>새로고침</span>
            </button>
            <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="관리자 창 닫기">
              <X size={18} />
            </button>
          </div>
        </header>

        {/* KPI Strip */}
        <div className="admin-kpi-grid">
          <div className="admin-kpi-card">
            <span>전체 회원</span>
            <strong>{stats.total}</strong>
          </div>
          <div className="admin-kpi-card is-lifetime">
            <span>평생 무료·결제</span>
            <strong>{stats.lifetime}</strong>
          </div>
          <div className="admin-kpi-card is-trial">
            <span>체험 중</span>
            <strong>{stats.trial}</strong>
          </div>
          <div className="admin-kpi-card is-expired">
            <span>체험 만료</span>
            <strong>{stats.expired}</strong>
          </div>
        </div>

        {needsSql && (
          <div className="admin-sql-alert" role="alert">
            <strong>Supabase 관리자 SQL 적용이 필요합니다.</strong>
            <p>
              프로젝트의 <code>supabase/entitlements.sql</code> 최신 내용을 Supabase SQL Editor에 붙여넣고 <strong>Run</strong>을 1회 실행해 주세요.
            </p>
          </div>
        )}

        {statusMsg.text && (
          <div className={`admin-status-msg is-${statusMsg.type}`} role="status">
            {statusMsg.text}
          </div>
        )}

        {/* Tabs */}
        <div className="admin-tabs" role="tablist">
          <button
            id="tab-admin-users"
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`admin-tab-btn ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={14} /> 회원 · 무료 부여 ({users.length})
          </button>
          <button
            id="tab-admin-codes"
            type="button"
            role="tab"
            aria-selected={tab === 'codes'}
            className={`admin-tab-btn ${tab === 'codes' ? 'active' : ''}`}
            onClick={() => setTab('codes')}
          >
            <KeyRound size={14} /> 이용 코드 발급 ({codes.length})
          </button>
        </div>

        {/* Tab 1: Users & Direct Grant */}
        {tab === 'users' ? (
          <div className="admin-tab-body">
            <form
              className="admin-grant-form"
              onSubmit={(e) => {
                e.preventDefault()
                handleSetUserPlan(grantEmail, 'lifetime')
              }}
            >
              <input
                id="input-admin-grant-email"
                type="email"
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="가입된 이메일 입력 (예: friend@gmail.com)"
                autoComplete="off"
              />
              <button
                id="btn-admin-grant-submit"
                type="submit"
                className="btn-primary-sm"
                disabled={busyKey.startsWith('plan:') || !grantEmail.trim()}
              >
                <Crown size={14} />
                <span>평생 무료 부여</span>
              </button>
            </form>

            <div className="admin-search-row">
              <Search size={14} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이메일·이름으로 회원 검색"
              />
            </div>

            <div className="admin-list-wrap">
              {filteredUsers.length === 0 ? (
                <div className="admin-empty">
                  {loading ? '회원 목록을 불러오는 중...' : '표시할 회원이 없습니다.'}
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const badge = getUserPlanBadge(u)
                  const isSelfOwner = String(u.email || '').toLowerCase() === 'ncdavid1978@gmail.com'
                  const busy = busyKey === `plan:${String(u.email || '').toLowerCase()}`
                  return (
                    <div key={u.user_id} className="admin-row-card">
                      <div className="admin-row-main">
                        <div className="admin-row-top">
                          <strong>{u.email || '(이메일 없음)'}</strong>
                          <span className={`admin-plan-chip ${badge.cls}`}>{badge.label}</span>
                        </div>
                        <span className="admin-row-sub">
                          {u.name ? `${u.name} · ` : ''}가입 {formatShortDate(u.created_at)}
                          {u.paid_at ? ` · 활성화 ${formatShortDate(u.paid_at)}` : ''}
                        </span>
                      </div>
                      {!isSelfOwner && (
                        <button
                          type="button"
                          className={u.plan_type === 'lifetime' ? 'btn-secondary-sm' : 'btn-primary-sm'}
                          disabled={busy}
                          onClick={() =>
                            handleSetUserPlan(u.email, u.plan_type === 'lifetime' ? 'trial' : 'lifetime')
                          }
                        >
                          {u.plan_type === 'lifetime' ? '무료 해제' : '평생 무료 부여'}
                        </button>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        ) : (
          /* Tab 2: License Codes Generator & List */
          <div className="admin-tab-body">
            <form className="admin-code-form" onSubmit={handleCreateCode}>
              <div className="admin-code-inputs">
                <div className="admin-code-input-group">
                  <input
                    id="input-admin-new-code"
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="WB-XXXX-XXXX"
                  />
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => setNewCode(generateGiftCode())}
                    title="랜덤 코드 생성"
                  >
                    자동 생성
                  </button>
                </div>
                <input
                  id="input-admin-code-note"
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="메모 (예: ○○교회 찬양팀 무료 제공)"
                />
                <label className="admin-max-uses">
                  <span>사용 인원</span>
                  <input
                    id="input-admin-max-uses"
                    type="number"
                    min={1}
                    max={500}
                    value={newMaxUses}
                    onChange={(e) => setNewMaxUses(Math.max(1, Number(e.target.value) || 1))}
                  />
                </label>
              </div>
              <button
                id="btn-admin-create-code"
                type="submit"
                className="btn-primary-sm"
                disabled={busyKey === 'create-code' || !newCode.trim()}
              >
                <Plus size={14} />
                <span>코드 발급</span>
              </button>
            </form>

            <div className="admin-list-wrap">
              {codes.length === 0 ? (
                <div className="admin-empty">
                  {loading ? '코드 목록을 불러오는 중...' : '아직 발급한 이용 코드가 없습니다.'}
                </div>
              ) : (
                codes.map((c) => (
                  <div key={c.code} className={`admin-row-card ${c.is_active ? '' : 'is-disabled'}`}>
                    <div className="admin-row-main">
                      <div className="admin-row-top">
                        <code className="admin-code-mono">{c.code}</code>
                        <span className={`admin-plan-chip ${c.is_active ? 'is-trial' : 'is-expired'}`}>
                          {c.used_count} / {c.max_uses}명 사용
                        </span>
                      </div>
                      <span className="admin-row-sub">
                        {c.note || '메모 없음'} · 생성 {formatShortDate(c.created_at)}
                      </span>
                    </div>
                    <div className="admin-row-actions">
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => handleCopyCode(c.code)}
                      >
                        {copiedCode === c.code ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedCode === c.code ? '복사됨' : '복사'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        disabled={busyKey === `code:${c.code}`}
                        onClick={() => handleToggleCode(c.code, c.is_active)}
                      >
                        {c.is_active ? '비활성' : '활성화'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
