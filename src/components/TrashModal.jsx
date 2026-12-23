import React from 'react'
import { RotateCcw, Trash2, X } from 'lucide-react'
import { getContiDeletedAt, getTrashDaysLeft, isSongbookRecord, TRASH_RETENTION_DAYS } from '../utils/storage'

function fmtDate(iso) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`
}

export default function TrashModal({ isOpen, onClose, items = [], onRestore, onPurge }) {
  if (!isOpen) return null

  const sorted = [...items].sort((a, b) =>
    String(getContiDeletedAt(b)).localeCompare(String(getContiDeletedAt(a)))
  )

  const purgeOne = (c) => {
    if (window.confirm(`「${c.title}」을(를) 영구 삭제하시겠습니까?\n영구 삭제하면 복구할 수 없습니다.`)) {
      onPurge?.([c.id])
    }
  }
  const emptyAll = () => {
    if (window.confirm(`휴지통의 ${sorted.length}개 항목을 모두 영구 삭제하시겠습니까?\n복구할 수 없습니다.`)) {
      onPurge?.(sorted.map((c) => c.id))
    }
  }

  return (
    <div className="modal-backdrop no-print" id="modal-trash" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-panel trash-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <h2>🗑 휴지통 ({sorted.length})</h2>
            <p className="modal-subtitle">
              삭제한 콘티·악보집은 {TRASH_RETENTION_DAYS}일간 보관되며, 이후 자동으로 영구 삭제됩니다.
            </p>
          </div>
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>
        <div className="modal-body">
          {sorted.length === 0 ? (
            <p className="trash-empty">휴지통이 비어 있습니다.</p>
          ) : (
            <ul className="trash-list">
              {sorted.map((c) => (
                <li key={c.id} className="trash-item">
                  <div className="trash-item-info">
                    <strong>{c.title || '제목 없음'}</strong>
                    <span>
                      {isSongbookRecord(c) ? '악보집' : c.date || '콘티'} · {c.songs?.length || 0}곡 · {fmtDate(getContiDeletedAt(c))} 삭제 · {getTrashDaysLeft(c)}일 남음
                    </span>
                  </div>
                  <div className="trash-item-actions">
                    <button type="button" className="btn-secondary-sm trash-restore" onClick={() => onRestore?.(c.id)}>
                      <RotateCcw size={13} /> 복원
                    </button>
                    <button type="button" className="btn-secondary-sm trash-purge" onClick={() => purgeOne(c)}>
                      <Trash2 size={13} /> 영구 삭제
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {sorted.length > 0 && (
          <footer className="trash-footer">
            <button type="button" className="btn-secondary-sm trash-purge" onClick={emptyAll}>
              휴지통 비우기
            </button>
          </footer>
        )}
      </div>
    </div>
  )
}
