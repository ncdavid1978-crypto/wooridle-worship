import React from 'react'
import { ListMusic, PenTool, Printer, Search, Share2 } from 'lucide-react'

export default function MobileBottomNav({
  activePanel,
  isDrawingActive,
  onOpenConti,
  onOpenSearch,
  onTogglePencil,
  onOpenShare,
  onOpenPrint,
}) {
  return (
    <nav className="mobile-bottom-nav no-print" aria-label="모바일 빠른 메뉴">
      <button
        type="button"
        className={`mobile-nav-btn ${activePanel === 'conti' ? 'active' : ''}`}
        onClick={onOpenConti}
      >
        <ListMusic size={20} />
        <span>콘티</span>
      </button>
      <button type="button" className="mobile-nav-btn" onClick={onOpenSearch}>
        <Search size={20} />
        <span>악보검색</span>
      </button>
      <button
        type="button"
        className={`mobile-nav-btn ${isDrawingActive ? 'active' : ''}`}
        onClick={onTogglePencil}
      >
        <PenTool size={20} />
        <span>펜슬노트</span>
      </button>
      <button type="button" className="mobile-nav-btn" onClick={onOpenShare}>
        <Share2 size={20} />
        <span>공유</span>
      </button>
      <button type="button" className="mobile-nav-btn" onClick={onOpenPrint}>
        <Printer size={20} />
        <span>A4출력</span>
      </button>
    </nav>
  )
}
