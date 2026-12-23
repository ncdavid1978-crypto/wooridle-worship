import React, { useRef, useState } from 'react'
import {
  Check,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  buildSongFromImageDraft,
  compressSheetDataUrl,
  readFileAsCompressedSheet,
} from '../utils/sheetFileImport'
import { MUSICAL_KEYS } from '../utils/transpose'

const KEY_CHOICES = [...MUSICAL_KEYS, 'Am', 'Bm', 'Dm', 'Em']

export default function QuickSheetBatchUploader({
  targetLabel = '내 악보 보관함',
  onCommitSongs,
  onClose,
}) {
  const [drafts, setDrafts] = useState([])
  const [processing, setProcessing] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const fileInputRef = useRef(null)

  const handleIncomingFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f && f.type?.startsWith('image/'))
    if (files.length === 0) {
      setErrorMsg('이미지 파일(JPG, PNG, WEBP)을 선택해 주세요.')
      return
    }
    setErrorMsg('')
    setProcessing(true)
    try {
      const results = []
      for (const file of files) {
        try {
          const draft = await readFileAsCompressedSheet(file)
          results.push(draft)
        } catch {
          // skip unreadable image
        }
      }
      if (results.length > 0) {
        setDrafts((prev) => [...prev, ...results])
      } else {
        setErrorMsg('선택한 이미지를 읽을 수 없습니다. 다른 파일을 선택해 주세요.')
      }
    } finally {
      setProcessing(false)
    }
  }

  const handlePasteEvent = async (e) => {
    const items = Array.from(e.clipboardData?.items || [])
    const imgFiles = items
      .filter((it) => it.type?.startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter(Boolean)
    if (imgFiles.length === 0) return
    e.preventDefault()
    await handleIncomingFiles(imgFiles)
  }

  const handleClipboardButton = async () => {
    setErrorMsg('')
    if (!navigator.clipboard?.read) {
      setErrorMsg('이 브라우저에서는 키보드 Ctrl+V (또는 붙여넣기)를 이용해 주세요.')
      return
    }
    setProcessing(true)
    try {
      const clipItems = await navigator.clipboard.read()
      const newDrafts = []
      for (const item of clipItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'))
        if (!imageType) continue
        const blob = await item.getType(imageType)
        const raw = await new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
          reader.onerror = () => resolve('')
          reader.readAsDataURL(blob)
        })
        if (!raw) continue
        const compressed = await compressSheetDataUrl(raw)
        newDrafts.push({
          draftId: `draft-clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          fileName: '클립보드 악보',
          title: `복사한 악보 ${drafts.length + newDrafts.length + 1}`,
          key: 'G',
          keySource: '',
          bpm: 76,
          artist: '',
          dataUrl: compressed,
        })
      }
      if (newDrafts.length > 0) {
        setDrafts((prev) => [...prev, ...newDrafts])
      } else {
        setErrorMsg('클립보드에 복사된 악보 이미지가 없습니다. 먼저 악보 이미지를 복사해 주세요.')
      }
    } catch {
      setErrorMsg('클립보드 접근이 거부되었습니다. 아래 영역을 누른 뒤 Ctrl+V로 붙여넣어 주세요.')
    } finally {
      setProcessing(false)
    }
  }

  const updateDraft = (draftId, patch) => {
    setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? { ...d, ...patch } : d)))
  }

  const removeDraft = (draftId) => {
    setDrafts((prev) => prev.filter((d) => d.draftId !== draftId))
  }

  const handleCommitAll = () => {
    if (drafts.length === 0) return
    const songs = drafts.map((d, idx) => buildSongFromImageDraft(d, idx))
    onCommitSongs?.(songs)
    setDrafts([])
    setErrorMsg('')
  }

  return (
    <section
      id="quick-batch-uploader"
      className="batch-uploader-panel"
      onPaste={handlePasteEvent}
      aria-label="악보 이미지 여러 장 한 번에 추가"
    >
      <div className="batch-uploader-head">
        <div>
          <h3>
            <ImagePlus size={15} />
            <span>악보 사진 여러 장 한 번에 올리기 → {targetLabel}</span>
          </h3>
          <p>
            파일명(예: <code>은혜(G).jpg</code>)에서 <strong>제목과 원곡 키를 자동 인식</strong>합니다. 여러 장을 한꺼번에 고르거나 끌어다 놓으세요.
          </p>
        </div>
        {onClose && (
          <button type="button" className="icon-btn-subtle" onClick={onClose} aria-label="업로더 닫기">
            <X size={16} />
          </button>
        )}
      </div>

      {/* Dropzone + Multi-file Picker + Clipboard Paste */}
      <div
        className={`batch-dropzone ${dragActive ? 'is-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragActive(false)
          handleIncomingFiles(e.dataTransfer?.files)
        }}
      >
        <input
          ref={fileInputRef}
          id="input-batch-sheet-files"
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            handleIncomingFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="batch-dropzone-actions">
          <button
            id="btn-batch-pick-files"
            type="button"
            className="btn-primary-sm"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
          >
            {processing ? <Loader2 size={14} className="spin-icon" /> : <Upload size={14} />}
            <span>{processing ? '이미지 처리 중...' : '악보 사진 선택 (여러 장 가능)'}</span>
          </button>
          <button
            id="btn-batch-paste-clip"
            type="button"
            className="btn-secondary-sm"
            disabled={processing}
            onClick={handleClipboardButton}
          >
            <ClipboardPaste size={14} />
            <span>복사한 악보 붙여넣기</span>
          </button>
        </div>
        <span className="batch-dropzone-hint">
          또는 악보 이미지(JPG · PNG)를 이 박스 안으로 끌어다 놓거나 Ctrl+V 하세요
        </span>
        <span className="batch-dropzone-legal">
          ※ 정식 구매 또는 CCLI 등 적법한 이용 권한이 있는 악보만 업로드해 주세요.
        </span>
      </div>

      {errorMsg && (
        <div className="library-share-error" role="alert">
          {errorMsg}
        </div>
      )}

      {/* Pending Queue Preview with Instant Title / Key Quick-Edit */}
      {drafts.length > 0 && (
        <div className="batch-queue-wrap">
          <div className="batch-queue-head">
            <strong>
              <Sparkles size={13} />
              <span>추가 대기 중인 악보 ({drafts.length}곡)</span>
            </strong>
            <div className="batch-queue-actions">
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => setDrafts([])}
              >
                목록 비우기
              </button>
              <button
                id="btn-batch-commit-all"
                type="button"
                className="btn-primary-sm"
                onClick={handleCommitAll}
              >
                <Check size={14} />
                <span>{drafts.length}곡 한꺼번에 저장</span>
              </button>
            </div>
          </div>

          <ul id="batch-draft-list" className="batch-draft-list">
            {drafts.map((draft, idx) => (
              <li key={draft.draftId} className="batch-draft-row">
                <span className="batch-draft-num">{idx + 1}</span>
                <img src={draft.dataUrl} alt={draft.title} className="batch-draft-thumb" />
                <div className="batch-draft-fields">
                  <input
                    type="text"
                    className="batch-draft-title-input"
                    value={draft.title}
                    onChange={(e) => updateDraft(draft.draftId, { title: e.target.value })}
                    placeholder="찬양 제목"
                    aria-label={`${idx + 1}번 악보 제목`}
                  />
                  {draft.keySource && (
                    <span className="batch-draft-auto-tag">
                      {draft.keySource === 'filename' ? '파일명 키 자동인식' : '선곡집 원곡키 자동매칭'}
                    </span>
                  )}
                </div>
                <select
                  className="batch-draft-key-select"
                  value={draft.key}
                  onChange={(e) => updateDraft(draft.draftId, { key: e.target.value, keySource: '' })}
                  aria-label={`${draft.title} 코드 선택`}
                >
                  {KEY_CHOICES.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="rec-idx-icon-btn songbook-del-song"
                  onClick={() => removeDraft(draft.draftId)}
                  aria-label={`${draft.title} 제거`}
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>

          <div className="batch-queue-footer">
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Plus size={13} />
              <span>사진 더 추가</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleCommitAll}
            >
              <Check size={15} />
              <span>{targetLabel}에 {drafts.length}곡 한꺼번에 저장</span>
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
