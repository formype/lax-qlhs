import React from 'react';

const SNOWFLAKES = [
  { id: 1, left: '3%', size: 16, duration: '11s', delay: '-2s', drift: '18px', opacity: 0.9, char: '❄' },
  { id: 2, left: '8%', size: 7, duration: '15s', delay: '-7s', drift: '-14px', opacity: 0.65, char: '•' },
  { id: 3, left: '14%', size: 17, duration: '10.5s', delay: '-4s', drift: '22px', opacity: 0.92, char: '❅' },
  { id: 4, left: '19%', size: 8, duration: '16s', delay: '-9s', drift: '-16px', opacity: 0.6, char: '•' },
  { id: 5, left: '25%', size: 13, duration: '12.5s', delay: '-1s', drift: '15px', opacity: 0.85, char: '❄' },
  { id: 6, left: '31%', size: 12, duration: '14s', delay: '-6s', drift: '-20px', opacity: 0.78, char: '❆' },
  { id: 7, left: '37%', size: 6, duration: '13.5s', delay: '-11s', drift: '12px', opacity: 0.55, char: '•' },
  { id: 8, left: '43%', size: 15, duration: '11.5s', delay: '-10s', drift: '16px', opacity: 0.9, char: '❄' },
  { id: 9, left: '49%', size: 9, duration: '15.5s', delay: '-3s', drift: '-15px', opacity: 0.68, char: '•' },
  { id: 10, left: '55%', size: 14, duration: '11s', delay: '-8s', drift: '18px', opacity: 0.84, char: '❅' },
  { id: 11, left: '61%', size: 10, duration: '14.5s', delay: '-5s', drift: '-12px', opacity: 0.74, char: '❄' },
  { id: 12, left: '67%', size: 7, duration: '17s', delay: '-12s', drift: '14px', opacity: 0.58, char: '•' },
  { id: 13, left: '73%', size: 15, duration: '12s', delay: '-11s', drift: '18px', opacity: 0.88, char: '❆' },
  { id: 14, left: '79%', size: 9, duration: '16s', delay: '-2.5s', drift: '-16px', opacity: 0.7, char: '•' },
  { id: 15, left: '85%', size: 14, duration: '11.8s', delay: '-6.5s', drift: '15px', opacity: 0.82, char: '❅' },
  { id: 16, left: '91%', size: 12, duration: '14s', delay: '-4.5s', drift: '-18px', opacity: 0.75, char: '❄' },
  { id: 17, left: '96%', size: 8, duration: '15s', delay: '-8.5s', drift: '-12px', opacity: 0.64, char: '•' },
  { id: 18, left: '11%', size: 11, duration: '16.5s', delay: '-13s', drift: '12px', opacity: 0.62, char: '❄' },
  { id: 19, left: '35%', size: 10, duration: '14.8s', delay: '-4.2s', drift: '-12px', opacity: 0.65, char: '❅' },
  { id: 20, left: '58%', size: 12, duration: '13.2s', delay: '-1.5s', drift: '14px', opacity: 0.78, char: '❄' },
  { id: 21, left: '82%', size: 11, duration: '15.2s', delay: '-9.5s', drift: '-14px', opacity: 0.7, char: '❆' },
  { id: 22, left: '22%', size: 7, duration: '13.8s', delay: '-5.8s', drift: '10px', opacity: 0.6, char: '•' },
  { id: 23, left: '46%', size: 6, duration: '12.8s', delay: '-2.2s', drift: '-10px', opacity: 0.65, char: '•' },
  { id: 24, left: '70%', size: 8, duration: '14.2s', delay: '-7.4s', drift: '11px', opacity: 0.7, char: '•' }
];

const STARS = [
  { id: 1, left: '9%', top: '11%', size: 3, delay: '0s' },
  { id: 2, left: '23%', top: '17%', size: 2.5, delay: '1.1s' },
  { id: 3, left: '37%', top: '9%', size: 3.5, delay: '0.5s' },
  { id: 4, left: '52%', top: '15%', size: 2.5, delay: '1.8s' },
  { id: 5, left: '67%', top: '10%', size: 3, delay: '0.8s' },
  { id: 6, left: '80%', top: '18%', size: 3.5, delay: '1.4s' },
  { id: 7, left: '91%', top: '12%', size: 2.5, delay: '0.3s' }
];

const GARLAND_ARCS = Array.from({ length: 12 }, (_, idx) => idx * 120);

function ReindeerFigure({ x, y, scale = 1, isLead = false, isShadow = false }) {
  const coatFill = isShadow ? 'url(#reindeerShadowGrad)' : 'url(#reindeerBodyGrad)';
  const bellyFill = isShadow ? '#b08968' : 'url(#reindeerBellyGrad)';
  const harnessColor = isLead ? '#166534' : '#991b1b';

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} opacity={isShadow ? 0.78 : 1}>
      <path d="M12,24 C8,22 6,25 9,28 C11,29 13,27 14,25 Z" fill="#f5ebe0" />
      <path
        d="M17,29 C14,34 11,39 6,43 C5,44 6.5,45 8,44 C13,40 16,36 20,31 Z"
        fill={isShadow ? '#432818' : '#5c2e0e'}
      />
      <path
        d="M36,29 C41,33 46,35 51,37 C52.5,37.5 52,39.5 50,39 C44,37 39,35 34,31 Z"
        fill={isShadow ? '#432818' : '#5c2e0e'}
      />
      <path
        d="M12,24
           C15,19 25,18 33,20
           C37,16 40,10 42,6
           C43,4 46,4 47,6
           C49,7 53,8 55,9.5
           C56,11 54,13 51,13.2
           C48,13.4 45.5,14 44,17
           C43,21 41,26 37,29
           C32,31 23,31 16,30
           C13,29.5 11,27 12,24 Z"
        fill={coatFill}
      />
      <path
        d="M19,29.3 C25,30.2 31,29.5 36,27.5 C39,24.5 41.5,19 42.5,15 C40.5,17 38.5,23 34,26 C29,28 23,28 19,29.3 Z"
        fill={bellyFill}
        opacity="0.88"
      />
      <path
        d="M15,27 C11,32 7,36 2,39.5 C1,40.3 2,41.8 3.6,41 C9,38 14,34 19,29 Z"
        fill={coatFill}
      />
      <path d="M1.5,39.8 L3.6,41 L4.4,39.6 L2.4,38.6 Z" fill="#1e1b18" />
      <path
        d="M37,26 C42,29 48,30 53,27.5 C54.5,26.8 55,28.5 53.5,29.6 C47.5,32.5 41,31.5 35,28.5 Z"
        fill={coatFill}
      />
      <path d="M52.8,27.4 L53.9,29.4 L55.4,28.4 L54.2,26.6 Z" fill="#1e1b18" />
      <path d="M41.5,6.5 C39.5,4.2 37.5,4.5 39,7.5 Z" fill="#6f3b16" />
      <path
        d="M42.5,5.5 C40,1 37,-3 34,-5 M38.5,0 C37,-2 38,-4.5 39.5,-5.5 M40.5,2 C42,-1 43,-3.5 42,-5.5"
        stroke="#e7d3b0"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M44.5,5.5 C44,1 45,-3 47.5,-5 M45,-0.5 C47,-2 48.5,-1.5 49.5,-2.5 M44.5,2 C43,-0.5 41.5,-1 40.5,-2"
        stroke="#d6be96"
        strokeWidth="1.35"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="46.2" cy="8.6" r="1.05" fill="#1c1917" />
      <circle cx="46.5" cy="8.3" r="0.35" fill="#ffffff" />
      <path d="M37.5,14.5 C40.5,16 42.5,18 43.5,20.5" stroke={harnessColor} strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="41" cy="18.2" r="1.4" fill="#fbbf24" />
      <circle cx="43.5" cy="20.6" r="1.4" fill="#fde047" />
      <path d="M27,19.3 C28.5,23 28.5,27 27,30.2" stroke={harnessColor} strokeWidth="2" strokeLinecap="round" />
      {isLead ? (
        <>
          <circle cx="55.3" cy="10.2" r="8" fill="url(#rudolphGlow)" />
          <circle cx="55.3" cy="10.2" r="2.4" fill="#ff3b3b" />
          <circle cx="54.8" cy="9.6" r="0.7" fill="#ffd6d6" />
        </>
      ) : (
        <circle cx="55" cy="10.3" r="1.2" fill="#291d18" />
      )}
    </g>
  );
}

export function ChristmasEffects() {
  return (
    <>
      {/* Subtle twinkling winter stars */}
      <div className="xmas-stars-layer" aria-hidden="true">
        {STARS.map((star) => (
          <span
            key={star.id}
            className="xmas-star"
            style={{
              left: star.left,
              top: star.top,
              width: `${star.size}px`,
              height: `${star.size}px`,
              animationDelay: star.delay
            }}
          />
        ))}
      </div>

      {/* Lush Top Evergreen Pine Garland with Holly Berries, Lights & Swaying Glossy Baubles */}
      <div className="xmas-garland-wrap" aria-hidden="true">
        <svg className="xmas-garland-svg" viewBox="0 0 1440 44" preserveAspectRatio="xMidYMin slice">
          <defs>
            <radialGradient id="baubleRed" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#fca5a5" />
              <stop offset="45%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
            <radialGradient id="baubleGold" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="45%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#a16207" />
            </radialGradient>
            <radialGradient id="baubleGreen" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="45%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#14532d" />
            </radialGradient>
          </defs>

          {GARLAND_ARCS.map((x, idx) => {
            const showHangingBauble = idx >= 2 && idx <= 9;
            const baubleFill =
              idx % 3 === 0 ? 'url(#baubleRed)' : idx % 3 === 1 ? 'url(#baubleGold)' : 'url(#baubleGreen)';
            return (
              <g key={x}>
                {/* Rich outer pine swag */}
                <path
                  d={`M${x},0 Q${x + 60},20 ${x + 120},0`}
                  fill="none"
                  stroke="#133d2e"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                {/* Highlight pine needles */}
                <path
                  d={`M${x},0 Q${x + 60},16 ${x + 120},0`}
                  fill="none"
                  stroke="#2d6a4f"
                  strokeWidth="2.8"
                  strokeDasharray="5 4"
                />
                {/* Golden tinsel curve */}
                <path
                  d={`M${x + 4},1 Q${x + 60},15 ${x + 116},1`}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="1"
                  opacity="0.7"
                />

                {/* Holly berry clusters at arc joints */}
                <circle cx={x + 120} cy="4" r="2.2" fill="#dc2626" />
                <circle cx={x + 116} cy="6" r="1.9" fill="#ef4444" />
                <circle cx={x + 124} cy="6" r="1.9" fill="#b91c1c" />

                {/* Twinkling fairy lights */}
                <circle cx={x + 30} cy="9.5" r="2.6" fill="#fde047" className="xmas-light-warm" />
                <circle
                  cx={x + 60}
                  cy="13"
                  r="2.8"
                  fill={idx % 2 === 0 ? '#ef4444' : '#34d399'}
                  className={idx % 2 === 0 ? 'xmas-light-crimson' : 'xmas-light-pine'}
                />
                <circle cx={x + 90} cy="9.5" r="2.6" fill="#fbbf24" className="xmas-light-warm" />

                {/* Hanging glossy baubles in center spans so header left title & right bell stay clear */}
                {showHangingBauble && (
                  <g className={idx % 2 === 0 ? 'xmas-bauble-sway' : 'xmas-bauble-sway-alt'}>
                    <line x1={x + 60} y1="13" x2={x + 60} y2="23" stroke="#eab308" strokeWidth="1" />
                    <rect x={x + 57.5} y="22" width="5" height="3" rx="1" fill="#facc15" />
                    <circle cx={x + 60} cy="31" r="6.8" fill={baubleFill} />
                    <circle cx={x + 57.8} cy="28.6" r="1.7" fill="#ffffff" opacity="0.65" />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Detailed Santa Claus riding 4-Reindeer Sleigh across snowy winter sky */}
      <div className="xmas-santa-track" aria-hidden="true">
        <div className="xmas-santa-bob">
          <svg className="xmas-santa-svg" viewBox="0 0 380 124" fill="none">
          <defs>
            <linearGradient id="stardustTrail" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0" />
              <stop offset="55%" stopColor="#fde047" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#fef08a" stopOpacity="0.6" />
            </linearGradient>
            <linearGradient id="sleighWood" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="55%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#5c0b10" />
            </linearGradient>
            <linearGradient id="goldMetallic" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="santaCoat" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="60%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
            <linearGradient id="reindeerBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#a96e35" />
              <stop offset="60%" stopColor="#7d491f" />
              <stop offset="100%" stopColor="#4f2b10" />
            </linearGradient>
            <linearGradient id="reindeerShadowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7c4f26" />
              <stop offset="100%" stopColor="#432612" />
            </linearGradient>
            <linearGradient id="reindeerBellyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#f5e6cc" />
              <stop offset="100%" stopColor="#caa97e" />
            </linearGradient>
            <radialGradient id="rudolphGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff4d4d" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#ef4444" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Shimmering magic dust ribbon behind sleigh */}
          <path
            d="M4,86 Q34,76 58,82 T98,74"
            stroke="url(#stardustTrail)"
            strokeWidth="7"
            strokeLinecap="round"
            opacity="0.72"
          />
          <circle cx="18" cy="79" r="1.8" fill="#fef08a" opacity="0.75" />
          <circle cx="33" cy="87" r="1.4" fill="#bae6fd" opacity="0.7" />
          <circle cx="48" cy="74" r="1.6" fill="#fde047" opacity="0.85" />
          <path d="M25,70 l1.5,-3 1.5,3 3,1.5 -3,1.5 -1.5,3 -1.5,-3 -3,-1.5 z" fill="#fef08a" opacity="0.85" />
          <path d="M41,92 l1.2,-2.4 1.2,2.4 2.4,1.2 -2.4,1.2 -1.2,2.4 -1.2,-2.4 -2.4,-1.2 z" fill="#e0f2fe" opacity="0.75" />

          {/* Gift sack & wrapped presents */}
          <path d="M62,62 C55,54 57,41 68,39 C79,37 87,46 84,62 Z" fill="#7c2d12" />
          <path d="M63,43 C66,40 74,40 77,43" stroke="#9a3412" strokeWidth="2" strokeLinecap="round" />
          <rect x="59" y="34" width="12" height="11" rx="2" transform="rotate(-12 59 34)" fill="#15803d" />
          <path d="M63,34 L65.5,45 M59,40 L70,38" stroke="#fde047" strokeWidth="1.6" />
          <rect x="71" y="36" width="11" height="10" rx="2" transform="rotate(8 71 36)" fill="#0284c7" />
          <path d="M76.5,36 L75.5,46 M71,41 L81,42" stroke="#f8fafc" strokeWidth="1.4" />

          {/* Seated Santa Claus */}
          <g>
            <path d="M77,63 C77,47 83,39 93,39 C101,39 107,46 107,62 Z" fill="url(#santaCoat)" />
            <path d="M80,55 Q93,57 106,54" stroke="#1c1917" strokeWidth="3.6" strokeLinecap="round" />
            <rect x="92" y="53" width="5.2" height="4.8" rx="1" fill="url(#goldMetallic)" />
            <path d="M84,41 C89,44 98,44 103,40" stroke="#f8fafc" strokeWidth="4.4" strokeLinecap="round" />
            <circle cx="94.5" cy="31" r="6.8" fill="#fed7aa" />
            <circle cx="97.8" cy="31.8" r="1.7" fill="#fb7185" opacity="0.5" />
            <circle cx="97.2" cy="29.4" r="0.9" fill="#1e293b" />
            <path
              d="M88,33 C87,39 90,46 95.5,47.5 C101,47 104,41 102.5,34 C100,36 93,36 88,33 Z"
              fill="#ffffff"
            />
            <path d="M93,33.5 C96,32.5 99,33.5 101,35.5" stroke="#e2e8f0" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M86,27.5 C88,18.5 96,15 104,19.5 C99,21 97.5,24 98,27 Z" fill="url(#santaCoat)" />
            <path d="M86,27.5 C90,26 97,26.2 101,27.8" stroke="#ffffff" strokeWidth="3.8" strokeLinecap="round" />
            <circle cx="105" cy="19.5" r="2.7" fill="#ffffff" />
            <path d="M97,45 L110,49" stroke="#b91c1c" strokeWidth="5.2" strokeLinecap="round" />
            <circle cx="111.5" cy="49.5" r="2.8" fill="#f8fafc" />
          </g>

          {/* Ornate Sleigh */}
          <g>
            <path
              d="M48,54 C46,72 58,84 82,84 L117,84 C128,84 134,76 135,64 C136,58 131,56 127,60 C123,66 116,70 107,70 L95,70 C84,70 76,65 71,56 C67,49 52,47 48,54 Z"
              fill="url(#sleighWood)"
            />
            <path
              d="M54,60 C60,72 72,77 92,77 L116,77 C124,77 129,72 131,64"
              stroke="url(#goldMetallic)"
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M51,54 C60,51 69,54 75,62" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
            <path
              d="M44,91 C64,95 108,95 133,91 C141,89.5 147,83 145,76 C143.5,72 138,73 139,77"
              stroke="url(#goldMetallic)"
              strokeWidth="3.4"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M69,83 L66,92 M111,83 L113,92" stroke="#d97706" strokeWidth="2.8" strokeLinecap="round" />
          </g>

          {/* Reins & 4-reindeer team */}
          <path d="M113,50 Q162,56 218,52" stroke="#fbbf24" strokeWidth="1.2" opacity="0.82" />
          <path d="M113,50 Q208,61 304,41" stroke="#fde047" strokeWidth="1.35" opacity="0.9" />
          <g className="xmas-reindeer-stride-alt">
            <ReindeerFigure x={168} y={33} scale={0.94} isShadow />
            <ReindeerFigure x={252} y={24} scale={0.96} isShadow />
          </g>
          <g className="xmas-reindeer-stride">
            <ReindeerFigure x={182} y={42} scale={1.0} />
            <ReindeerFigure x={268} y={32} scale={1.05} isLead />
          </g>
        </svg>
        </div>
      </div>

      {/* Bottom-Left Decorated Glowing Christmas Tree & Gifts (desktop framing) */}
      <div className="xmas-corner-scene left" aria-hidden="true">
        <svg className="xmas-corner-svg" viewBox="0 0 170 200" fill="none">
          <defs>
            <radialGradient id="treeStarGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#facc15" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="treeGreen1" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#2d6a4f" />
              <stop offset="100%" stopColor="#143d2e" />
            </linearGradient>
            <linearGradient id="treeGreen2" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#245c44" />
              <stop offset="100%" stopColor="#0f2f23" />
            </linearGradient>
          </defs>

          {/* Soft snow mound at tree base */}
          <ellipse cx="78" cy="186" rx="70" ry="16" fill="rgba(226, 232, 240, 0.35)" />
          <ellipse cx="78" cy="189" rx="64" ry="12" fill="rgba(248, 250, 252, 0.48)" />

          {/* Tree trunk */}
          <rect x="69" y="158" width="18" height="24" rx="2" fill="#5c2e0e" />

          {/* 3 Lush Pine Tiers with Snow Dusting */}
          <path d="M78,86 L138,164 Q78,172 18,164 Z" fill="url(#treeGreen2)" />
          <path d="M40,154 Q52,160 66,154 Q78,162 94,154 Q108,161 124,154 L132,163 Q78,170 24,163 Z" fill="#e2e8f0" opacity="0.6" />

          <path d="M78,56 L124,124 Q78,132 32,124 Z" fill="url(#treeGreen1)" />
          <path d="M48,116 Q64,123 78,117 Q94,124 112,116 L120,124 Q78,131 36,124 Z" fill="#f1f5f9" opacity="0.68" />

          <path d="M78,28 L108,82 Q78,89 48,82 Z" fill="url(#treeGreen1)" />
          <path d="M58,76 Q68,82 78,77 Q89,82 99,76 L105,82 Q78,88 51,82 Z" fill="#f8fafc" opacity="0.78" />

          {/* Golden tinsel garlands */}
          <path d="M58,66 Q78,78 97,66" stroke="#fde047" strokeWidth="1.7" opacity="0.85" fill="none" />
          <path d="M44,104 Q78,120 112,104" stroke="#facc15" strokeWidth="1.9" opacity="0.85" fill="none" />
          <path d="M30,144 Q78,164 126,144" stroke="#fde047" strokeWidth="2.1" opacity="0.85" fill="none" />

          {/* Glowing Tree Star Topper */}
          <circle cx="78" cy="24" r="18" fill="url(#treeStarGlow)" className="xmas-light-warm" />
          <path
            d="M78,11 L81.5,19 L90,19.8 L83.4,25.2 L85.4,33.5 L78,29 L70.6,33.5 L72.6,25.2 L66,19.8 L74.5,19 Z"
            fill="#fef08a"
          />

          {/* Ornaments & twinkling tree lights */}
          <circle cx="71" cy="60" r="3.4" fill="#ef4444" className="xmas-light-crimson" />
          <circle cx="87" cy="68" r="3" fill="#fde047" className="xmas-light-warm" />
          <circle cx="62" cy="96" r="3.8" fill="#fbbf24" className="xmas-light-warm" />
          <circle cx="82" cy="94" r="3.6" fill="#ef4444" className="xmas-light-crimson" />
          <circle cx="98" cy="108" r="3.4" fill="#38bdf8" className="xmas-light-pine" />
          <circle cx="48" cy="138" r="4" fill="#ef4444" className="xmas-light-crimson" />
          <circle cx="73" cy="136" r="4.2" fill="#fde047" className="xmas-light-warm" />
          <circle cx="95" cy="142" r="3.8" fill="#ef4444" className="xmas-light-crimson" />
          <circle cx="114" cy="150" r="3.5" fill="#fbbf24" className="xmas-light-warm" />

          {/* Wrapped gift boxes under the tree */}
          <g transform="translate(34, 160)">
            <rect width="24" height="20" rx="2.5" fill="#b91c1c" />
            <rect x="10" width="4" height="20" fill="#fde047" />
            <rect y="8" width="24" height="4" fill="#fde047" />
            <circle cx="10" cy="-1" r="2.6" fill="#fde047" />
            <circle cx="14" cy="-1" r="2.6" fill="#fde047" />
          </g>
          <g transform="translate(96, 162)">
            <rect width="22" height="18" rx="2.5" fill="#15803d" />
            <rect x="9" width="4" height="18" fill="#f8fafc" />
            <rect y="7" width="22" height="4" fill="#f8fafc" />
            <circle cx="9.5" cy="-1" r="2.4" fill="#ef4444" />
            <circle cx="13" cy="-1" r="2.4" fill="#ef4444" />
          </g>
        </svg>
      </div>

      {/* Bottom-Right Cheerful Snowman & Warm Christmas Street Lantern */}
      <div className="xmas-corner-scene right" aria-hidden="true">
        <svg className="xmas-corner-svg" viewBox="0 0 175 200" fill="none">
          <defs>
            <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.92" />
              <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="snowSphere" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="68%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </radialGradient>
          </defs>

          {/* Soft snow mound base */}
          <ellipse cx="90" cy="186" rx="74" ry="16" fill="rgba(226, 232, 240, 0.34)" />
          <ellipse cx="90" cy="189" rx="68" ry="12" fill="rgba(248, 250, 252, 0.46)" />

          {/* Glowing Vintage Christmas Street Lantern */}
          <g transform="translate(18, 44)">
            <rect x="17" y="42" width="6" height="98" rx="2" fill="#1e293b" />
            <rect x="11" y="132" width="18" height="8" rx="2" fill="#334155" />
            {/* Lantern head */}
            <circle cx="20" cy="24" r="30" fill="url(#lanternGlow)" className="xmas-light-warm" />
            <polygon points="8,14 32,14 28,38 12,38" fill="#fef08a" opacity="0.92" />
            <polygon points="6,14 34,14 20,2" fill="#1e293b" />
            <circle cx="20" cy="2" r="2.5" fill="#eab308" />
            {/* Holly ribbon on lantern post */}
            <path d="M12,56 Q20,62 28,56" stroke="#15803d" strokeWidth="4" strokeLinecap="round" />
            <circle cx="20" cy="58" r="2.8" fill="#dc2626" />
          </g>

          {/* Charming Snowman */}
          <g transform="translate(64, 58)">
            {/* Bottom & middle snowballs */}
            <circle cx="48" cy="100" r="27" fill="url(#snowSphere)" />
            <circle cx="48" cy="64" r="20" fill="url(#snowSphere)" />
            {/* Coat buttons */}
            <circle cx="48" cy="59" r="2.2" fill="#1e293b" />
            <circle cx="48" cy="69" r="2.2" fill="#1e293b" />
            <circle cx="48" cy="92" r="2.4" fill="#1e293b" />

            {/* Twig arms */}
            <path d="M29,63 L10,50 M15,53 L12,46" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M67,63 L85,51 M80,54 L84,46" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />

            {/* Snowman head */}
            <circle cx="48" cy="34" r="15" fill="url(#snowSphere)" />
            {/* Rosy cheeks, eyes, carrot nose & smile */}
            <circle cx="42.5" cy="31" r="1.7" fill="#1e293b" />
            <circle cx="53.5" cy="31" r="1.7" fill="#1e293b" />
            <circle cx="38" cy="36" r="2.5" fill="#fb7185" opacity="0.48" />
            <circle cx="58" cy="36" r="2.5" fill="#fb7185" opacity="0.48" />
            <polygon points="48,33 61,36 48,38.5" fill="#f97316" />
            <path d="M41.5,41.5 Q48,45.5 54.5,41.5" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" />

            {/* Cozy crimson & gold winter scarf */}
            <path d="M35,45 Q48,51 61,45" stroke="#dc2626" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M55,47 L61,67 L53,68 L49,49 Z" fill="#b91c1c" />
            <path d="M52,58 L59,57.5 M53,64 L60,63.5" stroke="#fde047" strokeWidth="1.8" />

            {/* Top hat with festive band */}
            <rect x="31" y="19" width="34" height="4.2" rx="2" fill="#1e293b" />
            <rect x="37" y="4" width="22" height="16" rx="2" fill="#0f172a" />
            <rect x="37" y="14.5" width="22" height="3.5" fill="#dc2626" />
            <circle cx="39.5" cy="14" r="2" fill="#16a34a" />
            <circle cx="41.5" cy="15.5" r="1.5" fill="#ef4444" />
          </g>
        </svg>
      </div>

      {/* Bottom full-width frosted snowy horizon mist */}
      <div className="xmas-snow-ground" aria-hidden="true" />

      {/* Rich multi-depth falling snow */}
      <div className="xmas-snow-layer" aria-hidden="true">
        {SNOWFLAKES.map((flake) => (
          <span
            key={flake.id}
            className="xmas-snowflake"
            style={{
              left: flake.left,
              fontSize: `${flake.size}px`,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              '--flake-drift': flake.drift,
              '--flake-opacity': flake.opacity
            }}
          >
            {flake.char}
          </span>
        ))}
      </div>
    </>
  );
}
