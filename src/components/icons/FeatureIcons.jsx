import React, { useId } from 'react';

export function SchoolBuildingIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const wall = `sb-w-${uid}`;
  const roof = `sb-r-${uid}`;
  const door = `sb-d-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={wall} x1="8" y1="20" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f0f9ff" />
          <stop offset="1" stopColor="#bae6fd" />
        </linearGradient>
        <linearGradient id={roof} x1="6" y1="8" x2="42" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38bdf8" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id={door} x1="20" y1="27" x2="28" y2="41" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0369a1" />
          <stop offset="1" stopColor="#075985" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.5" rx="16" ry="2.2" fill="#0284c7" fillOpacity="0.16" />
      <rect x="9" y="21" width="30" height="19.5" rx="3.5" fill={`url(#${wall})`} stroke="#38bdf8" strokeWidth="1.2" />
      <path d="M5.5 22.5L22.2 9.4C23.3 8.5 24.7 8.5 25.8 9.4L42.5 22.5C43.2 23 42.8 24 41.9 24H6.1C5.2 24 4.8 23 5.5 22.5Z" fill={`url(#${roof})`} />
      <path d="M9 22.5L24 10.7L39 22.5" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="24" cy="17" r="3" fill="#fef08a" stroke="#0284c7" strokeWidth="1" />
      <path d="M24 15.6V17.2L25.1 17.9" stroke="#0284c7" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M20 31.5C20 29.6 21.6 28 23.5 28H24.5C26.4 28 28 29.6 28 31.5V40.5H20V31.5Z" fill={`url(#${door})`} />
      <rect x="12.5" y="26.5" width="4.8" height="4.8" rx="1.2" fill="#38bdf8" />
      <rect x="30.7" y="26.5" width="4.8" height="4.8" rx="1.2" fill="#38bdf8" />
    </svg>
  );
}

export function StudentAddIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const body = `sa-b-${uid}`;
  const badge = `sa-p-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={body} x1="10" y1="8" x2="32" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4b5fd" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={badge} x1="27" y1="25" x2="41" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="21" cy="40.5" rx="13" ry="2.2" fill="#6d28d9" fillOpacity="0.16" />
      <circle cx="20.5" cy="15" r="7" fill={`url(#${body})`} />
      <circle cx="18.3" cy="12.6" r="1.8" fill="#fff" fillOpacity="0.35" />
      <path d="M8.5 36.5C8.5 29.5 13.8 25 20.5 25C27.2 25 32.5 29.5 32.5 36.5C32.5 38 31.3 39.2 29.8 39.2H11.2C9.7 39.2 8.5 38 8.5 36.5Z" fill={`url(#${body})`} />
      <path d="M16.5 25.5L20.5 29.5L24.5 25.5" stroke="#ede9fe" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="34" cy="32" r="8" fill={`url(#${badge})`} stroke="#fff" strokeWidth="2" />
      <path d="M34 28.6V35.4M30.6 32H37.4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function TeacherCapIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const cap = `tc-c-${uid}`;
  const base = `tc-b-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={cap} x1="7" y1="10" x2="41" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f472b6" />
          <stop offset="1" stopColor="#be185d" />
        </linearGradient>
        <linearGradient id={base} x1="14" y1="22" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fbcfe8" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="39.5" rx="14" ry="2" fill="#be185d" fillOpacity="0.16" />
      <path d="M13.5 21.5V30.5C13.5 33.5 18.2 35.8 24 35.8C29.8 35.8 34.5 33.5 34.5 30.5V21.5H13.5Z" fill={`url(#${base})`} stroke="#db2777" strokeWidth="1.1" />
      <path d="M6.5 18.2L22.5 11.4C23.5 11 24.5 11 25.5 11.4L41.5 18.2C42.3 18.5 42.3 19.7 41.5 20L25.5 26.8C24.5 27.2 23.5 27.2 22.5 26.8L6.5 20C5.7 19.7 5.7 18.5 6.5 18.2Z" fill={`url(#${cap})`} />
      <path d="M38.5 20.5V30" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="38.5" cy="31.5" r="2.6" fill="#fbbf24" />
      <circle cx="24" cy="18.8" r="2" fill="#fff" fillOpacity="0.65" />
    </svg>
  );
}

export function ViolationWarnIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const tri = `vw-t-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={tri} x1="10" y1="8" x2="39" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fde047" />
          <stop offset="0.45" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.5" rx="15" ry="2.2" fill="#ea580c" fillOpacity="0.18" />
      <path d="M20.6 9.8C22.1 7.1 25.9 7.1 27.4 9.8L40.8 34C42.3 36.7 40.3 40 37.3 40H10.7C7.7 40 5.7 36.7 7.2 34L20.6 9.8Z" fill={`url(#${tri})`} />
      <path d="M21.8 11.4C22.8 9.6 25.2 9.6 26.2 11.4L38.4 33.4" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.3" strokeLinecap="round" />
      <rect x="22.1" y="17.5" width="3.8" height="11" rx="1.9" fill="#fff" />
      <circle cx="24" cy="33.2" r="2.2" fill="#fff" />
    </svg>
  );
}

export function AttendanceCheckIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const box = `ac-b-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={box} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ee7b7" />
          <stop offset="0.4" stopColor="#10b981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.5" rx="14" ry="2.2" fill="#047857" fillOpacity="0.18" />
      <rect x="8" y="8" width="32" height="32" rx="10" fill={`url(#${box})`} />
      <rect x="9.2" y="9.2" width="29.6" height="29.6" rx="9" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
      <path d="M16.2 25.8L21.5 31L32.2 19.8" stroke="#064e3b" strokeOpacity="0.18" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.2 24.4L21.5 29.6L32.2 18.4" stroke="#fff" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DailyLogBookIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const book = `dl-b-${uid}`;
  const pen = `dl-p-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={book} x1="8" y1="7" x2="34" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fda4af" />
          <stop offset="0.45" stopColor="#f43f5e" />
          <stop offset="1" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id={pen} x1="25" y1="22" x2="41" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fde047" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <ellipse cx="22" cy="41.2" rx="13" ry="2" fill="#be123c" fillOpacity="0.16" />
      <rect x="8.5" y="7" width="25" height="32" rx="5" fill={`url(#${book})`} />
      <rect x="12.5" y="13.5" width="14" height="2.6" rx="1.3" fill="#fff" fillOpacity="0.92" />
      <rect x="12.5" y="19.2" width="11" height="2.6" rx="1.3" fill="#fff" fillOpacity="0.78" />
      <rect x="12.5" y="25" width="8" height="2.6" rx="1.3" fill="#fff" fillOpacity="0.65" />
      <path d="M26.5 34.5L36.8 24.2C37.6 23.4 39 23.4 39.8 24.2L40.8 25.2C41.6 26 41.6 27.4 40.8 28.2L30.5 38.5L25 40L26.5 34.5Z" fill={`url(#${pen})`} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function StudentGroupIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const front = `sg-f-${uid}`;
  const back = `sg-b-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={front} x1="8" y1="10" x2="29" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818cf8" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient id={back} x1="22" y1="12" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c7d2fe" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <circle cx="30" cy="16.5" r="5.5" fill={`url(#${back})`} />
      <path d="M21.5 36.5C21.5 30.8 25.2 27.5 30.2 27.5C35.2 27.5 39 30.8 39 36.5C39 37.6 38.1 38.5 37 38.5H23.5" fill={`url(#${back})`} />
      <circle cx="18.5" cy="14.5" r="6.5" fill={`url(#${front})`} stroke="#fff" strokeWidth="1.2" />
      <path d="M7.5 37.5C7.5 30.6 12.2 26.2 18.5 26.2C24.8 26.2 29.5 30.6 29.5 37.5C29.5 38.9 28.4 40 27 40H10C8.6 40 7.5 38.9 7.5 37.5Z" fill={`url(#${front})`} />
    </svg>
  );
}

export function TeacherBadgeIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const card = `tb-c-${uid}`;
  const top = `tb-t-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={card} x1="8" y1="9" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff1f2" />
          <stop offset="1" stopColor="#fecdd3" />
        </linearGradient>
        <linearGradient id={top} x1="12" y1="8" x2="36" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fb7185" />
          <stop offset="1" stopColor="#e11d48" />
        </linearGradient>
      </defs>
      <rect x="8" y="10" width="32" height="29" rx="5.5" fill={`url(#${card})`} stroke="#fb7185" strokeWidth="1.3" />
      <rect x="8" y="10" width="32" height="8" rx="4" fill={`url(#${top})`} />
      <circle cx="17.5" cy="25.5" r="3.5" fill="#e11d48" />
      <path d="M12.5 34.5C12.5 31.6 14.6 30 17.5 30C20.4 30 22.5 31.6 22.5 34.5" fill="#fb7185" />
      <rect x="25.5" y="23.5" width="10" height="2.4" rx="1.2" fill="#e11d48" />
      <rect x="25.5" y="28.5" width="7.5" height="2.4" rx="1.2" fill="#fb7185" />
    </svg>
  );
}

export function AttendanceCalIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const body = `cal-b-${uid}`;
  const hdr = `cal-h-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={body} x1="8" y1="10" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ecfdf5" />
          <stop offset="1" stopColor="#a7f3d0" />
        </linearGradient>
        <linearGradient id={hdr} x1="8" y1="10" x2="40" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="8" y="10.5" width="32" height="29.5" rx="6" fill={`url(#${body})`} stroke="#10b981" strokeWidth="1.3" />
      <path d="M8 16.5C8 13.2 10.7 10.5 14 10.5H34C37.3 10.5 40 13.2 40 16.5V19.5H8V16.5Z" fill={`url(#${hdr})`} />
      <rect x="14.5" y="7" width="3.5" height="7" rx="1.75" fill="#047857" />
      <rect x="30" y="7" width="3.5" height="7" rx="1.75" fill="#047857" />
      <path d="M17.5 29.2L21.8 33.4L31 24.2" stroke="#059669" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LeaveApproveIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const sheet = `la-s-${uid}`;
  const seal = `la-c-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={sheet} x1="10" y1="8" x2="37" y2="41" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f0fdf4" />
          <stop offset="1" stopColor="#bbf7d0" />
        </linearGradient>
        <linearGradient id={seal} x1="21" y1="22" x2="39" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10b981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect x="10" y="9" width="26" height="32" rx="5" fill={`url(#${sheet})`} stroke="#16a34a" strokeWidth="1.3" />
      <rect x="17" y="6" width="12" height="5.5" rx="2.5" fill="#047857" />
      <rect x="15" y="17" width="14" height="2.4" rx="1.2" fill="#86efac" />
      <rect x="15" y="22.5" width="10" height="2.4" rx="1.2" fill="#86efac" />
      <circle cx="32" cy="33" r="8.5" fill={`url(#${seal})`} stroke="#fff" strokeWidth="2" />
      <path d="M28.4 33L31 35.6L36 30.4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BoardingMealIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const bowl = `bm-b-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={bowl} x1="9" y1="22" x2="39" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="40.5" rx="13" ry="2" fill="#6d28d9" fillOpacity="0.18" />
      <path d="M9 22.5H39C39 31.5 32.8 37.8 24 37.8C15.2 37.8 9 31.5 9 22.5Z" fill={`url(#${bowl})`} />
      <ellipse cx="24" cy="22.5" rx="15" ry="3.2" fill="#ede9fe" stroke="#8b5cf6" strokeWidth="1.2" />
      <rect x="17.5" y="37" width="13" height="3.2" rx="1.6" fill="#5b21b6" />
      <path d="M17.5 15.5C17.5 13 19.5 12 19.5 9.5M24 14.5C24 12 26 11 26 8.5M30.5 15.5C30.5 13 32.5 12 32.5 9.5" stroke="#8b5cf6" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function ViolationListIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const doc = `vl-d-${uid}`;
  const pip = `vl-p-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={doc} x1="10" y1="9" x2="36" y2="41" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fef2f2" />
          <stop offset="1" stopColor="#fecaca" />
        </linearGradient>
        <linearGradient id={pip} x1="25" y1="22" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f87171" />
          <stop offset="1" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <rect x="10" y="9" width="26" height="32" rx="5" fill={`url(#${doc})`} stroke="#ef4444" strokeWidth="1.3" />
      <rect x="17" y="6" width="12" height="5.5" rx="2.5" fill="#dc2626" />
      <rect x="15" y="17" width="14" height="2.5" rx="1.25" fill="#f87171" />
      <rect x="15" y="23" width="10" height="2.5" rx="1.25" fill="#fca5a5" />
      <circle cx="33" cy="33" r="8" fill={`url(#${pip})`} stroke="#fff" strokeWidth="2" />
      <rect x="31.8" y="28.5" width="2.4" height="5.2" rx="1.2" fill="#fff" />
      <circle cx="33" cy="36.2" r="1.3" fill="#fff" />
    </svg>
  );
}

export function DailyLogArchiveIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const folder = `da-f-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={folder} x1="8" y1="11" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fb7185" />
          <stop offset="1" stopColor="#be123c" />
        </linearGradient>
      </defs>
      <rect x="12" y="8" width="24" height="10" rx="3" fill="#ffe4e6" stroke="#fb7185" strokeWidth="1.2" />
      <path d="M7.5 17C7.5 14.8 9.3 13 11.5 13H18.5L21.5 16.5H36.5C38.7 16.5 40.5 18.3 40.5 20.5V35.5C40.5 37.7 38.7 39.5 36.5 39.5H11.5C9.3 39.5 7.5 37.7 7.5 35.5V17Z" fill={`url(#${folder})`} />
      <rect x="14.5" y="24" width="16" height="2.4" rx="1.2" fill="#fff" fillOpacity="0.9" />
      <rect x="14.5" y="29" width="11" height="2.4" rx="1.2" fill="#fff" fillOpacity="0.72" />
    </svg>
  );
}

export function StatisticsChartIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const midBar = `st-m-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={midBar} x1="20" y1="10" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fb923c" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect x="8.5" y="26" width="7.5" height="13.5" rx="2.5" fill="#fbbf24" />
      <rect x="20" y="18" width="7.5" height="21.5" rx="2.5" fill={`url(#${midBar})`} />
      <rect x="31.5" y="10" width="7.5" height="29.5" rx="2.5" fill="#6366f1" />
      <path d="M10 18L22 11.5L34 7" stroke="#94a3b8" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="34" cy="7" r="2.8" fill="#10b981" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}

export function LinkedSubjectBooksIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="8" y="14" width="29" height="9.5" rx="3" fill="#6366f1" />
      <rect x="11" y="16.8" width="8" height="2.6" rx="1.3" fill="#e0e7ff" />
      <rect x="11" y="26.5" width="29" height="9.5" rx="3" fill="#0ea5e9" />
      <rect x="14" y="29.3" width="9" height="2.6" rx="1.3" fill="#e0f2fe" />
      <path d="M35.5 7L37.4 11.2L42 11.8L38.7 15L39.5 19.5L35.5 17.3L31.5 19.5L32.3 15L29 11.8L33.6 11.2L35.5 7Z" fill="#fbbf24" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function ExtraClassSparkleIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const star = `ec-s-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={star} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#d8b4fe" />
          <stop offset="0.5" stopColor="#9333ea" />
          <stop offset="1" stopColor="#6b21a8" />
        </linearGradient>
      </defs>
      <path d="M24 7L28.8 19.2L41 24L28.8 28.8L24 41L19.2 28.8L7 24L19.2 19.2L24 7Z" fill={`url(#${star})`} />
      <circle cx="36.5" cy="12" r="3" fill="#fbbf24" />
      <circle cx="12.5" cy="35" r="2.2" fill="#38bdf8" />
    </svg>
  );
}

export function ExtraStudentBadgeIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const body = `es-b-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={body} x1="9" y1="9" x2="32" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ee7b7" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="20.5" cy="15" r="6.8" fill={`url(#${body})`} />
      <path d="M9 36.5C9 29.8 14 25.2 20.5 25.2C27 25.2 32 29.8 32 36.5C32 38 30.8 39 29.4 39H11.6C10.2 39 9 38 9 36.5Z" fill={`url(#${body})`} />
      <circle cx="34" cy="31.5" r="7.5" fill="#fbbf24" stroke="#fff" strokeWidth="1.8" />
      <path d="M31 31.7L33.2 33.8L37.4 29.4" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ExtraAttendanceListIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="9" y="8" width="28" height="32" rx="6" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.3" />
      <circle cx="16.5" cy="18" r="3.2" fill="#0ea5e9" />
      <path d="M15.2 18L16.2 19L18 17.1" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="22.5" y="16.8" width="10" height="2.4" rx="1.2" fill="#0284c7" />
      <circle cx="16.5" cy="28" r="3.2" fill="#0ea5e9" />
      <path d="M15.2 28L16.2 29L18 27.1" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="22.5" y="26.8" width="8" height="2.4" rx="1.2" fill="#38bdf8" />
    </svg>
  );
}

export function ExtraStudentGroupIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="30" cy="17" r="5" fill="#fcd34d" />
      <path d="M22.5 36C22.5 30.8 25.8 27.5 30.2 27.5C34.8 27.5 38 30.8 38 36H22.5Z" fill="#fcd34d" />
      <circle cx="18.5" cy="15" r="6" fill="#f59e0b" stroke="#fff" strokeWidth="1.2" />
      <path d="M8.5 37C8.5 30.5 12.8 26.5 18.5 26.5C24.2 26.5 28.5 30.5 28.5 37C28.5 38.2 27.5 39 26.2 39H10.8C9.5 39 8.5 38.2 8.5 37Z" fill="#ea580c" />
    </svg>
  );
}

export function ExtraTrackingClockIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="8" y="11" width="28" height="27" rx="5.5" fill="#fdf2f8" stroke="#db2777" strokeWidth="1.3" />
      <path d="M8 16.5C8 13.5 10.5 11 13.5 11H30.5C33.5 11 36 13.5 36 16.5V19H8V16.5Z" fill="#ec4899" />
      <circle cx="33.5" cy="32.5" r="7.5" fill="#db2777" stroke="#fff" strokeWidth="1.8" />
      <path d="M33.5 29V33L36 34.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ExtraScheduleGridIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="8" y="9.5" width="32" height="29" rx="6" fill="#f0fdfa" stroke="#0d9488" strokeWidth="1.3" />
      <path d="M8 15.5C8 12.2 10.7 9.5 14 9.5H34C37.3 9.5 40 12.2 40 15.5V18.5H8V15.5Z" fill="#14b8a6" />
      <rect x="13" y="22.5" width="6" height="4.5" rx="1.2" fill="#0d9488" />
      <rect x="21" y="22.5" width="6" height="4.5" rx="1.2" fill="#5eead4" />
      <rect x="29" y="22.5" width="6" height="4.5" rx="1.2" fill="#0d9488" />
      <rect x="13" y="29.5" width="6" height="4.5" rx="1.2" fill="#5eead4" />
      <rect x="21" y="29.5" width="6" height="4.5" rx="1.2" fill="#0d9488" />
      <rect x="29" y="29.5" width="6" height="4.5" rx="1.2" fill="#fbbf24" />
    </svg>
  );
}

export function Ic3ScheduleIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const scr = `ic3-s-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={scr} x1="8" y1="9" x2="40" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38bdf8" />
          <stop offset="0.55" stopColor="#2563eb" />
          <stop offset="1" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect x="7" y="9" width="34" height="24" rx="5" fill={`url(#${scr})`} />
      <rect x="10.5" y="12.5" width="27" height="17" rx="2.5" fill="#eff6ff" fillOpacity="0.95" />
      <rect x="13" y="15.5" width="6.5" height="4.5" rx="1.2" fill="#2563eb" />
      <rect x="20.8" y="15.5" width="6.5" height="4.5" rx="1.2" fill="#0ea5e9" />
      <rect x="28.6" y="15.5" width="6.5" height="4.5" rx="1.2" fill="#6366f1" />
      <rect x="13" y="21.8" width="10.5" height="4.5" rx="1.2" fill="#93c5fd" />
      <rect x="25" y="21.8" width="10.1" height="4.5" rx="1.2" fill="#f59e0b" />
      <path d="M21 33H27L28.5 38H19.5L21 33Z" fill="#64748b" />
      <rect x="15" y="37.5" width="18" height="3" rx="1.5" fill="#334155" />
    </svg>
  );
}

export function SanitationCleanIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const orb = `sc-o-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={orb} x1="9" y1="9" x2="38" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67e8f9" />
          <stop offset="1" stopColor="#0891b2" />
        </linearGradient>
      </defs>
      <circle cx="21" cy="27" r="11" fill={`url(#${orb})`} />
      <circle cx="17" cy="23" r="3" fill="#fff" fillOpacity="0.45" />
      <circle cx="34.5" cy="14" r="5" fill="#a5f3fc" stroke="#06b6d4" strokeWidth="1.2" />
      <path d="M32 34L33.8 30L35.6 34L39.5 35.8L35.6 37.6L33.8 41.5L32 37.6L28 35.8L32 34Z" fill="#fbbf24" />
    </svg>
  );
}

export function EmulationTrophyIcon({ size = 40 }) {
  const uid = useId().replace(/:/g, '');
  const cup = `et-c-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={cup} x1="14" y1="8" x2="34" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fef08a" />
          <stop offset="0.5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <path d="M14.5 11H9C9 17.5 11.8 21.5 15.5 22.5M33.5 11H39C39 17.5 36.2 21.5 32.5 22.5" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14.5 9H33.5V19.5C33.5 24.7 29.2 29 24 29C18.8 29 14.5 24.7 14.5 19.5V9Z" fill={`url(#${cup})`} />
      <path d="M18 12.5V19.5" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      <rect x="21.5" y="29" width="5" height="6.5" fill="#d97706" />
      <rect x="15.5" y="35" width="17" height="4.5" rx="2" fill="#92400e" />
      <path d="M24 13.5L25.3 16.2L28.2 16.6L26.1 18.6L26.6 21.5L24 20.1L21.4 21.5L21.9 18.6L19.8 16.6L22.7 16.2L24 13.5Z" fill="#fff" fillOpacity="0.88" />
    </svg>
  );
}

export function EmulationMedalIcon({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M17 25L13.5 40L19.5 36.5L24 41V27" fill="#ef4444" />
      <path d="M31 25L34.5 40L28.5 36.5L24 41V27" fill="#b91c1c" />
      <circle cx="24" cy="18.5" r="10.5" fill="#10b981" stroke="#fff" strokeWidth="1.4" />
      <circle cx="24" cy="18.5" r="6.8" fill="#fbbf24" />
      <path d="M24 14.2L25.2 16.7L28 17.1L26 19L26.5 21.8L24 20.5L21.5 21.8L22 19L20 17.1L22.8 16.7L24 14.2Z" fill="#fff" />
    </svg>
  );
}
