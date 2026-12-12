/* ==========================================================================
   Interactive Trust-Region Clipping & Multi-Turn Credit Explorer
   (Part I: /blog/agentic-rl-core/) — sophielwang.com/cues style
   ========================================================================== */

(function () {
  const root = document.getElementById('clip-explorer');
  if (!root) return;

  const MODES = {
    ppo: {
      label: 'PPO / GRPO',
      color: '#e69100',
      soft: '#fef3c7',
      formula: 'Symmetric clip [0.80, 1.20]: sets gradient to 0 whenever ρ exits the window in the direction of Â.',
      coeff: function (rho, pos) {
        if (pos) return rho <= 1.20 ? rho : 0;
        return rho >= 0.80 ? -rho : 0;
      },
      bounds: { low: 0.80, high: 1.20 },
      diagnose: function (rho, pos) {
        const clipped = pos ? rho > 1.20 : rho < 0.80;
        return {
          badge: clipped ? 'CLIPPED (GRAD = 0)' : 'ACTIVE UPDATE',
          headCls: clipped ? 'fail' : 'ok',
          rows: [
            { text: `Ratio ρ = ${rho.toFixed(2)}  (${pos ? 'Â > 0' : 'Â < 0'})`, cls: clipped ? 'coral' : 'amber', tag: clipped ? 'zeroed' : 'active' },
            { text: `Grad coeff b = ${this.coeff(rho, pos).toFixed(2)}`, cls: clipped ? 'neutral' : 'mint', tag: '∇ log π' },
            { text: pos && clipped ? 'Rare exploration token silenced' : (!pos && clipped ? 'Off-policy negative safely blocked' : 'Within symmetric trust region'), cls: pos && clipped ? 'coral' : 'blue', tag: pos ? 'entropy' : 'stability' }
          ],
          foot: pos && clipped
            ? 'At ε = 0.20, a rare exploration token (p = 0.01 → 0.0124) loses all positive gradient—accelerating entropy collapse.'
            : (!pos && clipped
              ? 'Blocking large downward shifts on negative samples prevents stale off-policy updates from destroying the base policy.'
              : 'Inside [0.80, 1.20], gradient scales linearly with ρ while preserving the local occupancy approximation.')
        };
      }
    },
    dapo: {
      label: 'DAPO (Clip-Higher)',
      color: '#2563eb',
      soft: '#dbeafe',
      formula: 'Asymmetric clip [0.80, 1.28]: opens upper ceiling for low-prob positive tokens while keeping negative clip tight.',
      coeff: function (rho, pos) {
        if (pos) return rho <= 1.28 ? rho : 0;
        return rho >= 0.80 ? -rho : 0;
      },
      bounds: { low: 0.80, high: 1.28 },
      diagnose: function (rho, pos) {
        const clipped = pos ? rho > 1.28 : rho < 0.80;
        const rescued = pos && rho > 1.20 && rho <= 1.28;
        return {
          badge: rescued ? 'EXPLORATION RESCUED' : (clipped ? 'CLIPPED (GRAD = 0)' : 'ACTIVE UPDATE'),
          headCls: rescued ? 'distill' : (clipped ? 'fail' : 'ok'),
          rows: [
            { text: `Ratio ρ = ${rho.toFixed(2)}  (bounds [0.80, 1.28])`, cls: rescued ? 'blue' : (clipped ? 'coral' : 'mint'), tag: rescued ? 'Clip-Higher' : (clipped ? 'zeroed' : 'active') },
            { text: `Grad coeff b = ${this.coeff(rho, pos).toFixed(2)}`, cls: clipped ? 'neutral' : 'blue', tag: '∇ log π' },
            { text: rescued ? 'Low-prob positive token keeps climbing!' : (!pos && clipped ? 'Negative drift stays strictly blocked' : 'Asymmetric headroom active'), cls: rescued ? 'mint' : 'amber', tag: 'entropy' }
          ],
          foot: rescued
            ? 'In the (1.20, 1.28] band, DAPO rescues rare positive tokens that vanilla PPO silences—slowing entropy collapse without relaxing negative drift bounds.'
            : 'Tight lower clipping (0.80) guards against destructive off-policy negative updates, while ε_high = 0.28 preserves upward exploration.'
        };
      }
    },
    cispo: {
      label: 'CISPO (Stop-Grad)',
      color: '#7c3aed',
      soft: '#ede9fe',
      formula: 'sg[clip(ρ, 0.80, 1.28)] · Â log π_θ: caps weight instead of zeroing gradient—preserving rare reflection tokens.',
      coeff: function (rho, pos) {
        const c = Math.max(0.80, Math.min(1.28, rho));
        return pos ? c : -c;
      },
      bounds: { low: 0.80, high: 1.28 },
      diagnose: function (rho, pos) {
        const capped = pos ? rho > 1.28 : rho < 0.80;
        const danger = !pos && rho < 0.80;
        return {
          badge: danger ? 'OFF-POLICY RISK' : (capped ? 'CAPPED (NON-ZERO)' : 'ACTIVE UPDATE'),
          headCls: danger ? 'warn' : 'distill',
          rows: [
            { text: `Ratio ρ = ${rho.toFixed(2)} → capped weight ${Math.max(0.80, Math.min(1.28, rho)).toFixed(2)}`, cls: danger ? 'coral' : 'blue', tag: 'sg[clip]' },
            { text: `Grad coeff b = ${this.coeff(rho, pos).toFixed(2)} (never 0)`, cls: danger ? 'coral' : 'mint', tag: 'continuous' },
            { text: danger ? 'Large off-policy negative still pushes!' : 'Rare "However/Recheck" tokens keep gradient', cls: danger ? 'coral' : 'mint', tag: danger ? 'DPPO warn' : '2× faster' }
          ],
          foot: danger
            ? 'DPPO controlled ablations warn that keeping non-zero gradients on heavily drifted negative samples (ρ ≪ 0.80) can destabilize stale off-policy runs.'
            : 'MiniMax-M1 shows capping rather than zeroing positive ratios preserves reflection tokens and reaches DAPO AIME24 accuracy in half the steps.'
        };
      }
    },
    dppo: {
      label: 'DPPO (TV-Masked)',
      color: '#059669',
      soft: '#d1fae5',
      formula: 'Divergence trust region D_TV = p·|ρ − 1| ≤ δ (δ = 0.15): rare tokens (p=0.2) stretch to ρ=1.75; high-p tokens cap early.',
      coeff: function (rho, pos) {
        // Illustrate for a rare exploratory token p = 0.20 => |rho - 1| <= 0.75 => [0.25, 1.75]
        // vs frequent token p = 0.60 => [0.75, 1.25]. Here curve shows p=0.20 active envelope.
        if (pos) return rho <= 1.75 ? rho : 0;
        return rho >= 0.75 ? -rho : 0;
      },
      bounds: { low: 0.75, high: 1.75 },
      diagnose: function (rho, pos) {
        const clipped = pos ? rho > 1.75 : rho < 0.75;
        return {
          badge: clipped ? 'D_TV MASKED OUT' : 'PROB-SCALED TRUST',
          headCls: clipped ? 'fail' : 'ok',
          rows: [
            { text: `Rare token (p=0.20): D_TV = ${(0.20 * Math.abs(rho - 1)).toFixed(3)}`, cls: 'mint', tag: '≤ 0.15' },
            { text: `High-p token (p=0.60): D_TV = ${(0.60 * Math.abs(rho - 1)).toFixed(3)}`, cls: (0.60 * Math.abs(rho - 1) > 0.15) ? 'coral' : 'blue', tag: (0.60 * Math.abs(rho - 1) > 0.15) ? 'masked' : 'ok' },
            { text: 'Masking <0.5% high-TV negatives stops collapse', cls: 'mint', tag: 'DPPO' }
          ],
          foot: 'Because probability mass shift equals p·|ρ−1|, DPPO automatically grants wide ratio room to rare exploratory tokens while gating frequent tokens tightly.'
        };
      }
    }
  };

  const SCENARIOS = [
    { name: 'Rare Positive Fork Token (ρ = 1.24, Â > 0)', rho: 1.24, pos: true },
    { name: 'Nominal On-Policy Update (ρ = 1.04, Â > 0)', rho: 1.04, pos: true },
    { name: 'Stale Off-Policy Negative Drift (ρ = 0.58, Â < 0)', rho: 0.58, pos: false }
  ];

  let activeMode = 'dapo';
  let currentRho = 1.24;
  let advPos = true;
  let scenIdx = 0;
  let creditView = 'step'; // 'flat' vs 'step'

  const tabs = root.querySelectorAll('.fig-tab[data-clip]');
  const advBtns = root.querySelectorAll('.fig-tab[data-adv]');
  const creditBtns = root.querySelectorAll('.fig-tab[data-credit]');
  const slider = document.getElementById('rho-slider');
  const rhoValEl = document.getElementById('rho-value');
  const scenLabel = document.getElementById('clip-scenario-label');
  const prevBtn = document.getElementById('clip-prev');
  const nextBtn = document.getElementById('clip-next');
  const curveSvg = document.getElementById('clip-curve-svg');
  const creditSvg = document.getElementById('credit-flow-svg');
  const traceHead = document.getElementById('clip-trace-head');
  const traceBody = document.getElementById('clip-trace-body');
  const traceFoot = document.getElementById('clip-trace-foot');
  const formulaNote = document.getElementById('clip-formula-note');

  function renderClipCurve() {
    const W = 280, H = 180, padL = 36, padR = 14, padT = 18, padB = 30;
    const pw = W - padL - padR, ph = H - padT - padB;
    const rhoMin = 0.4, rhoMax = 1.8;
    const xOf = r => padL + ((r - rhoMin) / (rhoMax - rhoMin)) * pw;
    const yOf = v => padT + (1 - Math.abs(v) / 1.85) * ph;

    const m = MODES[activeMode];
    let pts = '';
    for (let i = 0; i <= 70; i++) {
      const r = rhoMin + (i / 70) * (rhoMax - rhoMin);
      const val = Math.abs(m.coeff(r, advPos));
      pts += (i === 0 ? 'M' : 'L') + xOf(r).toFixed(1) + ',' + yOf(val).toFixed(1);
    }

    // Dead zone shading for clipped modes
    let deadRect = '';
    if (activeMode !== 'cispo') {
      if (advPos && m.bounds.high < rhoMax) {
        const dx = xOf(m.bounds.high);
        deadRect = `<rect x="${dx.toFixed(1)}" y="${padT}" width="${(padL + pw - dx).toFixed(1)}" height="${ph}" fill="#fee2e2" opacity="0.55"/>
          <text x="${(dx + 4).toFixed(1)}" y="${padT + 12}" font-family="IBM Plex Mono, monospace" font-size="7.8" fill="#991b1b">clip=0</text>`;
      } else if (!advPos && m.bounds.low > rhoMin) {
        const dx = xOf(m.bounds.low);
        deadRect = `<rect x="${padL}" y="${padT}" width="${(dx - padL).toFixed(1)}" height="${ph}" fill="#fee2e2" opacity="0.55"/>
          <text x="${(padL + 4).toFixed(1)}" y="${padT + 12}" font-family="IBM Plex Mono, monospace" font-size="7.8" fill="#991b1b">clip=0</text>`;
      }
    }

    // Reference unclipped line
    const refPath = `M ${xOf(rhoMin).toFixed(1)},${yOf(rhoMin).toFixed(1)} L ${xOf(rhoMax).toFixed(1)},${yOf(rhoMax).toFixed(1)}`;
    const curX = xOf(currentRho).toFixed(1);
    const curVal = Math.abs(m.coeff(currentRho, advPos));
    const curY = yOf(curVal).toFixed(1);

    curveSvg.innerHTML = `
      <defs>
        <pattern id="clipDots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.65" fill="#d6d3d1"/>
        </pattern>
      </defs>
      <rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="url(#clipDots)" stroke="#e6e3df" stroke-width="1"/>
      ${deadRect}
      <line x1="${xOf(1.0).toFixed(1)}" y1="${padT}" x2="${xOf(1.0).toFixed(1)}" y2="${padT + ph}" stroke="#9ca3af" stroke-width="1" stroke-dasharray="3 2"/>
      <path d="${refPath}" fill="none" stroke="#c7c4bf" stroke-width="1.2" stroke-dasharray="3 3"/>
      <path d="${pts}" fill="none" stroke="${m.color}" stroke-width="2.5"/>
      <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + ph}" stroke="${m.color}" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="${curX}" cy="${curY}" r="7" fill="${m.soft}" opacity="0.85"/>
      <circle cx="${curX}" cy="${curY}" r="3.6" fill="${m.color}" stroke="#000" stroke-width="1"/>
      <text x="${padL}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#5c5a57">0.4</text>
      <text x="${xOf(1.0) - 8}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#111">1.0</text>
      <text x="${padL + pw - 18}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#5c5a57">1.8</text>
      <text x="${xOf(1.1)}" y="${H - 1}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.3" fill="#111">Importance ratio ρ</text>
      <text x="11" y="${padT + ph / 2}" text-anchor="middle" transform="rotate(-90 11 ${padT + ph / 2})" font-family="IBM Plex Mono, monospace" font-size="9.3" fill="#111">|Grad coeff b|</text>
    `;
  }

  function renderCreditFlow() {
    const turns = [
      { label: 'T1: Read repo',    flat: '+0.8', flatCol: '#059669', flatSoft: '#d1fae5', step: '+0.1', stepCol: '#2563eb', stepSoft: '#dbeafe' },
      { label: 'T2: Buggy edit',   flat: '+0.8', flatCol: '#e69100', flatSoft: '#fef3c7', step: '−0.9', stepCol: '#dc2626', stepSoft: '#fee2e2' },
      { label: 'T3: Fix + test',   flat: '+0.8', flatCol: '#059669', flatSoft: '#d1fae5', step: '+1.4', stepCol: '#059669', stepSoft: '#d1fae5' },
      { label: 'T4: Submit PASS',  flat: '+0.8', flatCol: '#059669', flatSoft: '#d1fae5', step: '+0.5', stepCol: '#059669', stepSoft: '#d1fae5' }
    ];
    const ys = [26, 68, 110, 152];
    const isStep = creditView === 'step';
    let paths = '', nodes = '';

    turns.forEach((t, i) => {
      const y = ys[i];
      const col = isStep ? t.stepCol : t.flatCol;
      const soft = isStep ? t.stepSoft : t.flatSoft;
      const val = isStep ? t.step : t.flat;
      paths += `<path d="M 86 89 C 118 89, 118 ${y}, 148 ${y}" fill="none" stroke="${soft}" stroke-width="7"/>`;
      paths += `<path d="M 86 89 C 118 89, 118 ${y}, 148 ${y}" fill="none" stroke="${col}" stroke-width="1.9"/>`;
      nodes += `
        <rect x="148" y="${y - 13}" width="114" height="26" fill="${soft}" stroke="#000" stroke-width="0.95"/>
        <text x="205" y="${y + 3.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#000">${t.label}</text>
        <text x="270" y="${y + 3.5}" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${col}">Â = ${val}</text>
      `;
    });

    creditSvg.innerHTML = `
      ${paths}
      <rect x="4" y="67" width="82" height="44" fill="#fff" stroke="#000" stroke-width="1.1"/>
      <text x="45" y="85" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="600" fill="#000">${isStep ? 'Progress Â_t' : 'Flat GRPO'}</text>
      <text x="45" y="99" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#5c5a57">${isStep ? 'VinePPO/VAGEN' : 'R(τ)=+1 all'}</text>
      ${nodes}
    `;
  }

  function renderInspector() {
    const m = MODES[activeMode];
    const info = m.diagnose(currentRho, advPos);
    traceHead.className = 'trace-card-head ' + info.headCls;
    traceHead.innerHTML = `<span>${m.label}</span><span>${info.badge}</span>`;

    const chipStyle = {
      amber: 'background:#fef3c7;border:1px solid #e69100;',
      blue:  'background:#dbeafe;border:1px solid #2563eb;',
      coral: 'background:#fee2e2;border:1px solid #dc2626;',
      mint:  'background:#d1fae5;border:1px solid #059669;',
      neutral: 'background:#f7f6f4;border:1px solid #d0ccc8;color:#5c5a57;'
    };

    traceBody.innerHTML = info.rows.map(r => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
        <span style="padding:1px 5px;${chipStyle[r.cls]}">${r.text}</span>
        <span style="font-size:10px;color:#5c5a57;white-space:nowrap;">${r.tag}</span>
      </div>
    `).join('');

    traceFoot.textContent = info.foot;
    formulaNote.textContent = m.formula;
  }

  function updateAll() {
    rhoValEl.textContent = currentRho.toFixed(2);
    slider.value = Math.round(currentRho * 100);
    tabs.forEach(t => t.setAttribute('aria-pressed', t.dataset.clip === activeMode ? 'true' : 'false'));
    advBtns.forEach(b => b.setAttribute('aria-pressed', (b.dataset.adv === 'pos') === advPos ? 'true' : 'false'));
    creditBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.credit === creditView ? 'true' : 'false'));
    renderClipCurve();
    renderCreditFlow();
    renderInspector();
  }

  tabs.forEach(t => t.addEventListener('click', () => { activeMode = t.dataset.clip; updateAll(); }));
  advBtns.forEach(b => b.addEventListener('click', () => { advPos = (b.dataset.adv === 'pos'); updateAll(); }));
  creditBtns.forEach(b => b.addEventListener('click', () => { creditView = b.dataset.credit; updateAll(); }));
  slider.addEventListener('input', () => {
    currentRho = parseInt(slider.value, 10) / 100;
    scenLabel.textContent = `Custom ratio (ρ = ${currentRho.toFixed(2)}, ${advPos ? 'Â > 0' : 'Â < 0'})`;
    updateAll();
  });

  function setScenario(idx) {
    scenIdx = (idx + SCENARIOS.length) % SCENARIOS.length;
    currentRho = SCENARIOS[scenIdx].rho;
    advPos = SCENARIOS[scenIdx].pos;
    scenLabel.textContent = `Scenario ${scenIdx + 1} of ${SCENARIOS.length}: ${SCENARIOS[scenIdx].name}`;
    updateAll();
  }

  prevBtn.addEventListener('click', () => setScenario(scenIdx - 1));
  nextBtn.addEventListener('click', () => setScenario(scenIdx + 1));
  setScenario(0);
})();
