import React from 'react'

/**
 * Custom chromatic tuner dial/needle icon sized to match Lucide icons.
 */
export default function TunerIcon({ size = 16, className = '', strokeWidth = 1.9, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {/* Outer semicircular meter arc */}
      <path d="M4.2 16.5a8.5 8.5 0 0 1 15.6 0" />
      {/* Base line */}
      <path d="M3 18.5h18" />
      {/* Meter scale ticks */}
      <path d="M12 6.8v2" />
      <path d="M6.4 9.9l1.3 1.3" />
      <path d="M17.6 9.9l-1.3 1.3" />
      {/* Tuning needle tilted slightly toward center-sweet-spot */}
      <path d="M12 18.5l2.6-7.6" />
      {/* Needle pivot dot */}
      <circle cx="12" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  )
}
