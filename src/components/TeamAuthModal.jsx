import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Cloud,
  Copy,
  HardDrive,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react'
import {
  clearSavedCredentials,
  createTeam,
  findAccountEmailByName,
  isSupabaseConfigured,
  joinTeamByCode,
  loginEmail,
  logoutAccount,
  manageTeamMember,
  readSavedCredentials,
  registerEmail,
  requestPasswordReset,
  updateAccountPassword,
} from '../utils/authApi'

function formatShortDate(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  } catch {
    return ''
  }
}

export default function TeamAuthModal({
  isOpen,
  onClose,
  user,
  teams,
  activeTeamId,
  onSelectTeam,
  onAuthChange,
  onRefreshTeams = null,
  passwordRecoveryMode = false,
  onPasswordRecoveryDone = null,
  onOpenLegal = null,
}) {
  const [authTab, setAuthTab] = useState('login') // 'login' | 'register' | 'find-id' | 'reset-password'
  const [agreedLegal, setAgreedLegal] = useState(false)
  const [email, setEmail] = useState(() => readSavedCredentials()?.email || '')
  const [password, setPassword] = useState(() => readSavedCredentials()?.password || '')
  const [rememberLogin, setRememberLogin] = useState(() => {
    const saved = readSavedCredentials()
    return saved ? saved.autoLogin !== false : true
  })
  const [hasSavedCreds, setHasSavedCreds] = useState(() => Boolean(readSavedCredentials()?.email))
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshingTeams, setRefreshingTeams] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Find ID & Password Reset state
  const [findName, setFindName] = useState('')
  const [foundAccounts, setFoundAccounts] = useState(null) // null = not searched yet, [] = none found
  const [resetName, setResetName] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetEmailSentTo, setResetEmailSentTo] = useState('')
  const [changePwOpen, setChangePwOpen] = useState(false)

  // Team create / join state
  const [newTeamName, setNewTeamName] = useState('')
  const [newChurch, setNewChurch] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joinInstrument, setJoinInstrument] = useState('건반')
  const [copiedCode, setCopiedCode] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const saved = readSavedCredentials()
    setHasSavedCreds(Boolean(saved?.email))
    if (!user && saved?.email) {
      setEmail((prev) => prev || saved.email)
      setPassword((prev) => prev || saved.password || '')
      setRememberLogin(saved.autoLogin !== false)
    }
    if (user && typeof onRefreshTeams === 'function') {
      setRefreshingTeams(true)
      Promise.resolve(onRefreshTeams())
        .catch(() => {})
        .finally(() => setRefreshingTeams(false))
    }
  }, [isOpen, user?.id])

  if (!isOpen) return null

  const activeTeam = teams.find((t) => t.id === activeTeamId) || teams[0] || null
  const isOwnerOfActive = Boolean(user && activeTeam && activeTeam.ownerId === user.id)

  const switchAuthTab = (nextTab) => {
    setAuthTab(nextTab)
    setError('')
    setNotice('')
    if (nextTab !== 'find-id') setFoundAccounts(null)
    if (nextTab !== 'reset-password') setResetEmailSentTo('')
  }

  const handleClearSavedLogin = () => {
    clearSavedCredentials()
    setHasSavedCreds(false)
    setEmail('')
    setPassword('')
    setRememberLogin(false)
    setNotice('이 기기에 저장된 아이디·비밀번호를 삭제했습니다.')
  }

  const handleAuthSubmit = async (e) => {
    e.preventDefault()
    if (authTab !== 'login' && !agreedLegal) {
      setError('회원가입을 위해 이용약관·저작권 안내 및 개인정보처리방침에 동의해 주세요.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data =
        authTab === 'login'
          ? await loginEmail({ email, password, remember: rememberLogin })
          : await registerEmail({ name, email, password, remember: rememberLogin })
      setHasSavedCreds(Boolean(rememberLogin))
      if (data?.needsEmailConfirmation) {
        setNotice('가입 인증 메일을 보냈습니다. 메일함에서 인증 링크를 누른 뒤 로그인해 주세요.')
        setAuthTab('login')
        setPassword('')
        return
      }
      onAuthChange(data.user, data.teams)
      if (!rememberLogin) {
        setEmail('')
        setPassword('')
      }
      setName('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleFindIdSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    setFoundAccounts(null)
    try {
      const res = await findAccountEmailByName({ name: findName })
      setFoundAccounts(res.accounts || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleRequestPasswordReset = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!isSupabaseConfigured && newPassword !== confirmPassword) {
      setError('새 비밀번호와 비밀번호 확인이 일치하지 않습니다.')
      return
    }
    setBusy(true)
    try {
      const res = await requestPasswordReset({
        email: resetEmail,
        name: resetName,
        newPassword,
      })
      if (res.mode === 'email-sent') {
        setResetEmailSentTo(res.email)
        setNotice(`${res.email} 주소로 비밀번호 재설정 링크를 보냈습니다.`)
      } else {
        setEmail(res.email)
        setPassword('')
        setResetName('')
        setResetEmail('')
        setNewPassword('')
        setConfirmPassword('')
        setAuthTab('login')
        setNotice('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleSaveNewPassword = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (newPassword.length < 6) {
      setError('새 비밀번호는 6자 이상으로 입력해 주세요.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('새 비밀번호와 비밀번호 확인이 일치하지 않습니다.')
      return
    }
    setBusy(true)
    try {
      const res = await updateAccountPassword({ newPassword })
      if (res?.user) {
        onAuthChange(res.user, res.teams || [])
      }
      setNewPassword('')
      setConfirmPassword('')
      setChangePwOpen(false)
      if (passwordRecoveryMode && typeof onPasswordRecoveryDone === 'function') {
        onPasswordRecoveryDone()
      }
      setNotice('새 비밀번호가 안전하게 저장되었습니다!')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await logoutAccount()
    onAuthChange(null, [])
    setAuthTab('login')
    setChangePwOpen(false)
    const saved = readSavedCredentials()
    if (saved?.email) {
      setEmail(saved.email)
      setPassword(saved.password || '')
      setRememberLogin(saved.autoLogin !== false)
      setHasSavedCreds(true)
    } else {
      setEmail('')
      setPassword('')
      setHasSavedCreds(false)
    }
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

  const modalTitle = passwordRecoveryMode
    ? '새 비밀번호 설정'
    : user
      ? '찬양팀 공간 & 멤버 관리'
      : authTab === 'find-id'
        ? '아이디(이메일) 찾기'
        : authTab === 'reset-password'
          ? '비밀번호 찾기 · 재설정'
          : '로그인 · 회원가입'

  const modalSubtitle = passwordRecoveryMode
    ? '이메일 재설정 링크가 확인되었습니다. 앞으로 사용할 새 비밀번호를 입력해 주세요.'
    : user
      ? '승인된 팀원은 로그인으로 바로 열람하고, 객원 세션은 비밀번호(PIN)로 초대할 수 있습니다.'
      : authTab === 'find-id'
        ? '가입 시 입력한 이름으로 등록된 이메일(아이디)을 안전하게 확인합니다.'
        : authTab === 'reset-password'
          ? isSupabaseConfigured
            ? '가입한 이메일 주소로 비밀번호 재설정 링크를 보내드립니다.'
            : '가입한 이름과 이메일을 확인한 뒤 새 비밀번호를 바로 설정합니다.'
          : '계정을 만들고 찬양팀을 생성하거나 초대 코드로 팀에 참여하세요.'

  return (
    <div className="modal-backdrop no-print" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="team-modal-title">
      <div className="modal-panel modal-md" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2 id="team-modal-title">{modalTitle}</h2>
            <p className="modal-subtitle">{modalSubtitle}</p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body">
          <div className={`cloud-mode-banner ${isSupabaseConfigured ? 'is-cloud' : 'is-local'}`}>
            {isSupabaseConfigured ? <Cloud size={15} /> : <HardDrive size={15} />}
            <span>
              {isSupabaseConfigured
                ? '클라우드 동기화 활성화됨 — 모든 기기(폰·패드·PC)에서 계정과 팀 콘티가 실시간 연동됩니다.'
                : '현재 기기 저장 모드 — 이 브라우저에서 바로 가입·사용 가능하며, Supabase 연결 시 모든 팀원 기기와 실시간 동기화됩니다.'}
            </span>
          </div>

          {passwordRecoveryMode ? (
            <form className="import-form" onSubmit={handleSaveNewPassword}>
              {notice && <div className="team-notice-pill">{notice}</div>}
              <label className="full-width-field">
                <span>새 비밀번호 (6자 이상)</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="새 비밀번호 6자 이상 입력"
                  autoFocus
                />
              </label>
              <label className="full-width-field">
                <span>새 비밀번호 확인</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="새 비밀번호를 한 번 더 입력"
                />
              </label>
              {error && <p className="error-text">{error}</p>}
              <button type="submit" className="btn-primary" disabled={busy}>
                <Lock size={16} />
                <span>{busy ? '저장 중...' : '새 비밀번호 저장'}</span>
              </button>
            </form>
          ) : !user ? (
            <>
              {authTab === 'login' || authTab === 'register' ? (
                <>
                  <div className="auth-switch-tabs">
                    <button
                      type="button"
                      className={`auth-switch-btn ${authTab === 'login' ? 'active' : ''}`}
                      onClick={() => switchAuthTab('login')}
                    >
                      이메일 로그인
                    </button>
                    <button
                      type="button"
                      className={`auth-switch-btn ${authTab === 'register' ? 'active' : ''}`}
                      onClick={() => switchAuthTab('register')}
                    >
                      새 계정 회원가입
                    </button>
                  </div>

                  {notice && <div className="team-notice-pill">{notice}</div>}

                  <form id="auth-login-form" className="import-form" autoComplete="on" onSubmit={handleAuthSubmit}>
                    {authTab === 'register' && (
                      <label className="full-width-field">
                        <span>이름 (예: 홍길동 인도자)</span>
                        <input
                          id="auth-name"
                          name="name"
                          type="text"
                          autoComplete="name"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="이름 또는 직분 입력"
                        />
                      </label>
                    )}
                    <label className="full-width-field">
                      <span>이메일 (아이디)</span>
                      <input
                        id="auth-email"
                        name="username"
                        type="email"
                        inputMode="email"
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@church.org"
                      />
                    </label>
                    <label className="full-width-field">
                      <span>비밀번호 (6자 이상)</span>
                      <input
                        id="auth-password"
                        name="password"
                        type="password"
                        autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="6자 이상 입력"
                      />
                    </label>
                    <div className="auth-remember-row">
                      <label className="auth-remember-check">
                        <input
                          id="chk-remember-login"
                          type="checkbox"
                          checked={rememberLogin}
                          onChange={(e) => setRememberLogin(e.target.checked)}
                        />
                        <span>
                          <strong>아이디·비밀번호 자동 저장 &amp; 자동 로그인</strong>
                          <em>다시 접속할 때 자동으로 로그인됩니다</em>
                        </span>
                      </label>
                      {hasSavedCreds && authTab === 'login' && (
                        <button
                          type="button"
                          id="btn-clear-saved-login"
                          className="auth-clear-saved-btn"
                          onClick={handleClearSavedLogin}
                        >
                          저장 정보 삭제
                        </button>
                      )}
                    </div>
                    {authTab === 'register' && (
                      <div className="auth-legal-consent">
                        <label className="auth-legal-check">
                          <input
                            id="chk-agree-legal"
                            type="checkbox"
                            checked={agreedLegal}
                            onChange={(e) => {
                              setAgreedLegal(e.target.checked)
                              if (e.target.checked) setError('')
                            }}
                          />
                          <span>
                            <strong>[필수]</strong>{' '}
                            <button
                              type="button"
                              className="auth-legal-link"
                              onClick={() => onOpenLegal?.('copyright')}
                            >
                              이용약관·저작권 안내
                            </button>{' '}
                            및{' '}
                            <button
                              type="button"
                              className="auth-legal-link"
                              onClick={() => onOpenLegal?.('privacy')}
                            >
                              개인정보처리방침
                            </button>
                            에 동의합니다.
                          </span>
                        </label>
                      </div>
                    )}
                    {error && <p className="error-text">{error}</p>}
                    <button type="submit" className="btn-primary" disabled={busy}>
                      <LogIn size={16} />
                      <span>{busy ? '처리 중...' : authTab === 'login' ? '로그인' : '회원가입 완료'}</span>
                    </button>
                  </form>

                  {authTab === 'login' && (
                    <div className="auth-help-links">
                      <button
                        type="button"
                        id="btn-open-find-id"
                        className="auth-help-link-btn"
                        onClick={() => switchAuthTab('find-id')}
                      >
                        아이디(이메일) 찾기
                      </button>
                      <span className="auth-help-divider" aria-hidden="true">|</span>
                      <button
                        type="button"
                        id="btn-open-reset-pw"
                        className="auth-help-link-btn"
                        onClick={() => {
                          setResetEmail(email)
                          switchAuthTab('reset-password')
                        }}
                      >
                        비밀번호 찾기
                      </button>
                    </div>
                  )}
                </>
              ) : authTab === 'find-id' ? (
                <>
                  <div className="auth-subview-header">
                    <button
                      type="button"
                      className="auth-back-btn"
                      onClick={() => switchAuthTab('login')}
                    >
                      <ArrowLeft size={14} />
                      <span>로그인으로 돌아가기</span>
                    </button>
                  </div>

                  <form className="import-form" onSubmit={handleFindIdSubmit}>
                    <label className="full-width-field">
                      <span>가입 시 등록한 이름</span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={findName}
                        onChange={(e) => setFindName(e.target.value)}
                        placeholder="예: 홍길동 인도자"
                        autoFocus
                      />
                    </label>
                    {error && <p className="error-text">{error}</p>}
                    <button type="submit" id="btn-submit-find-id" className="btn-primary" disabled={busy}>
                      <Search size={16} />
                      <span>{busy ? '조회 중...' : '아이디(이메일) 찾기'}</span>
                    </button>
                  </form>

                  {foundAccounts !== null && (
                    <div className="found-account-box">
                      {foundAccounts.length === 0 ? (
                        <p className="found-account-empty">
                          입력하신 이름으로 가입된 계정을 찾지 못했습니다. 띄어쓰기나 직분 포함 여부를 확인해 주세요.
                        </p>
                      ) : (
                        <>
                          <div className="found-account-title">
                            등록된 이메일 계정 ({foundAccounts.length}건)
                          </div>
                          <ul className="found-account-list">
                            {foundAccounts.map((acc, idx) => (
                              <li key={`${acc.maskedEmail}-${idx}`} className="found-account-item">
                                <strong className="found-account-email">{acc.maskedEmail}</strong>
                                {acc.createdAt && (
                                  <span className="found-account-date">
                                    가입일 {formatShortDate(acc.createdAt)}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                          <p className="found-account-hint">
                            개인정보 보호를 위해 이메일 일부가 가려져 표시됩니다.
                          </p>
                        </>
                      )}
                      <div className="auth-result-actions">
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => switchAuthTab('login')}
                        >
                          로그인 하러가기
                        </button>
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => {
                            setResetName(findName)
                            switchAuthTab('reset-password')
                          }}
                        >
                          비밀번호 찾기
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="auth-subview-header">
                    <button
                      type="button"
                      className="auth-back-btn"
                      onClick={() => switchAuthTab('login')}
                    >
                      <ArrowLeft size={14} />
                      <span>로그인으로 돌아가기</span>
                    </button>
                  </div>

                  {notice && <div className="team-notice-pill">{notice}</div>}

                  {resetEmailSentTo ? (
                    <div className="found-account-box">
                      <div className="found-account-title">재설정 메일 발송 완료</div>
                      <p className="found-account-hint">
                        <strong>{resetEmailSentTo}</strong> 메일함(스팸함 포함)에서 비밀번호 재설정 링크를 클릭하면
                        이 앱에서 바로 새 비밀번호를 설정할 수 있습니다.
                      </p>
                      <div className="auth-result-actions">
                        <button
                          type="button"
                          className="btn-primary-sm"
                          onClick={() => {
                            setEmail(resetEmailSentTo)
                            switchAuthTab('login')
                          }}
                        >
                          로그인 화면으로
                        </button>
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => setResetEmailSentTo('')}
                        >
                          다른 이메일로 다시 보내기
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form className="import-form" onSubmit={handleRequestPasswordReset}>
                      {!isSupabaseConfigured && (
                        <label className="full-width-field">
                          <span>가입 시 등록한 이름</span>
                          <input
                            type="text"
                            required
                            value={resetName}
                            onChange={(e) => setResetName(e.target.value)}
                            placeholder="가입 시 입력한 이름"
                            autoFocus
                          />
                        </label>
                      )}
                      <label className="full-width-field">
                        <span>가입한 이메일 주소</span>
                        <input
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="example@church.org"
                          autoFocus={isSupabaseConfigured}
                        />
                      </label>
                      {!isSupabaseConfigured && (
                        <>
                          <label className="full-width-field">
                            <span>새 비밀번호 (6자 이상)</span>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="새 비밀번호 6자 이상 입력"
                            />
                          </label>
                          <label className="full-width-field">
                            <span>새 비밀번호 확인</span>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="새 비밀번호를 한 번 더 입력"
                            />
                          </label>
                        </>
                      )}
                      {error && <p className="error-text">{error}</p>}
                      <button type="submit" id="btn-submit-reset-pw" className="btn-primary" disabled={busy}>
                        {isSupabaseConfigured ? <Mail size={16} /> : <Lock size={16} />}
                        <span>
                          {busy
                            ? '처리 중...'
                            : isSupabaseConfigured
                              ? '비밀번호 재설정 메일 보내기'
                              : '새 비밀번호로 재설정'}
                        </span>
                      </button>
                    </form>
                  )}

                  <div className="auth-help-links">
                    <button
                      type="button"
                      className="auth-help-link-btn"
                      onClick={() => switchAuthTab('find-id')}
                    >
                      이메일이 기억나지 않나요? 아이디 찾기
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              {/* Signed-In User Bar */}
              <div className="signed-user-bar">
                <div>
                  <strong>{user.name}</strong>
                  <span>{user.email}</span>
                </div>
                <div className="signed-user-actions">
                  <button
                    type="button"
                    id="btn-toggle-change-pw"
                    className="btn-secondary-sm"
                    onClick={() => {
                      setChangePwOpen((v) => !v)
                      setError('')
                      setNewPassword('')
                      setConfirmPassword('')
                    }}
                  >
                    <Lock size={14} />
                    <span>비밀번호 변경</span>
                  </button>
                  <button type="button" className="btn-secondary-sm" onClick={handleLogout}>
                    <LogOut size={14} />
                    <span>로그아웃</span>
                  </button>
                </div>
              </div>

              {hasSavedCreds && (
                <div className="auto-login-status-row">
                  <span>
                    <Check size={13} /> 이 기기에 <strong>아이디·비밀번호 자동 로그인</strong>이 켜져 있습니다.
                  </span>
                  <button
                    type="button"
                    className="auth-clear-saved-btn"
                    onClick={() => {
                      clearSavedCredentials()
                      setHasSavedCreds(false)
                      setRememberLogin(false)
                      setNotice('이 기기의 자동 로그인 저장 정보를 해제했습니다.')
                    }}
                  >
                    자동 로그인 해제
                  </button>
                </div>
              )}

              {changePwOpen && (
                <form className="mini-card-form change-pw-card" onSubmit={handleSaveNewPassword}>
                  <h4>
                    <Lock size={14} /> 새 비밀번호로 변경
                  </h4>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="새 비밀번호 (6자 이상)"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="새 비밀번호 확인"
                  />
                  <div className="auth-result-actions">
                    <button type="submit" className="btn-primary-sm" disabled={busy}>
                      {busy ? '변경 중...' : '변경 저장'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => setChangePwOpen(false)}
                    >
                      취소
                    </button>
                  </div>
                </form>
              )}

              {notice && <div className="team-notice-pill">{notice}</div>}
              {error && <p className="error-text">{error}</p>}

              {/* Team Selector & Active Team Members */}
              {teams.length > 0 && activeTeam && (() => {
                const pendingMembers = (activeTeam.members || []).filter((m) => m.status === 'pending')
                const approvedMembers = (activeTeam.members || []).filter((m) => m.status !== 'pending')
                const handleManualRefresh = async () => {
                  if (!onRefreshTeams || refreshingTeams) return
                  setRefreshingTeams(true)
                  setError('')
                  try {
                    await onRefreshTeams()
                    setNotice('최신 팀원 신청 목록을 불러왔습니다.')
                  } catch {
                    // ignore
                  } finally {
                    setRefreshingTeams(false)
                  }
                }
                const handleApproveAllInTeam = async () => {
                  if (!isOwnerOfActive || pendingMembers.length === 0 || busy) return
                  setBusy(true)
                  setError('')
                  try {
                    let latestTeams = teams
                    for (const pm of pendingMembers) {
                      const data = await manageTeamMember(activeTeam.id, pm.userId, 'approve')
                      latestTeams = data.teams
                    }
                    onAuthChange(user, latestTeams)
                    setNotice(`대기 중인 팀원 ${pendingMembers.length}명을 모두 승인했습니다!`)
                  } catch (err) {
                    setError(err.message)
                  } finally {
                    setBusy(false)
                  }
                }
                return (
                  <div className="team-workspace-card">
                    <div className="team-card-header">
                      <div className="team-select-group">
                        <Users size={16} />
                        <select
                          value={activeTeam.id}
                          onChange={(e) => onSelectTeam(e.target.value)}
                          aria-label="활성 찬양팀 선택"
                        >
                          {teams.map((t) => {
                            const tPending = (t.members || []).filter((m) => m.status === 'pending').length
                            return (
                              <option key={t.id} value={t.id}>
                                {t.church ? `[${t.church}] ` : ''}
                                {t.name}
                                {tPending > 0 ? ` (대기 ${tPending})` : ''}
                              </option>
                            )
                          })}
                        </select>
                      </div>
                      <div className="team-header-right-tools">
                        {onRefreshTeams && (
                          <button
                            id="btn-refresh-team-members"
                            type="button"
                            className="team-refresh-btn"
                            disabled={refreshingTeams}
                            onClick={handleManualRefresh}
                            title="새 팀 가입 신청 확인 (새로고침)"
                          >
                            <RefreshCw size={13} className={refreshingTeams ? 'spin' : ''} />
                            <span>{refreshingTeams ? '확인 중' : '새로고침'}</span>
                          </button>
                        )}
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
                    </div>

                    {/* Pinned Pending Approvals Section (always right on top!) */}
                    {pendingMembers.length > 0 && (
                      <div className="modal-pending-box">
                        <div className="modal-pending-head">
                          <strong>🔔 가입 승인 대기 ({pendingMembers.length}명)</strong>
                          {isOwnerOfActive && pendingMembers.length > 1 && (
                            <button
                              type="button"
                              className="btn-approve-all-sm"
                              disabled={busy}
                              onClick={handleApproveAllInTeam}
                            >
                              <UserCheck size={13} />
                              <span>모두 승인</span>
                            </button>
                          )}
                        </div>
                        <div className="member-list">
                          {pendingMembers.map((m) => (
                            <div key={m.userId} className="member-row status-pending">
                              <div className="member-info">
                                <strong>
                                  {m.name}
                                  <em className="role-tag pending">승인 대기</em>
                                </strong>
                                <span>
                                  {m.instrument || '팀원'} · {m.email}
                                </span>
                              </div>
                              {isOwnerOfActive && (
                                <div className="member-actions">
                                  <button
                                    type="button"
                                    className="btn-approve-sm"
                                    disabled={busy}
                                    onClick={() => handleMemberAction(activeTeam.id, m.userId, 'approve')}
                                  >
                                    <UserCheck size={13} />
                                    <span>바로 승인</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-revoke-sm"
                                    disabled={busy}
                                    onClick={() => handleMemberAction(activeTeam.id, m.userId, 'remove')}
                                  >
                                    <UserX size={13} />
                                    <span>거절</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Approved Roster */}
                    <div className="member-list">
                      {approvedMembers.map((m) => (
                        <div key={m.userId} className={`member-row status-${m.status}`}>
                          <div className="member-info">
                            <strong>
                              {m.name}
                              {m.role === 'leader' && <em className="role-tag leader">인도자</em>}
                            </strong>
                            <span>
                              {m.instrument || '팀원'} · {m.email}
                            </span>
                          </div>
                          {isOwnerOfActive && m.role !== 'leader' && (
                            <div className="member-actions">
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
                )
              })()}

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
