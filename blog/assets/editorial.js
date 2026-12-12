/* ==========================================================================
   Editorial Interactive Engine
   - BibTeX copy
   - Lightbox zoom for vector SVG figures
   - Interactive On-Policy Signal & Gradient Explorer (sophielwang.com/cues style)
   ========================================================================== */

(function () {
  // 1. Copy BibTeX button
  document.querySelectorAll('.copy-bib-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const pre = btn.parentElement.querySelector('pre');
      if (!pre) return;
      navigator.clipboard.writeText(pre.innerText).then(function () {
        const orig = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = orig; }, 1600);
      });
    });
  });

  // 2. Click-to-zoom lightbox for vector figures
  const backdrop = document.getElementById('figure-lightbox');
  const lightboxBody = document.getElementById('lightbox-body');
  const closeBtn = document.getElementById('lightbox-close');

  if (backdrop && lightboxBody && closeBtn) {
    document.querySelectorAll('.zoomable-trigger').forEach(function (el) {
      el.addEventListener('click', function () {
        lightboxBody.innerHTML = el.innerHTML;
        backdrop.classList.add('open');
      });
    });
    function closeLightbox() { backdrop.classList.remove('open'); }
    closeBtn.addEventListener('click', closeLightbox);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  // 3. Interactive On-Policy Signal Explorer (Hub Page Figure 2)
  const explorer = document.getElementById('signal-explorer');
  if (!explorer) return;

  const MODES = {
    rlvr: {
      label: 'RLVR / GRPO',
      color: '#e69100',
      soft: '#fef3c7',
      weightFormula: 'ψ_t = Â_i  (shared across entire trajectory)',
      curveNote: 'Normalized GRPO signal ~ √(p(1−p)) — peaks at frontier tasks, vanishes at p → 0 and p → 1.',
      describe: function (p) {
        if (p <= 0.04) {
          return {
            badge: 'ZERO GRADIENT',
            headCls: 'fail',
            tokens: [
              { text: 'Thought:', cls: 'neutral', w: '0.00' },
              { text: ' grep -rn "cache" src/', cls: 'neutral', w: '0.00' },
              { text: ' [wrong file]', cls: 'neutral', w: '0.00' },
              { text: ' → pytest FAIL', cls: 'neutral', w: '0.00' }
            ],
            foot: 'All G rollouts fail (p ≈ 0). Group variance collapses to 0 → zero direct gradient on every token.'
          };
        }
        if (p >= 0.96) {
          return {
            badge: 'SATURATED',
            headCls: 'warn',
            tokens: [
              { text: 'Thought:', cls: 'neutral', w: '0.00' },
              { text: ' edit line 42', cls: 'neutral', w: '0.00' },
              { text: ' → pytest PASS', cls: 'neutral', w: '0.00' }
            ],
            foot: 'All G rollouts succeed (p ≈ 1). Relative advantages cancel to 0; budget should shift to harder prompts.'
          };
        }
        return {
          badge: 'ACTIVE FRONTIER',
          headCls: 'ok',
          tokens: [
            { text: 'Thought:', cls: 'amber', w: '+0.82' },
            { text: ' inspect traceback', cls: 'amber', w: '+0.82' },
            { text: ' (detour)', cls: 'amber', w: '+0.82' },
            { text: ' patch + pytest PASS', cls: 'amber', w: '+0.82' }
          ],
          foot: 'Mixed group produces unbiased terminal advantage Â > 0, but broadcasts identical scalar weight to helpful and detour tokens alike.'
        };
      }
    },
    opd: {
      label: 'On-Policy Distillation',
      color: '#2563eb',
      soft: '#dbeafe',
      weightFormula: 'ψ_t = log π_T(a_t | s_t, c) − log π_θ(a_t | s_t)',
      curveNote: 'Dense O(T) token-level supervision stays non-zero even at p = 0, provided the teacher remains calibrated on student prefixes.',
      describe: function (p) {
        if (p <= 0.04) {
          return {
            badge: 'DENSE AT p=0',
            headCls: 'distill',
            tokens: [
              { text: 'Thought:', cls: 'blue', w: '+0.15' },
              { text: ' grep -rn "cache"', cls: 'coral', w: '−1.94' },
              { text: ' [teacher prefers git diff]', cls: 'blue', w: '+2.31' },
              { text: ' → FAIL', cls: 'neutral', w: '−0.40' }
            ],
            foot: 'Even when every rollout fails, the teacher pinpoints the exact diverging tool call (t*) with per-token log-ratio feedback.'
          };
        }
        return {
          badge: 'PER-TOKEN CREDIT',
          headCls: 'distill',
          tokens: [
            { text: 'Thought:', cls: 'blue', w: '+0.12' },
            { text: ' inspect traceback', cls: 'mint', w: '+1.45' },
            { text: ' (detour)', cls: 'coral', w: '−1.18' },
            { text: ' patch + PASS', cls: 'mint', w: '+0.96' }
          ],
          foot: 'Teacher log-ratios separate productive reasoning steps from detours, at the risk of off-manifold drift deep in multi-turn trajectories.'
        };
      }
    },
    rft: {
      label: 'Online SFT (RFT / ReST-EM)',
      color: '#6b7280',
      soft: '#f3f4f6',
      weightFormula: 'ψ_t = 1[R(τ) = 1]  (positive-only MLE)',
      curveNote: 'Effective sample weight scales linearly with pass rate p — implicitly over-weighting easy prompts and accelerating entropy collapse.',
      describe: function (p) {
        if (p <= 0.04) {
          return {
            badge: 'EMPTY FILTER SET',
            headCls: 'fail',
            tokens: [
              { text: 'All rollouts discarded', cls: 'neutral', w: '0.00' },
              { text: ' (no positive trace)', cls: 'neutral', w: '0.00' }
            ],
            foot: 'Rejection sampling keeps only R(τ) = 1 traces. Zero-pass-rate prompts contribute nothing unless privileged rationalization is injected.'
          };
        }
        return {
          badge: 'POSITIVE-ONLY MLE',
          headCls: 'warn',
          tokens: [
            { text: 'Thought:', cls: 'mint', w: '+1.00' },
            { text: ' inspect traceback', cls: 'mint', w: '+1.00' },
            { text: ' patch + PASS', cls: 'mint', w: '+1.00' }
          ],
          foot: 'Simple and low-variance, but without negative repulsion on errors, probability mass concentrates quickly on the first discovered solution.'
        };
      }
    },
    hybrid: {
      label: 'Hybrid (RL + OPD)',
      color: '#059669',
      soft: '#d1fae5',
      weightFormula: 'Routing: PASS → GRPO | FAIL → OPD  (or ψ_t = Â · w_t)',
      curveNote: 'Combines unbiased verifier sign on solvable prompts with dense teacher steering on hard/failed trajectories.',
      describe: function (p) {
        if (p <= 0.04) {
          return {
            badge: 'ROUTED TO TEACHER',
            headCls: 'distill',
            tokens: [
              { text: 'Failed group →', cls: 'blue', w: 'OPD' },
              { text: ' pinpoint error at turn t*', cls: 'coral', w: '−1.85' },
              { text: ' unlock non-zero pass rate', cls: 'blue', w: '+2.10' }
            ],
            foot: 'Sample-routed hybrids (e.g., SRPO) hand all-wrong rollouts to dense teacher distillation until the student reaches solvable territory.'
          };
        }
        return {
          badge: 'VERIFIER-ANCHORED',
          headCls: 'ok',
          tokens: [
            { text: 'Correct rollout →', cls: 'mint', w: 'GRPO' },
            { text: ' verifier locks sign', cls: 'mint', w: '+0.91' },
            { text: ' teacher modulates width', cls: 'blue', w: '×1.2' }
          ],
          foot: 'Once solvable, objective terminal verification prevents teacher ceiling and privileged-context leakage while preserving novel correct paths.'
        };
      }
    }
  };

  const SCENARIOS = [
    { name: 'Zero-Pass-Rate Cliff (p = 0.00)', p: 0.0 },
    { name: 'Frontier Learnability Peak (p = 0.35)', p: 0.35 },
    { name: 'Near-Mastered Prompt (p = 0.90)', p: 0.90 }
  ];

  let activeMode = 'rlvr';
  let currentP = 0.35;
  let scenarioIdx = 1;

  const tabs = explorer.querySelectorAll('.fig-tab');
  const slider = document.getElementById('pass-rate-slider');
  const pValEl = document.getElementById('pass-rate-value');
  const scenLabel = document.getElementById('scenario-label');
  const prevBtn = document.getElementById('scen-prev');
  const nextBtn = document.getElementById('scen-next');
  const curveSvg = document.getElementById('signal-curve-svg');
  const flowSvg = document.getElementById('signal-flow-svg');
  const traceHead = document.getElementById('trace-head');
  const traceBody = document.getElementById('trace-body');
  const traceFoot = document.getElementById('trace-foot');
  const formulaNote = document.getElementById('mode-formula-note');

  function signalHeight(mode, p) {
    if (mode === 'rlvr') return 2 * Math.sqrt(Math.max(0, p * (1 - p)));
    if (mode === 'opd')  return 0.88 - 0.16 * p;
    if (mode === 'rft')  return p;
    if (mode === 'hybrid') return Math.max(0.84 - 0.18 * p, 2 * Math.sqrt(Math.max(0, p * (1 - p))));
    return 0;
  }

  function renderCurve() {
    const W = 280, H = 175, padL = 34, padR = 14, padT = 18, padB = 30;
    const pw = W - padL - padR, ph = H - padT - padB;
    const xOf = p => padL + p * pw;
    const yOf = v => padT + (1 - v) * ph;

    function pathFor(mode) {
      let d = '';
      for (let i = 0; i <= 50; i++) {
        const p = i / 50;
        const x = xOf(p).toFixed(1);
        const y = yOf(signalHeight(mode, p)).toFixed(1);
        d += (i === 0 ? 'M' : 'L') + x + ',' + y;
      }
      return d;
    }

    const curX = xOf(currentP).toFixed(1);
    const curY = yOf(signalHeight(activeMode, currentP)).toFixed(1);
    const curCol = MODES[activeMode].color;

    curveSvg.innerHTML = `
      <rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="url(#dotPattern)" stroke="#e6e3df" stroke-width="1"/>
      <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <path d="${pathFor('rft')}" fill="none" stroke="${activeMode === 'rft' ? '#374151' : '#d6d3d1'}" stroke-width="${activeMode === 'rft' ? 2.4 : 1.2}" stroke-dasharray="${activeMode === 'rft' ? '' : '3 3'}"/>
      <path d="${pathFor('rlvr')}" fill="none" stroke="${activeMode === 'rlvr' ? '#e69100' : '#d6d3d1'}" stroke-width="${activeMode === 'rlvr' ? 2.6 : 1.3}"/>
      <path d="${pathFor('opd')}" fill="none" stroke="${activeMode === 'opd' ? '#2563eb' : '#d6d3d1'}" stroke-width="${activeMode === 'opd' ? 2.6 : 1.3}"/>
      <path d="${pathFor('hybrid')}" fill="none" stroke="${activeMode === 'hybrid' ? '#059669' : '#d6d3d1'}" stroke-width="${activeMode === 'hybrid' ? 2.6 : 1.2}" stroke-dasharray="${activeMode === 'hybrid' ? '' : '5 3'}"/>
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + ph}" stroke="${curCol}" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="${curX}" cy="${curY}" r="7" fill="${MODES[activeMode].soft}" opacity="0.85"/>
      <circle cx="${curX}" cy="${curY}" r="3.8" fill="${curCol}" stroke="#000" stroke-width="1"/>
      <text x="${padL}" y="${H - 8}" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#5c5a57">0.0</text>
      <text x="${xOf(0.5) - 9}" y="${H - 8}" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#5c5a57">0.5</text>
      <text x="${padL + pw - 16}" y="${H - 8}" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#5c5a57">1.0</text>
      <text x="${xOf(0.5)}" y="${H - 0}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#111">Pass rate p_θ(x)</text>
      <text x="11" y="${padT + ph / 2}" text-anchor="middle" transform="rotate(-90 11 ${padT + ph / 2})" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#111">Effective signal</text>
    `;
  }

  function renderFlow() {
    const branches = [
      { key: 'rlvr',   y: 34,  label: 'Verifier R(τ)',   out: 'Â_i (sparse)',   col: '#e69100', soft: '#fef3c7' },
      { key: 'opd',    y: 88,  label: 'Teacher π_T',     out: 'log π_T/π_θ',    col: '#2563eb', soft: '#dbeafe' },
      { key: 'rft',    y: 142, label: 'Filter 1[R=1]',   out: 'MLE (+ only)',   col: '#4b5563', soft: '#f3f4f6' }
    ];
    const isActive = k => activeMode === k || (activeMode === 'hybrid' && (k === 'rlvr' || k === 'opd'));

    let paths = '';
    let nodes = '';
    branches.forEach(b => {
      const act = isActive(b.key);
      const stroke = act ? b.col : '#e5e5e5';
      const sw = act ? 2.4 : 1.3;
      const halo = act ? `<path d="M 86 88 C 122 88, 122 ${b.y}, 152 ${b.y}" fill="none" stroke="${b.soft}" stroke-width="8"/>` : '';
      paths += halo + `<path d="M 86 88 C 122 88, 122 ${b.y}, 152 ${b.y}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
      const halo2 = act ? `<path d="M 244 ${b.y} L 264 ${b.y}" fill="none" stroke="${b.soft}" stroke-width="6"/>` : '';
      paths += halo2 + `<path d="M 244 ${b.y} L 264 ${b.y}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
      nodes += `
        <rect x="152" y="${b.y - 13}" width="92" height="26" fill="${act ? b.soft : '#fff'}" stroke="${act ? '#000' : '#c7c4bf'}" stroke-width="1"/>
        <text x="198" y="${b.y + 3.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="${act ? '#000' : '#8a8680'}">${b.label}</text>
        <text x="268" y="${b.y + 3.5}" font-family="IBM Plex Mono, monospace" font-size="9" fill="${act ? b.col : '#a3a09b'}">${b.out}</text>
      `;
    });

    flowSvg.innerHTML = `
      ${paths}
      <rect x="4" y="69" width="82" height="38" fill="#fff" stroke="#000" stroke-width="1.1"/>
      <text x="45" y="85" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="500" fill="#000">τ ~ π_θ</text>
      <text x="45" y="99" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.5" fill="#5c5a57">on-policy</text>
      ${nodes}
    `;
  }

  function renderTrace() {
    const info = MODES[activeMode].describe(currentP);
    traceHead.className = 'trace-card-head ' + info.headCls;
    traceHead.innerHTML = `<span>${MODES[activeMode].label}</span><span>${info.badge}</span>`;

    const chipStyle = {
      amber: 'background:#fef3c7;border:1px solid #e69100;',
      blue:  'background:#dbeafe;border:1px solid #2563eb;',
      coral: 'background:#fee2e2;border:1px solid #dc2626;',
      mint:  'background:#d1fae5;border:1px solid #059669;',
      neutral: 'background:#f7f6f4;border:1px solid #d0ccc8;color:#6b7280;'
    };

    traceBody.innerHTML = info.tokens.map(t => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
        <span style="padding:1px 5px;${chipStyle[t.cls]}">${t.text}</span>
        <span style="font-size:10.5px;color:#5c5a57;white-space:nowrap;">ψ = ${t.w}</span>
      </div>
    `).join('');

    traceFoot.textContent = info.foot;
    formulaNote.textContent = MODES[activeMode].weightFormula + '  ·  ' + MODES[activeMode].curveNote;
  }

  function updateAll() {
    pValEl.textContent = currentP.toFixed(2);
    slider.value = Math.round(currentP * 100);
    tabs.forEach(t => t.setAttribute('aria-pressed', t.dataset.mode === activeMode ? 'true' : 'false'));
    renderCurve();
    renderFlow();
    renderTrace();
  }

  tabs.forEach(t => {
    t.addEventListener('click', function () {
      activeMode = t.dataset.mode;
      updateAll();
    });
  });

  slider.addEventListener('input', function () {
    currentP = parseInt(slider.value, 10) / 100;
    scenLabel.textContent = 'Custom pass rate (p = ' + currentP.toFixed(2) + ')';
    updateAll();
  });

  function setScenario(idx) {
    scenarioIdx = (idx + SCENARIOS.length) % SCENARIOS.length;
    currentP = SCENARIOS[scenarioIdx].p;
    scenLabel.textContent = `Scenario ${scenarioIdx + 1} of ${SCENARIOS.length}: ${SCENARIOS[scenarioIdx].name}`;
    updateAll();
  }

  prevBtn.addEventListener('click', () => setScenario(scenarioIdx - 1));
  nextBtn.addEventListener('click', () => setScenario(scenarioIdx + 1));

  setScenario(1);
})();
