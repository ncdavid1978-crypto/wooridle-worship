import React, { useState } from 'react'
import {
  Check,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react'
import {
  createTeam,
  joinTeamByCode,
  loginDemo,
  loginEmail,
  logoutAccount,
  manageTeamMember,
  registerEmail,
} from '../utils/authApi'

export default function TeamAuthModal({
  isOpen,
  onClose,
  user,
  teams,
  activeTeamId,
  onSelectTeam,
  onAuthChange,
}) {
  const [authTab, setAuthTab] = useState('login') // 'login' | 'register'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Team create / join state
  const [newTeamName, setNewTeamName] = useState('')
  const [newChurch, setNewChurch] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joinInstrument, setJoinInstrument] = useState('건반')
  const [copiedCode, setCopiedCode] = useState('')

  if (!isOpen) return null

  const activeTeam = teams.find((t) => t.id === activeTeamId) || teams[0] || null
  const isOwnerOfActive = Boolean(user && activeTeam && activeTeam.ownerId === user.id)

  const handleDemoLogin = async (role = 'leader') => {
    setBusy(true)
    setError('')
    try {
      const data = await loginDemo(role)
      onAuthChange(data.user, data.teams)
      setNotice(
        role === 'leader'
          ? '데모 인도자(김은혜) 계정으로 로그인했습니다. 팀 멤버 승인·제외를 바로 테스트해 보세요!'
          : '데모 팀원(이서연 · 건반) 계정으로 로그인했습니다.'
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleAuthSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data =
        authTab === 'login'
          ? await loginEmail({ email, password })
          : await registerEmail({ name, email, password })
      onAuthChange(data.user, data.teams)
      setEmail('')
      setPassword('')
      setName('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await logoutAccount()
    onAuthChange(null, [])
    setNotice('')
  }

  const handleCreateTeam = async (e) => {
    e.preventDefault()
    if (!newTeamName.trim()) return
    setBusy(true)
    setError('')
    try {
      const data = await createTeam({ name: newTeamName, church: newChurch })
      onAuthChange(user, data.teams)
      onSelectTeam(data.team.id)
      setNewTeamName('')
      setNewChurch('')
      setNotice(`"${data.team.name}" 팀 공간이 생성되었습니다!`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleJoinTeam = async (e) => {
    e.preventDefault()
    if (!joinCode.trim()) return
    setBusy(true)
    setError('')
    try {
      const data = await joinTeamByCode({ inviteCode: joinCode, instrument: joinInstrument })
      onAuthChange(user, data.teams)
      onSelectTeam(data.team.id)
      setJoinCode('')
      setNotice(
        data.status === 'approved'
          ? '이미 승인된 팀입니다.'
          : `"${data.team.name}"에 가입 신청했습니다. 인도자가 승인하면 팀 전용 콘티를 볼 수 있습니다.`
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleMemberAction = async (teamId, memberUserId, action) => {
    setBusy(true)
    setError('')
    try {
      const data = await manageTeamMember(teamId, memberUserId, action)
      onAuthChange(user, data.teams)
      setNotice(action === 'approve' ? '멤버를 승인했습니다. 이제 팀 콘티를 열람할 수 있습니다.' : '멤버를 제외했습니다. 즉시 접근이 차단됩니다.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const copyInviteCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(''), 1800)
    } catch {
      // ignore
    }
  }

  return (
    <div className="modal-backdrop no-print" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="team-modal-title">
      <div className="modal-panel modal-md" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2 id="team-modal-title">{user ? '찬양팀 공간 & 멤버 권한 관리' : '인도자 · 팀원 로그인'}</h2>
            <p className="modal-subtitle">
              {user
                ? '승인된 팀원은 로그인으로 바로 열람하고, 객원 세션은 비밀번호(PIN)로 초대하는 하이브리드 방식입니다.'
                : '인도자 계정으로 팀을 만들고 공유 권한을 관리하세요. 팀원은 비밀번호(PIN)로 가입 없이 볼 수도 있습니다.'}
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body">
          {!user ? (
            <>
              {/* Instant Demo Login Box */}
              <div className="demo-login-banner">
                <div className="demo-login-head">
                  <Sparkles size={16} />
                  <strong>체험용 계정으로 1초 만에 시작하기</strong>
                </div>
                <p>회원가입 절차 없이 미리 세팅된 ‘주일 2부 찬양팀(멤버 3명 + 승인 대기 1명)’을 바로 관리해 보세요.</p>
                <div className="demo-login-btns">
                  <button
                    id="btn-demo-leader-login"
                    type="button"
                    className="btn-primary-sm"
                    disabled={busy}
                    onClick={() => handleDemoLogin('leader')}
                  >
                    <Shield size={14} />
                    <span>김은혜 인도자로 로그인</span>
                  </button>
                  <button
                    id="btn-demo-member-login"
                    type="button"
                    className="btn-secondary-sm"
                    disabled={busy}
                    onClick={() => handleDemoLogin('member')}
                  >
                    <Users size={14} />
                    <span>이서연(건반 팀원)으로 체험</span>
                  </button>
                </div>
              </div>

              <div className="auth-switch-tabs">
                <button
                  type="button"
                  className={`auth-switch-btn ${authTab === 'login' ? 'active' : ''}`}
                  onClick={() => setAuthTab('login')}
                >
                  이메일 로그인
                </button>
                <button
                  type="button"
                  className={`auth-switch-btn ${authTab === 'register' ? 'active' : ''}`}
                  onClick={() => setAuthTab('register')}
                >
                  새 계정 만들기
                </button>
              </div>

              <form className="import-form" onSubmit={handleAuthSubmit}>
                {authTab === 'register' && (
                  <label className="full-width-field">
                    <span>이름 (예: 김은혜 인도자)</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="이름 입력"
                    />
                  </label>
                )}
                <label className="full-width-field">
                  <span>이메일</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="leader@church.org"
                  />
                </label>
                <label className="full-width-field">
                  <span>비밀번호 (4자 이상)</span>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                  />
                </label>
                {error && <p className="error-text">{error}</p>}
                <button type="submit" className="btn-primary" disabled={busy}>
                  <LogIn size={16} />
                  <span>{authTab === 'login' ? '로그인' : '가입하고 시작하기'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              {/* Signed-In User Bar */}
              <div className="signed-user-bar">
                <div>
                  <strong>{user.name}</strong>
                  <span>{user.email}</span>
                </div>
                <button type="button" className="btn-secondary-sm" onClick={handleLogout}>
                  <LogOut size={14} />
                  <span>로그아웃</span>
                </button>
              </div>

              {notice && <div className="team-notice-pill">{notice}</div>}
              {error && <p className="error-text">{error}</p>}

              {/* Team Selector & Active Team Members */}
              {teams.length > 0 && activeTeam && (
                <div className="team-workspace-card">
                  <div className="team-card-header">
                    <div className="team-select-group">
                      <Users size={16} />
                      <select
                        value={activeTeam.id}
                        onChange={(e) => onSelectTeam(e.target.value)}
                        aria-label="활성 찬양팀 선택"
                      >
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.church ? `[${t.church}] ` : ''}
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="invite-code-pill"
                      onClick={() => copyInviteCode(activeTeam.inviteCode)}
                      title="초대 코드 복사"
                    >
                      <KeyRound size={13} />
                      <span>초대코드: {activeTeam.inviteCode}</span>
                      {copiedCode === activeTeam.inviteCode ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>

                  {/* Member List with Approve / Revoke */}
                  <div className="member-list">
                    {activeTeam.members.map((m) => (
                      <div key={m.userId} className={`member-row status-${m.status}`}>
                        <div className="member-info">
                          <strong>
                            {m.name}
                            {m.role === 'leader' && <em className="role-tag leader">인도자</em>}
                            {m.status === 'pending' && <em className="role-tag pending">승인 대기</em>}
                          </strong>
                          <span>
                            {m.instrument || '팀원'} · {m.email}
                          </span>
                        </div>
                        {isOwnerOfActive && m.role !== 'leader' && (
                          <div className="member-actions">
                            {m.status === 'pending' && (
                              <button
                                type="button"
                                className="btn-approve-sm"
                                disabled={busy}
                                onClick={() => handleMemberAction(activeTeam.id, m.userId, 'approve')}
                              >
                                <UserCheck size={13} />
                                <span>승인</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-revoke-sm"
                              disabled={busy}
                              onClick={() => handleMemberAction(activeTeam.id, m.userId, 'remove')}
                              title="제외하면 즉시 콘티 접근이 차단됩니다"
                            >
                              <UserX size={13} />
                              <span>제외</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Create New Team or Join via Invite Code */}
              <div className="team-forms-grid">
                <form className="mini-card-form" onSubmit={handleCreateTeam}>
                  <h4>
                    <Plus size={14} /> 새 찬양팀 만들기
                  </h4>
                  <input
                    type="text"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder="팀 이름 (예: 청년부 찬양팀)"
                    required
                  />
                  <input
                    type="text"
                    value={newChurch}
                    onChange={(e) => setNewChurch(e.target.value)}
                    placeholder="교회명 (선택)"
                  />
                  <button type="submit" className="btn-primary-sm" disabled={busy}>
                    팀 생성
                  </button>
                </form>

                <form className="mini-card-form" onSubmit={handleJoinTeam}>
                  <h4>
                    <UserPlus size={14} /> 초대 코드로 팀 들어가기
                  </h4>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="초대코드 (예: WOORIDLE-2026)"
                    required
                  />
                  <input
                    type="text"
                    value={joinInstrument}
                    onChange={(e) => setJoinInstrument(e.target.value)}
                    placeholder="담당 파트 (예: 건반, 드럼, 싱어)"
                  />
                  <button type="submit" className="btn-secondary-sm" disabled={busy}>
                    가입 신청
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
