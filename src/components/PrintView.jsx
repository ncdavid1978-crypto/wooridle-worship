import React from 'react'
import { CheckCircle2, FileText, Printer, X } from 'lucide-react'
import AnnotationCanvas from './AnnotationCanvas'
import SheetMusicRenderer from './SheetMusicRenderer'

export const PAPER_SIZE_OPTIONS = [
  { key: 'A4', label: 'A4', desc: '210 × 297 mm', cssSize: 'A4 portrait' },
  { key: 'Letter', label: 'Letter', desc: '215.9 × 279.4 mm', cssSize: 'letter portrait' },
  { key: 'B5', label: 'B5', desc: '176 × 250 mm', cssSize: 'B5 portrait' },
  { key: 'A5', label: 'A5', desc: '148 × 210 mm', cssSize: 'A5 portrait' },
  { key: 'A3', label: 'A3', desc: '297 × 420 mm', cssSize: 'A3 portrait' },
]

export function getPaperSizeSpec(paperSize) {
  return PAPER_SIZE_OPTIONS.find((p) => p.key === paperSize) || PAPER_SIZE_OPTIONS[0]
}

export function PrintSettingsModal({
  isOpen,
  onClose,
  conti,
  activeSong,
  printOptions,
  setPrintOptions,
  onExecutePrint,
}) {
  if (!isOpen || !conti) return null

  const paper = getPaperSizeSpec(printOptions.paperSize)
  const songCount = printOptions.scope === 'current' ? 1 : conti.songs.length
  const totalPages = songCount + (printOptions.includeCover && printOptions.scope !== 'current' ? 1 : 0)

  return (
    <div className="modal-backdrop no-print" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="print-modal-title">
      <div className="modal-panel modal-sm" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2 id="print-modal-title">악보 출력 설정</h2>
            <p className="modal-subtitle">선택한 종이 크기({paper.label} · {paper.desc})에 잘리지 않고 꽉 차게 자동 맞춤됩니다.</p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="modal-body print-settings-body">
          <div className="print-option-group">
            <span className="print-group-label">용지 크기</span>
            <div className="print-paper-grid" role="radiogroup" aria-label="출력 용지 크기">
              {PAPER_SIZE_OPTIONS.map((opt) => {
                const selected = paper.key === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`print-paper-btn ${selected ? 'active' : ''}`}
                    onClick={() => setPrintOptions((p) => ({ ...p, paperSize: opt.key }))}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc.replace(' mm', '')}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="print-option-group">
            <span className="print-group-label">인쇄 범위</span>
            <label className="radio-card">
              <input
                type="radio"
                name="print-scope"
                checked={printOptions.scope === 'all'}
                onChange={() => setPrintOptions((p) => ({ ...p, scope: 'all' }))}
              />
              <div>
                <strong>전체 콘티 악보 ({conti.songs.length}곡)</strong>
                <span>각 곡을 1장씩 {paper.label} 규격에 맞춰 잘림 없이 출력합니다.</span>
              </div>
            </label>
            <label className="radio-card">
              <input
                type="radio"
                name="print-scope"
                checked={printOptions.scope === 'current'}
                onChange={() => setPrintOptions((p) => ({ ...p, scope: 'current' }))}
              />
              <div>
                <strong>현재 보고 있는 곡만 ({activeSong?.title || '선택된 곡'})</strong>
                <span>현재 악보 1장만 {paper.label}에 꽉 차게 바로 인쇄합니다.</span>
              </div>
            </label>
          </div>

          {printOptions.scope === 'all' && (
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={printOptions.includeCover}
                onChange={(e) => setPrintOptions((p) => ({ ...p, includeCover: e.target.checked }))}
              />
              <div>
                <strong>첫 페이지에 콘티 순서표(표지) 포함</strong>
                <span>예배명, 날짜, 곡 순서, 키, BPM, 인도자 메모 요약표 출력</span>
              </div>
            </label>
          )}

          <div className="print-option-group">
            <span className="print-group-label">펜슬 필기 · 표시 포함 여부</span>
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={printOptions.includeSharedMarks}
                onChange={(e) => setPrintOptions((p) => ({ ...p, includeSharedMarks: e.target.checked }))}
              />
              <div>
                <strong>인도자 공유 표시 (펜·형광펜·스탬프) 포함</strong>
              </div>
            </label>
            <label className="checkbox-card">
              <input
                type="checkbox"
                checked={printOptions.includePersonalMarks}
                onChange={(e) => setPrintOptions((p) => ({ ...p, includePersonalMarks: e.target.checked }))}
              />
              <div>
                <strong>내 개인 필기 포함</strong>
              </div>
            </label>
          </div>

          <div className="print-summary-banner">
            <FileText size={16} />
            <span>
              예상 출력 매수: <strong>총 {totalPages}장 ({paper.label} 세로 · 자동 맞춤)</strong>
            </span>
            <CheckCircle2 size={15} className="teal-icon" />
          </div>

          <div className="modal-footer-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              취소
            </button>
            <button id="btn-confirm-a4-print" type="button" className="btn-primary" onClick={onExecutePrint}>
              <Printer size={16} />
              <span>{paper.label} 인쇄 / PDF 저장</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PrintDocument({ conti, activeSongId, printOptions }) {
  if (!conti) return null

  const paper = getPaperSizeSpec(printOptions.paperSize)
  const songsToPrint =
    printOptions.scope === 'current'
      ? conti.songs.filter((s) => s.id === activeSongId)
      : conti.songs

  return (
    <div className="print-only-document" data-paper-size={paper.key} aria-hidden="true">
      <style>{`@page { size: ${paper.cssSize}; margin: 5mm; }`}</style>

      {/* Optional Page 1: Conti Cover / Setlist Summary Sheet */}
      {printOptions.scope === 'all' && printOptions.includeCover && (
        <section className="print-a4-page print-cover-page">
          <div className="print-cover-inner">
            <div className="print-cover-eyebrow">WOORIDLE WORSHIP · SETLIST ({paper.label})</div>
            <h1 className="print-cover-title">{conti.title}</h1>
            <div className="print-cover-meta">
              <span>예배 일시: {conti.date || '미정'}</span>
              <span>찬양 인도: {conti.leader || '찬양팀'}</span>
              <span>총 {conti.songs.length}곡</span>
            </div>
            {conti.theme && (
              <div className="print-cover-theme">
                <strong>주제 말씀 · 테마:</strong> {conti.theme}
              </div>
            )}

            <table className="print-conti-table">
              <thead>
                <tr>
                  <th style={{ width: '48px' }}>순서</th>
                  <th>찬양 제목</th>
                  <th style={{ width: '68px' }}>Key</th>
                  <th style={{ width: '74px' }}>BPM</th>
                  <th>인도자 메모 · 진행 순서</th>
                </tr>
              </thead>
              <tbody>
                {conti.songs.map((song, idx) => (
                  <tr key={song.id}>
                    <td className="mono-cell">{String(idx + 1).padStart(2, '0')}</td>
                    <td>
                      <strong>{song.title}</strong>
                      {song.artist && <div className="print-sub">{song.artist}</div>}
                    </td>
                    <td className="mono-cell key-cell">{song.key}</td>
                    <td className="mono-cell">{song.bpm || 76}</td>
                    <td>
                      {song.arrangement && (
                        <div className="print-songform-line">
                          <strong>송폼:</strong> {song.arrangement}
                        </div>
                      )}
                      <div>{song.leaderNote || (!song.arrangement ? '-' : '')}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {conti.notes && (
              <div className="print-cover-notes">
                <h3>전체 예배 흐름 메모</h3>
                <p>{conti.notes}</p>
              </div>
            )}

            <div className="print-cover-footer">
              <span>워십북 · Worship-Book</span>
              <span>{paper.label} ({paper.desc})</span>
            </div>
          </div>
        </section>
      )}

      {/* One Full-Fit Page Per Song with Exact Normalized Annotations */}
      {songsToPrint.map((song) => {
        const realIdx = conti.songs.findIndex((s) => s.id === song.id)
        return (
          <section key={song.id} className="print-a4-page">
            <div className="print-sheet-stack">
              <SheetMusicRenderer
                song={song}
                songIndex={realIdx >= 0 ? realIdx : 0}
                totalSongs={conti.songs.length}
                contiTitle={conti.title}
                contiDate={conti.date}
                showHeader
              />
              <AnnotationCanvas
                annotations={song.annotations}
                showShared={printOptions.includeSharedMarks}
                showPersonal={printOptions.includePersonalMarks}
                readOnly
              />
            </div>
          </section>
        )
      })}
    </div>
  )
}
