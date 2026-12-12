/* ==========================================================================
   Interactive Asynchronous Off-Policy Drift & Remediation Explorer
   (Part III: /blog/async-rl-systems/) — sophielwang.com/cues style
   ========================================================================== */

(function () {
  const root = document.getElementById('async-explorer');
  if (!root) return;

  const REMEDIES = {
    vanilla: {
      label: 'Vanilla Async GRPO',
      color: '#dc2626',
      soft: '#fee2e2',
      formula: 'No off-policy correction (assumes μ = π_k): ignores both staleness d and FP8/MoE engine mismatch.',
      intercepts: { update: true, stale: false, engine: false },
      curve: function (step, d, moe) {
        const pressure = (d * 0.14) + (moe ? 1.15 : 0.08);
        if (pressure < 0.2) return 0.72 + 0.18 * (1 - Math.exp(-step / 140));
        const crashAt = Math.max(55, 290 - pressure * 105);
        if (step < crashAt) return 0.55 + 0.22 * (step / crashAt);
        return Math.max(0.03, 0.77 * Math.exp(-(step - crashAt) / 48));
      },
      diagnose: function (d, moe) {
        const sev = d >= 4 || moe;
        return {
          badge: sev ? 'COLLAPSE RISK' : 'SYNC BASELINE',
          headCls: sev ? 'fail' : 'ok',
          rows: [
            { text: `Staleness lag: d = ${d} steps`, cls: d >= 4 ? 'coral' : 'mint', tag: d >= 4 ? 'uncorrected' : 'sync' },
            { text: `Engine: ${moe ? 'FP8 MoE Top-K flips' : 'BF16 Dense aligned'}`, cls: moe ? 'coral' : 'mint', tag: moe ? 'r ≈ 0.90' : 'clean' },
            { text: sev ? 'Tool calls collapse ~90–200 steps' : 'On-policy assumption holds', cls: sev ? 'coral' : 'blue', tag: sev ? 'FlashREINFORCE' : 'stable' }
          ],
          foot: moe
            ? 'Unaligned MoE expert flips collapse multi-turn SWE RL in <90 steps (R3); FP8 rounding alone stalls reward even at d = 0 (MiniMax-M1 / MiniRL).'
            : (d >= 4
              ? `At d = ${d} async lag, FlashREINFORCE observed Qwen2.5-7B GRPO stop calling tools completely around step 200.`
              : 'At d = 0 with matched BF16 dense kernels, μ ≈ π_k holds—at the steep price of synchronous straggler GPU idle bubbles.')
        };
      }
    },
    tis: {
      label: 'Decoupled PPO + TIS',
      color: '#e69100',
      soft: '#fef3c7',
      formula: 'Multiplies clipped update (π_θ/π_k) by capped behavior weight w = min(C, π_k/μ): controls variance, leaves truncation drift.',
      intercepts: { update: true, stale: true, engine: true },
      curve: function (step, d, moe) {
        const pressure = d * 0.055 + (moe ? 0.35 : 0.04);
        const peak = 0.85 - pressure * 0.14;
        const drift = pressure * 0.22 * Math.max(0, (step - 180) / 220);
        return Math.max(0.28, Math.min(0.88, 0.48 + (peak - 0.48) * (1 - Math.exp(-step / 110)) - drift));
      },
      diagnose: function (d, moe) {
        const high = d >= 8 || (moe && d >= 4);
        return {
          badge: high ? 'TRUNCATION DRIFT' : 'LOCAL FIX ACTIVE',
          headCls: 'warn',
          rows: [
            { text: `Capped π_k/μ weight active (d=${d})`, cls: 'amber', tag: 'TIS' },
            { text: 'Residual bias: Ā · E_μ[w(a) z_a] ≠ 0', cls: high ? 'coral' : 'amber', tag: 'Cond. 1 gap' },
            { text: 'Higher-order prefix drift unbounded', cls: d >= 8 ? 'coral' : 'neutral', tag: 'Cond. 2 gap' }
          ],
          foot: 'Decoupled PPO + TIS prevents immediate FP8/async crashes, but capping heavy-tailed ratios quietly reintroduces systematic pull toward stale μ.'
        };
      }
    },
    centering: {
      label: 'Score Centering + TIS',
      color: '#2563eb',
      soft: '#dbeafe',
      formula: 'Replaces w(a) z_a with w(a) z_a − E_μ[w(a) z_a]: zeros out local truncation drift without variance blowup.',
      intercepts: { update: true, stale: true, engine: true },
      curve: function (step, d, moe) {
        const prefixLag = Math.max(0, d - 6) * 0.025 + (moe ? 0.08 : 0.0);
        return Math.min(0.91, Math.max(0.55, 0.50 + (0.41 - prefixLag) * (1 - Math.exp(-step / 105))));
      },
      diagnose: function (d, moe) {
        return {
          badge: d > 10 ? 'PREFIX DRIFT ONLY' : 'LOCALLY UNBIASED',
          headCls: 'distill',
          rows: [
            { text: 'Local truncation drift Ā·E_μ[w z_a] = 0', cls: 'mint', tag: 'exact zero' },
            { text: 'Needs top-k rollout probs from engine', cls: 'blue', tag: 'comm cost' },
            { text: d > 8 ? `High lag d=${d} still shifts prefix h_t` : 'Covariance signal cleanly isolated', cls: d > 8 ? 'amber' : 'mint', tag: d > 8 ? 'Cond. 2' : 'clean' }
          ],
          foot: 'Score Centering eliminates single-step truncation drift exactly while keeping TIS variance bounded—combine with d_max or sequence gating for ultra-long horizons.'
        };
      }
    },
    full: {
      label: 'R3 Routing + FlashREINFORCE',
      color: '#059669',
      soft: '#d1fae5',
      formula: 'Source alignment (FP32 head + R3 Keep Routing + Sampling Mask) + sequence KL trust gate + Score Centering.',
      intercepts: { update: true, stale: true, engine: true },
      curve: function (step, d, moe) {
        const dropRate = Math.min(0.22, d * 0.012);
        return Math.min(0.94, 0.52 + (0.42 - dropRate * 0.15) * (1 - Math.exp(-step / 95)));
      },
      diagnose: function (d, moe) {
        const dropped = Math.min(35, Math.round(d * 2.1 + (moe ? 3 : 0)));
        return {
          badge: 'BOTH CONDS MET',
          headCls: 'ok',
          rows: [
            { text: moe ? 'R3 Keep Routing aligns MoE experts' : 'FP32 head + Sampling Mask synced', cls: 'mint', tag: 'source fix' },
            { text: `Seq trust gate drops ~${dropped}% drifted rollouts`, cls: dropped > 20 ? 'amber' : 'blue', tag: 'Cond. 2' },
            { text: 'Cond. 1 + Cond. 2 simultaneously satisfied', cls: 'mint', tag: 'stable' }
          ],
          foot: 'Closing both Taylor conditions stabilizes multi-turn SWE & tool-use RL at high async throughput; the main trade-off is discarding out-of-trust rollouts when d grows too large.'
        };
      }
    }
  };

  const SCENARIOS = [
    { name: 'Synchronous Dense (d = 0, BF16)', d: 0, moe: false },
    { name: 'Sync FP8 MoE Engine Mismatch (d = 0, MoE)', d: 0, moe: true },
    { name: '8-Step Async Tool-Use Lag (d = 8, MoE)', d: 8, moe: true }
  ];

  let activeRem = 'full';
  let lagD = 8;
  let isMoE = true;
  let scenIdx = 2;

  const tabs = root.querySelectorAll('.fig-tab[data-rem]');
  const engBtns = root.querySelectorAll('.fig-tab[data-eng]');
  const slider = document.getElementById('lag-slider');
  const lagValEl = document.getElementById('lag-value');
  const scenLabel = document.getElementById('async-scenario-label');
  const prevBtn = document.getElementById('async-prev');
  const nextBtn = document.getElementById('async-next');
  const curveSvg = document.getElementById('async-curve-svg');
  const flowSvg = document.getElementById('async-flow-svg');
  const traceHead = document.getElementById('async-trace-head');
  const traceBody = document.getElementById('async-trace-body');
  const traceFoot = document.getElementById('async-trace-foot');
  const formulaNote = document.getElementById('async-formula-note');

  function renderCurve() {
    const W = 280, H = 180, padL = 36, padR = 14, padT = 18, padB = 30;
    const pw = W - padL - padR, ph = H - padT - padB;
    const xOf = s => padL + (s / 400) * pw;
    const yOf = v => padT + (1 - v) * ph;

    function pathFor(key) {
      let d = '';
      for (let s = 0; s <= 400; s += 10) {
        const x = xOf(s).toFixed(1);
        const y = yOf(REMEDIES[key].curve(s, lagD, isMoE)).toFixed(1);
        d += (s === 0 ? 'M' : 'L') + x + ',' + y;
      }
      return d;
    }

    let paths = '';
    ['vanilla', 'tis', 'centering', 'full'].forEach(k => {
      const act = k === activeRem;
      const col = act ? REMEDIES[k].color : '#d6d3d1';
      const sw = act ? 2.5 : 1.15;
      paths += `<path d="${pathFor(k)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
    });

    const endY = yOf(REMEDIES[activeRem].curve(400, lagD, isMoE)).toFixed(1);
    const col = REMEDIES[activeRem].color;

    curveSvg.innerHTML = `
      <defs>
        <pattern id="asyncDots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.65" fill="#d6d3d1"/>
        </pattern>
      </defs>
      <rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="url(#asyncDots)" stroke="#e6e3df" stroke-width="1"/>
      <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      ${paths}
      <circle cx="${xOf(400).toFixed(1)}" cy="${endY}" r="3.6" fill="${col}" stroke="#000" stroke-width="1"/>
      <text x="${padL}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#5c5a57">0</text>
      <text x="${xOf(200) - 9}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#5c5a57">200</text>
      <text x="${padL + pw - 18}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="8.8" fill="#5c5a57">400</text>
      <text x="${xOf(200)}" y="${H - 1}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.3" fill="#111">RL training step</text>
      <text x="11" y="${padT + ph / 2}" text-anchor="middle" transform="rotate(-90 11 ${padT + ph / 2})" font-family="IBM Plex Mono, monospace" font-size="9.3" fill="#111">Task / tool stability</text>
    `;
  }

  function renderFlow() {
    const r = REMEDIES[activeRem];
    const items = [
      { label: 'π_θ / π_k (update)', ok: r.intercepts.update, severity: 'normal', tag: 'PPO/DAPO clip', y: 34 },
      { label: `π_k / π_{k−${lagD}} (lag)`, ok: r.intercepts.stale || lagD === 0, severity: lagD >= 4 ? 'high' : 'low', tag: lagD === 0 ? 'd = 0 (none)' : (r.intercepts.stale ? 'TIS/Center/Gate' : 'UNHANDLED'), y: 90 },
      { label: 'π_{k−d} / μ (engine)', ok: r.intercepts.engine || !isMoE, severity: isMoE ? 'high' : 'low', tag: !isMoE ? 'BF16 aligned' : (r.intercepts.engine ? (activeRem === 'full' ? 'R3 + Centering' : 'TIS / Centering') : 'MoE FLIPS!'), y: 146 }
    ];

    let paths = '', nodes = '';
    items.forEach(it => {
      const col = it.ok ? '#059669' : '#dc2626';
      const soft = it.ok ? '#d1fae5' : '#fee2e2';
      paths += `<path d="M 86 90 C 118 90, 118 ${it.y}, 144 ${it.y}" fill="none" stroke="${soft}" stroke-width="7"/>`;
      paths += `<path d="M 86 90 C 118 90, 118 ${it.y}, 144 ${it.y}" fill="none" stroke="${col}" stroke-width="2"/>`;
      nodes += `
        <rect x="144" y="${it.y - 14}" width="118" height="28" fill="${soft}" stroke="#000" stroke-width="0.95"/>
        <text x="203" y="${it.y + 3.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.7" fill="#000">${it.label}</text>
        <text x="268" y="${it.y + 3.5}" font-family="IBM Plex Mono, monospace" font-size="8.4" font-weight="600" fill="${col}">${it.tag}</text>
      `;
    });

    flowSvg.innerHTML = `
      ${paths}
      <rect x="4" y="68" width="82" height="44" fill="#fff" stroke="#000" stroke-width="1.1"/>
      <text x="45" y="87" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.2" font-weight="600" fill="#000">π_θ / μ</text>
      <text x="45" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#5c5a57">3-factor ratio</text>
      ${nodes}
    `;
  }

  function renderInspector() {
    const r = REMEDIES[activeRem];
    const info = r.diagnose(lagD, isMoE);
    traceHead.className = 'trace-card-head ' + info.headCls;
    traceHead.innerHTML = `<span>${r.label}</span><span>${info.badge}</span>`;

    const chipStyle = {
      amber: 'background:#fef3c7;border:1px solid #e69100;',
      blue:  'background:#dbeafe;border:1px solid #2563eb;',
      coral: 'background:#fee2e2;border:1px solid #dc2626;',
      mint:  'background:#d1fae5;border:1px solid #059669;',
      neutral: 'background:#f7f6f4;border:1px solid #d0ccc8;color:#5c5a57;'
    };

    traceBody.innerHTML = info.rows.map(row => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
        <span style="padding:1px 5px;${chipStyle[row.cls]}">${row.text}</span>
        <span style="font-size:10px;color:#5c5a57;white-space:nowrap;">${row.tag}</span>
      </div>
    `).join('');

    traceFoot.textContent = info.foot;
    formulaNote.textContent = r.formula;
  }

  function updateAll() {
    lagValEl.textContent = lagD + ' steps';
    slider.value = lagD;
    tabs.forEach(t => t.setAttribute('aria-pressed', t.dataset.rem === activeRem ? 'true' : 'false'));
    engBtns.forEach(b => b.setAttribute('aria-pressed', (b.dataset.eng === 'moe') === isMoE ? 'true' : 'false'));
    renderCurve();
    renderFlow();
    renderInspector();
  }

  tabs.forEach(t => t.addEventListener('click', () => { activeRem = t.dataset.rem; updateAll(); }));
  engBtns.forEach(b => b.addEventListener('click', () => { isMoE = (b.dataset.eng === 'moe'); updateAll(); }));
  slider.addEventListener('input', () => {
    lagD = parseInt(slider.value, 10);
    scenLabel.textContent = `Custom config (d = ${lagD}, ${isMoE ? 'FP8 MoE' : 'BF16 Dense'})`;
    updateAll();
  });

  function setScenario(idx) {
    scenIdx = (idx + SCENARIOS.length) % SCENARIOS.length;
    lagD = SCENARIOS[scenIdx].d;
    isMoE = SCENARIOS[scenIdx].moe;
    scenLabel.textContent = `Scenario ${scenIdx + 1} of ${SCENARIOS.length}: ${SCENARIOS[scenIdx].name}`;
    updateAll();
  }

  prevBtn.addEventListener('click', () => setScenario(scenIdx - 1));
  nextBtn.addEventListener('click', () => setScenario(scenIdx + 1));
  setScenario(2);
})();
