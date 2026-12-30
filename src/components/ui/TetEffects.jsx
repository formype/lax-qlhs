import React from 'react';

const GOLD_COINS = [
  { id: 1, left: '4%', size: 28, duration: '12s', delay: '-2s', drift: '22px', rotStart: '0deg', rotMid: '90deg', rotEnd: '180deg', opacity: 0.95 },
  { id: 2, left: '11%', size: 22, duration: '15s', delay: '-7s', drift: '-18px', rotStart: '25deg', rotMid: '-65deg', rotEnd: '-155deg', opacity: 0.88 },
  { id: 3, left: '18%', size: 30, duration: '11s', delay: '-4s', drift: '24px', rotStart: '-15deg', rotMid: '75deg', rotEnd: '165deg', opacity: 0.96 },
  { id: 4, left: '26%', size: 24, duration: '16s', delay: '-9s', drift: '-16px', rotStart: '40deg', rotMid: '-50deg', rotEnd: '-140deg', opacity: 0.9 },
  { id: 5, left: '34%', size: 26, duration: '13s', delay: '-1s', drift: '18px', rotStart: '10deg', rotMid: '100deg', rotEnd: '190deg', opacity: 0.94 },
  { id: 6, left: '42%', size: 22, duration: '14.5s', delay: '-6s', drift: '-20px', rotStart: '0deg', rotMid: '-90deg', rotEnd: '-180deg', opacity: 0.86 },
  { id: 7, left: '50%', size: 28, duration: '12.2s', delay: '-10s', drift: '16px', rotStart: '-20deg', rotMid: '70deg', rotEnd: '160deg', opacity: 0.95 },
  { id: 8, left: '58%', size: 24, duration: '15.4s', delay: '-3s', drift: '-18px', rotStart: '15deg', rotMid: '-75deg', rotEnd: '-165deg', opacity: 0.9 },
  { id: 9, left: '66%', size: 28, duration: '11.6s', delay: '-8s', drift: '20px', rotStart: '0deg', rotMid: '95deg', rotEnd: '190deg', opacity: 0.95 },
  { id: 10, left: '74%', size: 24, duration: '14.2s', delay: '-5s', drift: '-14px', rotStart: '30deg', rotMid: '-60deg', rotEnd: '-150deg', opacity: 0.9 },
  { id: 11, left: '82%', size: 30, duration: '12.8s', delay: '-11s', drift: '18px', rotStart: '-10deg', rotMid: '85deg', rotEnd: '180deg', opacity: 0.96 },
  { id: 12, left: '90%', size: 22, duration: '15.8s', delay: '-2.5s', drift: '-16px', rotStart: '20deg', rotMid: '-70deg', rotEnd: '-160deg', opacity: 0.88 },
  { id: 13, left: '95%', size: 26, duration: '13.4s', delay: '-6.5s', drift: '-14px', rotStart: '-12deg', rotMid: '80deg', rotEnd: '170deg', opacity: 0.92 },
  { id: 14, left: '30%', size: 22, duration: '16.5s', delay: '-12s', drift: '14px', rotStart: '15deg', rotMid: '-75deg', rotEnd: '-165deg', opacity: 0.86 }
];

const GARLAND_SPANS = Array.from({ length: 12 }, (_, idx) => idx * 120);

export function TetEffects() {
  return (
    <>
      {/* Top Traditional Red Silk Garland & Swaying Ornate Red Lanterns */}
      <div className="tet-garland-wrap" aria-hidden="true">
        <svg className="tet-garland-svg" viewBox="0 0 1440 46" preserveAspectRatio="xMidYMin slice">
          <defs>
            <radialGradient id="tetLanternGlow" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.96" />
              <stop offset="40%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
            <linearGradient id="tetRibbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#881337" />
              <stop offset="50%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>

          {GARLAND_SPANS.map((x, idx) => {
            const showLantern = idx >= 2 && idx <= 9;
            return (
              <g key={x}>
                <path
                  d={`M${x},0 Q${x + 60},16 ${x + 120},0`}
                  fill="none"
                  stroke="url(#tetRibbonGrad)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${x + 2},1 Q${x + 60},14 ${x + 118},1`}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="1.4"
                />
                <circle cx={x + 120} cy="4.5" r="3.2" fill="#f59e0b" />
                <rect x={x + 118.8} y="3.3" width="2.4" height="2.4" fill="#991b1b" />

                {showLantern && (
                  <g className={idx % 2 === 0 ? 'tet-lantern-sway' : 'tet-lantern-sway-alt'}>
                    <line x1={x + 60} y1="10" x2={x + 60} y2="17" stroke="#d97706" strokeWidth="1.2" />
                    <rect x={x + 55.5} y="16.5" width="9" height="2.6" rx="1" fill="#fbbf24" />
                    <ellipse cx={x + 60} cy="26" rx="8" ry="7.6" fill="url(#tetLanternGlow)" />
                    <ellipse
                      cx={x + 60}
                      cy="26"
                      rx="4"
                      ry="7.6"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="0.8"
                      opacity="0.7"
                    />
                    <rect x={x + 56} y="32.8" width="8" height="2.4" rx="1" fill="#fbbf24" />
                    <path
                      d={`M${x + 58.2},35.2 L${x + 57.6},43.5 M${x + 60},35.2 L${x + 60},44.5 M${x + 61.8},35.2 L${x + 62.4},43.5`}
                      stroke="#f59e0b"
                      strokeWidth="1.15"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Actively Moving & Leaping Lion Dance (Múa Lân di chuyển khắp màn hình) */}
      <div className="tet-lion-track" aria-hidden="true">
        <div className="tet-lion-flip">
          <div className="tet-lion-hop">
            <img
              src="/images/tet/lion-dance.png"
              alt=""
              className="tet-lion-mover-img"
              draggable={false}
            />
            <span className="tet-lion-spark s1" />
            <span className="tet-lion-spark s2" />
            <span className="tet-lion-spark s3" />
          </div>
        </div>
      </div>

      {/* Realistic Bottom-Left Tet Bonsai Hoa Mai, Bánh Chưng, Dưa Hấu & Bao Lì Xì */}
      <div className="tet-corner-scene left" aria-hidden="true">
        <img
          src="/images/tet/hoa-mai-tet.png"
          alt=""
          className="tet-corner-img"
          draggable={false}
        />
      </div>

      {/* Realistic Bottom-Right Cây Quất, Hoa Đào & Đèn Lồng Đỏ */}
      <div className="tet-corner-scene right" aria-hidden="true">
        <img
          src="/images/tet/hoa-dao-quat.png"
          alt=""
          className="tet-corner-img"
          draggable={false}
        />
      </div>

      {/* Warm golden spring bottom horizon mist */}
      <div className="tet-bottom-horizon" aria-hidden="true" />

      {/* Crisp Falling 9999 Pure Gold Coins (Đồng tiền vàng 9999) */}
      <div className="tet-coin-layer" aria-hidden="true">
        {GOLD_COINS.map((coin) => (
          <img
            key={coin.id}
            src="/images/tet/dong-tien-vang.svg"
            alt=""
            width={coin.size}
            height={coin.size}
            className="tet-coin-item"
            draggable={false}
            style={{
              left: coin.left,
              width: `${coin.size}px`,
              height: `${coin.size}px`,
              animationDuration: coin.duration,
              animationDelay: coin.delay,
              '--coin-drift': coin.drift,
              '--coin-rot-start': coin.rotStart,
              '--coin-rot-mid': coin.rotMid,
              '--coin-rot-end': coin.rotEnd,
              '--coin-opacity': coin.opacity
            }}
          />
        ))}
      </div>
    </>
  );
}
