/* ==========================================================================
   Interactive Divergence Geometry & RL–OPD Synergy Explorer
   (Part IV: /blog/on-policy-distillation/) — sophielwang.com/cues style
   ========================================================================== */

(function () {
  const root = document.getElementById('opd-explorer');
  if (!root) return;

  function gauss(x, mu, sd, amp) {
    return amp * Math.exp(-0.5 * Math.pow((x - mu) / sd, 2));
  }

  // 3-mode teacher distribution (echoing MiniLLM toy geometry)
  function teacherPdf(x) {
    return gauss(x, 0.22, 0.06, 0.52) + gauss(x, 0.52, 0.07, 0.88) + gauss(x, 0.80, 0.055, 0.48);
  }

  const MODES = {
    fkl: {
      label: 'Forward KL (Student Prefix)',
      short: 'Forward KL OPD',
      color: '#2563eb',
      soft: '#dbeafe',
      formula: 'D_KL(π_T ‖ π_θ) on student prefixes: mode-covering soft cross-entropy — keeps high entropy & ideal RL init.',
      studentPdf: function (x) { return gauss(x, 0.50, 0.24, 0.56); },
      signCtrl: 'Teacher full-vocab / Top-k',
      magCtrl: 'π_T(a | h_t) soft targets',
      zeroPass: true,
      diagnose: function (scen) {
        return {
          badge: 'MODE-COVERING',
          headCls: 'distill',
          rows: [
            { text: 'Covers all teacher modes (high entropy)', cls: 'blue', tag: 'RL-ready' },
            { text: scen === 'cliff' ? 'Active dense O(T) gradient at p = 0' : 'Spreads probability into low-density valleys', cls: scen === 'cliff' ? 'mint' : 'amber', tag: scen === 'cliff' ? 'non-zero' : 'Pass@1 dip' },
            { text: 'Needs Top-k / full-vocab teacher logits', cls: 'neutral', tag: 'comm cost' }
          ],
          foot: 'Forward KL prevents entropy collapse and length inflation (Zhao et al., 2026), making it the strongest distillation warm-start before downstream RL.'
        };
      }
    },
    rkl: {
      label: 'Reverse KL (Student Prefix)',
      short: 'Reverse KL OPD',
      color: '#7c3aed',
      soft: '#ede9fe',
      formula: 'ψ_t = log π_T(a_t | h_t) − log π_θ(a_t | h_t): mode-seeking — highest single-stage Pass@1, prone to entropy collapse.',
      studentPdf: function (x) { return gauss(x, 0.52, 0.075, 0.92); },
      signCtrl: 'Teacher log-ratio sign',
      magCtrl: '|log(π_T / π_θ)| per token',
      zeroPass: true,
      diagnose: function (scen) {
        const leak = scen === 'leak';
        const conflict = scen === 'novel';
        return {
          badge: leak ? 'LEAKAGE RISK' : (conflict ? 'NOVEL PATH PENALIZED' : 'MODE-SEEKING'),
          headCls: leak || conflict ? 'warn' : 'distill',
          rows: [
            { text: 'Locks tightly onto primary teacher peak', cls: 'blue', tag: 'high Pass@1' },
            { text: leak ? 'Privileged self-teacher leaks reference cues!' : (conflict ? 'Penalizes valid student phrasing ≠ teacher' : 'Active dense O(T) signal even at p = 0'), cls: leak || conflict ? 'coral' : 'mint', tag: leak ? 'RLSD warn' : (conflict ? 'KDRL' : '1/10 RL steps') },
            { text: 'Entropy drops & length inflates over long runs', cls: 'amber', tag: 'mode-seek' }
          ],
          foot: leak
            ? 'Under privileged self-teachers (OPSD), conditional mutual information noise I(Y_t; R | X, Y_<t) causes students to hallucinate "as shown in the reference solution."'
            : 'Reverse-KL OPD matches RL in 1/10–1/7 steps (Thinking Machines Lab, Qwen3), but pure mode-seeking hurts downstream RL unless interpolated or routed.'
        };
      }
    },
    srpo: {
      label: 'Sample Routing (SRPO)',
      short: 'SRPO Routing',
      color: '#e69100',
      soft: '#fef3c7',
      formula: 'PASS rollouts → GRPO (objective verifier)  |  FAIL rollouts → Self-Distillation (dense recovery) — zero mix hyperparams.',
      studentPdf: function (x) { return gauss(x, 0.52, 0.08, 0.80) + gauss(x, 0.80, 0.06, 0.44); },
      signCtrl: 'PASS: Verifier · FAIL: Teacher',
      magCtrl: 'Normalized by active tokens',
      zeroPass: true,
      diagnose: function (scen) {
        const leak = scen === 'leak';
        return {
          badge: scen === 'novel' ? 'NOVEL PATH PROTECTED' : (scen === 'cliff' ? 'ROUTED TO TEACHER' : 'FAIL-SIDE LEAK RISK'),
          headCls: leak ? 'warn' : 'ok',
          rows: [
            { text: scen === 'novel' ? 'Correct novel trace routed to GRPO (no imitation!)' : 'Failed trace routed to dense teacher recovery', cls: 'mint', tag: scen === 'novel' ? 'PASS→GRPO' : 'FAIL→OPD' },
            { text: 'Zero manual mixing / annealing weight α', cls: 'blue', tag: 'auto-shift' },
            { text: leak ? 'Failed trace still exposes privileged direction' : 'Smoothly shifts OPD → RL as pass rate rises', cls: leak ? 'coral' : 'mint', tag: leak ? 'residual' : 'curriculum' }
          ],
          foot: leak
            ? 'SRPO cures SDPO diversity collapse on correct rollouts, yet inside failed trajectories every token direction still comes from the privileged self-teacher.'
            : 'Routing stops forcing correct rollouts to imitate another correct solution—preserving multiple valid modes while keeping dense supervision on failures.'
        };
      }
    },
    decouple: {
      label: 'Decoupled (RLSD / OPDVR)',
      short: 'RLSD / OPDVR',
      color: '#059669',
      soft: '#d1fae5',
      formula: 'ψ_t = A · w_t  (w_t ≥ 0): objective verifier locks every token sign; teacher only modulates credit magnitude.',
      studentPdf: function (x) { return gauss(x, 0.22, 0.065, 0.45) + gauss(x, 0.52, 0.075, 0.85) + gauss(x, 0.80, 0.06, 0.46); },
      signCtrl: 'Verifier advantage A ONLY',
      magCtrl: 'Teacher non-negative w_t ≥ 0',
      zeroPass: false,
      diagnose: function (scen) {
        const cliff = scen === 'cliff';
        return {
          badge: cliff ? 'SILENT AT A = 0' : 'LEAKAGE BLOCKED',
          headCls: cliff ? 'fail' : 'ok',
          rows: [
            { text: 'w_t ≥ 0 can NEVER flip verifier sign A', cls: 'mint', tag: 'leak-free' },
            { text: cliff ? 'All-wrong group → A = 0 → ψ_t = 0!' : 'Novel correct paths never penalized by teacher', cls: cliff ? 'coral' : 'mint', tag: cliff ? 'zero grad' : 'conflict=0' },
            { text: 'OPDVR ReLU gates ~50% conflicting tokens', cls: 'blue', tag: 'hyperparam-free' }
          ],
          foot: cliff
            ? 'The exact structural trade-off: locking sign strictly to verifier A blocks privileged leakage completely, but falls silent whenever all rollouts fail (A = 0).'
            : 'By letting the teacher scale credit magnitude without flipping sign, RLSD & OPDVR block privileged shortcut imitation and stay stable over long RL runs.'
        };
      }
    }
  };

  const SCENARIOS = [
    { key: 'novel', name: 'Solvable Novel Path (Student Correct ≠ Teacher, p = 0.40)' },
    { key: 'cliff', name: 'Zero-Pass-Rate Cliff (All Rollouts Fail, p = 0.00)' },
    { key: 'leak',  name: 'Privileged Self-Teacher Leakage Risk (Hidden Answer c)' }
  ];

  let activeMode = 'decouple';
  let scenIdx = 0;

  const tabs = root.querySelectorAll('.fig-tab[data-opd]');
  const scenBtns = root.querySelectorAll('.fig-tab[data-scen]');
  const scenLabel = document.getElementById('opd-scenario-label');
  const prevBtn = document.getElementById('opd-prev');
  const nextBtn = document.getElementById('opd-next');
  const distSvg = document.getElementById('opd-dist-svg');
  const flowSvg = document.getElementById('opd-flow-svg');
  const traceHead = document.getElementById('opd-trace-head');
  const traceBody = document.getElementById('opd-trace-body');
  const traceFoot = document.getElementById('opd-trace-foot');
  const formulaNote = document.getElementById('opd-formula-note');

  function renderDist() {
    const W = 280, H = 180, padL = 24, padR = 14, padT = 18, padB = 30;
    const pw = W - padL - padR, ph = H - padT - padB;
    const xOf = x => padL + x * pw;
    const yOf = v => padT + (1 - v) * ph;

    let tPath = '', sPath = '', sArea = '';
    for (let i = 0; i <= 70; i++) {
      const x = i / 70;
      const px = xOf(x).toFixed(1);
      const ty = yOf(teacherPdf(x)).toFixed(1);
      const sy = yOf(MODES[activeMode].studentPdf(x)).toFixed(1);
      tPath += (i === 0 ? 'M' : 'L') + px + ',' + ty;
      sPath += (i === 0 ? 'M' : 'L') + px + ',' + sy;
      sArea += (i === 0 ? `M${px},${(padT + ph).toFixed(1)} L${px},${sy}` : ` L${px},${sy}`);
    }
    sArea += ` L${xOf(1).toFixed(1)},${(padT + ph).toFixed(1)} Z`;

    const col = MODES[activeMode].color;
    const soft = MODES[activeMode].soft;

    distSvg.innerHTML = `
      <defs>
        <pattern id="opdDots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.65" fill="#d6d3d1"/>
        </pattern>
      </defs>
      <rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="url(#opdDots)" stroke="#e6e3df" stroke-width="1"/>
      <path d="${sArea}" fill="${soft}" opacity="0.65"/>
      <path d="${tPath}" fill="none" stroke="#111" stroke-width="1.4" stroke-dasharray="4 3"/>
      <path d="${sPath}" fill="none" stroke="${col}" stroke-width="2.4"/>
      <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <text x="${padL + 6}" y="${padT + 12}" font-family="IBM Plex Mono, monospace" font-size="8.2" fill="#111">--- Teacher π_T (3 modes)</text>
      <text x="${padL + 6}" y="${padT + 23}" font-family="IBM Plex Mono, monospace" font-size="8.2" font-weight="600" fill="${col}">─── Student π_θ fit</text>
      <text x="${xOf(0.5)}" y="${H - 6}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#111">Reasoning mode space (a_t | h_t)</text>
    `;
  }

  function renderFlow() {
    const m = MODES[activeMode];
    const scen = SCENARIOS[scenIdx].key;
    const cliffDead = (scen === 'cliff' && !m.zeroPass);
    const col = cliffDead ? '#dc2626' : m.color;
    const soft = cliffDead ? '#fee2e2' : m.soft;

    const nodes = [
      { title: 'Sign Controller', val: m.signCtrl, y: 36, c: col, s: soft },
      { title: 'Magnitude Weight', val: m.magCtrl, y: 90, c: m.color, s: m.soft },
      { title: 'At p_θ(x) = 0', val: m.zeroPass ? 'ACTIVE (O(T) dense)' : 'SILENT (A = 0 → 0)', y: 144, c: m.zeroPass ? '#059669' : '#dc2626', s: m.zeroPass ? '#d1fae5' : '#fee2e2' }
    ];

    let paths = '', boxes = '';
    nodes.forEach(n => {
      paths += `<path d="M 86 90 C 118 90, 118 ${n.y}, 144 ${n.y}" fill="none" stroke="${n.s}" stroke-width="7"/>`;
      paths += `<path d="M 86 90 C 118 90, 118 ${n.y}, 144 ${n.y}" fill="none" stroke="${n.c}" stroke-width="1.9"/>`;
      boxes += `
        <rect x="144" y="${n.y - 16}" width="194" height="32" fill="${n.s}" stroke="#000" stroke-width="0.95"/>
        <text x="153" y="${n.y - 3}" font-family="IBM Plex Mono, monospace" font-size="8.2" fill="#5c5a57">${n.title}</text>
        <text x="153" y="${n.y + 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" font-weight="600" fill="#000">${n.val}</text>
      `;
    });

    flowSvg.innerHTML = `
      ${paths}
      <rect x="4" y="68" width="82" height="44" fill="#fff" stroke="#000" stroke-width="1.1"/>
      <text x="45" y="87" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.2" font-weight="600" fill="#000">ψ_t</text>
      <text x="45" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="7.8" fill="#5c5a57">on h_t ~ π_θ</text>
      ${boxes}
    `;
  }

  function renderInspector() {
    const m = MODES[activeMode];
    const scen = SCENARIOS[scenIdx].key;
    const info = m.diagnose(scen);
    traceHead.className = 'trace-card-head ' + info.headCls;
    traceHead.innerHTML = `<span>${m.short}</span><span>${info.badge}</span>`;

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
    tabs.forEach(t => t.setAttribute('aria-pressed', t.dataset.opd === activeMode ? 'true' : 'false'));
    scenBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.scen === SCENARIOS[scenIdx].key ? 'true' : 'false'));
    scenLabel.textContent = `Scenario ${scenIdx + 1} of ${SCENARIOS.length}: ${SCENARIOS[scenIdx].name}`;
    renderDist();
    renderFlow();
    renderInspector();
  }

  tabs.forEach(t => t.addEventListener('click', () => { activeMode = t.dataset.opd; updateAll(); }));
  scenBtns.forEach(b => b.addEventListener('click', () => {
    const idx = SCENARIOS.findIndex(s => s.key === b.dataset.scen);
    if (idx >= 0) { scenIdx = idx; updateAll(); }
  }));
  prevBtn.addEventListener('click', () => { scenIdx = (scenIdx - 1 + SCENARIOS.length) % SCENARIOS.length; updateAll(); });
  nextBtn.addEventListener('click', () => { scenIdx = (scenIdx + 1) % SCENARIOS.length; updateAll(); });

  updateAll();
})();
