/* ==========================================================================
   Interactive Memory, Context-Folding & Harness Escalation Explorer
   (Part II: /blog/agentic-capabilities/) — sophielwang.com/cues style
   ========================================================================== */

(function () {
  const root = document.getElementById('memory-explorer');
  if (!root) return;

  const REGIMES = {
    append: {
      label: 'Full Append (ReAct)',
      short: 'ReAct Append',
      color: '#dc2626',
      soft: '#fee2e2',
      badge: 'CONTEXT BLOAT',
      headCls: 'fail',
      formula: 'Active context ~ O(K · L_obs)  ·  Attention cost grows quadratically with horizon K.',
      curve: function (t) { return Math.min(1.0, (t / 75)); },
      flowNodes: [
        { label: 'Turn o_1..o_t', active: true, col: '#dc2626', soft: '#fee2e2', note: 'all raw logs kept' },
        { label: 'Fixed Summary', active: false, col: '#9ca3af', soft: '#f3f4f6', note: 'unused' },
        { label: 'External Store', active: false, col: '#9ca3af', soft: '#f3f4f6', note: 'unused' }
      ],
      inspect: function (K) {
        const tok = Math.round(K * 3.8);
        const over = tok > 128;
        return {
          badge: over ? 'OVER 128K CLIFF' : 'GROWING FAST',
          headCls: over ? 'fail' : 'warn',
          rows: [
            { text: `Active window: ~${tok}K tokens`, cls: over ? 'coral' : 'amber', tag: 'O(K)' },
            { text: 'Raw tool traces: 100% retained', cls: 'neutral', tag: 'noisy' },
            { text: 'Attention dilution & context rot', cls: over ? 'coral' : 'amber', tag: over ? 'severe' : 'rising' }
          ],
          foot: over
            ? `At ${K} turns (ASearcher scale), appending raw tool stdout blows past typical attention sweet spots and spikes rollout memory.`
            : `At ${K} turns, raw appending still fits in memory, but stale error logs already dilute focus on the current subgoal.`
        };
      }
    },
    memagent: {
      label: 'Overwrite Stream (MemAgent)',
      short: 'MemAgent',
      color: '#7c3aed',
      soft: '#ede9fe',
      badge: 'O(N) LINEAR',
      headCls: 'distill',
      formula: 'Active context = O(1) fixed window  ·  Multi-conv DAPO learns what to overwrite at every chunk.',
      curve: function (t) { return 0.14 + 0.02 * Math.sin(t * 0.4); },
      flowNodes: [
        { label: 'Chunk o_t only', active: true, col: '#7c3aed', soft: '#ede9fe', note: 'read & discard' },
        { label: 'Overwrite Buffer', active: true, col: '#7c3aed', soft: '#ede9fe', note: 'constant 8K cap' },
        { label: 'External Store', active: false, col: '#9ca3af', soft: '#f3f4f6', note: 'none' }
      ],
      inspect: function (K) {
        return {
          badge: 'FLAT 8K WINDOW',
          headCls: 'distill',
          rows: [
            { text: 'Active window: ~8K tokens (constant)', cls: 'blue', tag: 'O(1)' },
            { text: `Total streamed: ~${Math.round(K * 3.8)}K tokens`, cls: 'mint', tag: 'linear' },
            { text: 'Risk: irreversible early discard', cls: 'amber', tag: 'lossy' }
          ],
          foot: 'MemAgent extrapolates 8K → 3.5M tokens with linear cost, but if an early fact is overwritten, the agent cannot retrieve it later.'
        };
      }
    },
    folding: {
      label: 'Branch & Fold (FoldGRPO)',
      short: 'FoldGRPO',
      color: '#2563eb',
      soft: '#dbeafe',
      badge: '10× SMALLER',
      headCls: 'distill',
      formula: 'branch(desc, prompt) isolates subtask  →  return(msg) collapses trace into main thread.',
      curve: function (t) {
        // Sawtooth branch-and-fold profile
        const period = 20;
        const phase = (t % period) / period;
        const base = 0.08 + (t / 120) * 0.16;
        return Math.min(0.65, base + phase * 0.28);
      },
      flowNodes: [
        { label: 'branch() Subtask', active: true, col: '#2563eb', soft: '#dbeafe', note: 'isolated rollout' },
        { label: 'return() Fold', active: true, col: '#059669', soft: '#d1fae5', note: 'concise summary' },
        { label: 'Main Thread', active: true, col: '#111111', soft: '#f7f6f4', note: 'up to 10× leaner' }
      ],
      inspect: function (K) {
        const folds = Math.max(1, Math.floor(K / 18));
        const tok = Math.round(12 + K * 0.36);
        return {
          badge: `${folds} SUBTASKS FOLDED`,
          headCls: 'ok',
          rows: [
            { text: `Active window: ~${tok}K vs ~${Math.round(K * 3.8)}K raw`, cls: 'blue', tag: 'sawtooth' },
            { text: `FoldGRPO process reward on return()`, cls: 'mint', tag: 'learned' },
            { text: 'Risk: premature fold hides trace', cls: 'amber', tag: 'granularity' }
          ],
          foot: 'Each sawtooth drop marks a return(msg) call collapsing messy debugging steps. Beats 327K ReAct on BrowseComp-Plus and SWE-Bench Verified.'
        };
      }
    },
    memalpha: {
      label: 'Structured Store (Mem-α)',
      short: 'Mem-α',
      color: '#059669',
      soft: '#d1fae5',
      badge: '13× HORIZON',
      headCls: 'ok',
      formula: 'RL policy learns read/write/update ops over Core, Episodic, and Semantic memory modules.',
      curve: function (t) { return 0.18 + 0.14 * Math.log1p(t / 15) / Math.log1p(8); },
      flowNodes: [
        { label: 'Memory Ops (RL)', active: true, col: '#059669', soft: '#d1fae5', note: 'store / update' },
        { label: 'Core + Episodic', active: true, col: '#059669', soft: '#d1fae5', note: 'retrieved on cue' },
        { label: 'Semantic DB', active: true, col: '#2563eb', soft: '#dbeafe', note: '400K+ recall' }
      ],
      inspect: function (K) {
        const tok = Math.round(18 + 10 * Math.log1p(K / 12));
        return {
          badge: 'MULTI-STORE RL',
          headCls: 'ok',
          rows: [
            { text: `Active window: ~${tok}K (sub-linear)`, cls: 'mint', tag: 'O(log K)' },
            { text: 'Core / Episodic / Semantic schema', cls: 'blue', tag: 'retrievable' },
            { text: 'Cost: extra memory-tool turns', cls: 'amber', tag: 'overhead' }
          ],
          foot: 'Trained only up to 30K tokens, Mem-α generalizes past 400K by off-loading durable facts into retrievable structured memory.'
        };
      }
    },
    metaharness: {
      label: 'Outer-Loop Code (Meta-Harness)',
      short: 'Meta-Harness',
      color: '#e69100',
      soft: '#fef3c7',
      badge: 'HARNESS SEARCH',
      headCls: 'warn',
      formula: 'Outer coding agent inspects filesystem of prior code + traces to optimize harness code directly.',
      curve: function (t) { return 0.15 + (t / 120) * 0.14; },
      flowNodes: [
        { label: 'Filesystem Logs', active: true, col: '#e69100', soft: '#fef3c7', note: 'grep / cat traces' },
        { label: 'Proposer Agent', active: true, col: '#e69100', soft: '#fef3c7', note: 'edits harness.py' },
        { label: 'Model Weights θ', active: false, col: '#9ca3af', soft: '#f3f4f6', note: 'frozen (for now)' }
      ],
      inspect: function (K) {
        const tok = Math.round(14 + K * 0.25);
        return {
          badge: '4× FEWER TOKENS',
          headCls: 'warn',
          rows: [
            { text: `Trimmed active context: ~${tok}K`, cls: 'amber', tag: 'code-opt' },
            { text: 'Searches full harness source space', cls: 'mint', tag: 'Pareto' },
            { text: 'Open frontier: joint weight+harness RL', cls: 'coral', tag: 'decoupled' }
          ],
          foot: 'Meta-Harness moves one abstraction rung higher—rewriting retrieval & formatting code itself—though weights θ remain fixed during outer search.'
        };
      }
    }
  };

  const SCENARIOS = [
    { name: 'Short Coding Task (15 turns)', K: 15 },
    { name: 'Deep Multi-Hop Search (60 turns)', K: 60 },
    { name: 'Extreme Research Run (100 turns)', K: 100 }
  ];

  let activeKey = 'folding';
  let horizonK = 60;
  let scenIdx = 1;

  const tabs = root.querySelectorAll('.fig-tab');
  const slider = document.getElementById('horizon-slider');
  const kValEl = document.getElementById('horizon-value');
  const scenLabel = document.getElementById('mem-scenario-label');
  const prevBtn = document.getElementById('mem-prev');
  const nextBtn = document.getElementById('mem-next');
  const curveSvg = document.getElementById('mem-curve-svg');
  const flowSvg = document.getElementById('mem-flow-svg');
  const traceHead = document.getElementById('mem-trace-head');
  const traceBody = document.getElementById('mem-trace-body');
  const traceFoot = document.getElementById('mem-trace-foot');
  const formulaNote = document.getElementById('mem-formula-note');

  function renderCurve() {
    const W = 280, H = 180, padL = 36, padR = 14, padT = 18, padB = 30;
    const pw = W - padL - padR, ph = H - padT - padB;
    const xOf = t => padL + (t / 120) * pw;
    const yOf = v => padT + (1 - v) * ph;

    function buildPath(key) {
      let d = '';
      for (let t = 0; t <= 120; t += 2) {
        const x = xOf(t).toFixed(1);
        const y = yOf(REGIMES[key].curve(t)).toFixed(1);
        d += (t === 0 ? 'M' : 'L') + x + ',' + y;
      }
      return d;
    }

    const keys = ['append', 'memagent', 'memalpha', 'metaharness', 'folding'];
    let paths = '';
    keys.forEach(k => {
      const act = k === activeKey;
      const col = act ? REGIMES[k].color : '#d6d3d1';
      const sw = act ? 2.5 : 1.15;
      const dash = (!act && k === 'append') ? '3 3' : '';
      paths += `<path d="${buildPath(k)}" fill="none" stroke="${col}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
    });

    const curX = xOf(horizonK).toFixed(1);
    const curY = yOf(REGIMES[activeKey].curve(horizonK)).toFixed(1);
    const curCol = REGIMES[activeKey].color;
    const cliffY = yOf(0.84).toFixed(1);

    curveSvg.innerHTML = `
      <defs>
        <pattern id="memDots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.65" fill="#d6d3d1"/>
        </pattern>
      </defs>
      <rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="url(#memDots)" stroke="#e6e3df" stroke-width="1"/>
      <line x1="${padL}" y1="${cliffY}" x2="${padL + pw}" y2="${cliffY}" stroke="#dc2626" stroke-width="1" stroke-dasharray="4 3" opacity="0.65"/>
      <text x="${padL + pw - 2}" y="${cliffY - 3}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="8.2" fill="#dc2626">context-rot zone</text>
      <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="#111" stroke-width="1.2"/>
      ${paths}
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + ph}" stroke="${curCol}" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="${curX}" cy="${curY}" r="7" fill="${REGIMES[activeKey].soft}" opacity="0.85"/>
      <circle cx="${curX}" cy="${curY}" r="3.6" fill="${curCol}" stroke="#000" stroke-width="1"/>
      <text x="${padL}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="9" fill="#5c5a57">0</text>
      <text x="${xOf(60) - 6}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="9" fill="#5c5a57">60</text>
      <text x="${padL + pw - 16}" y="${H - 10}" font-family="IBM Plex Mono, monospace" font-size="9" fill="#5c5a57">120</text>
      <text x="${xOf(60)}" y="${H - 1}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#111">Interaction turn K</text>
      <text x="11" y="${padT + ph / 2}" text-anchor="middle" transform="rotate(-90 11 ${padT + ph / 2})" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#111">Active context</text>
    `;
  }

  function renderFlow() {
    const r = REGIMES[activeKey];
    const ys = [34, 90, 146];
    let paths = '', nodes = '';
    r.flowNodes.forEach((n, idx) => {
      const y = ys[idx];
      const stroke = n.active ? n.col : '#e5e5e5';
      const sw = n.active ? 2.2 : 1.2;
      if (n.active) {
        paths += `<path d="M 88 90 C 122 90, 120 ${y}, 148 ${y}" fill="none" stroke="${n.soft}" stroke-width="8"/>`;
      }
      paths += `<path d="M 88 90 C 122 90, 120 ${y}, 148 ${y}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
      nodes += `
        <rect x="148" y="${y - 14}" width="106" height="28" fill="${n.active ? n.soft : '#fff'}" stroke="${n.active ? '#000' : '#c7c4bf'}" stroke-width="1"/>
        <text x="201" y="${y + 3.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.2" fill="${n.active ? '#000' : '#8a8680'}">${n.label}</text>
        <text x="260" y="${y + 3.5}" font-family="IBM Plex Mono, monospace" font-size="8.6" fill="${n.active ? n.col : '#a3a09b'}">${n.note}</text>
      `;
    });

    flowSvg.innerHTML = `
      ${paths}
      <rect x="4" y="70" width="84" height="40" fill="#fff" stroke="#000" stroke-width="1.1"/>
      <text x="46" y="87" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.2" font-weight="500" fill="#000">Turn ${horizonK}</text>
      <text x="46" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.2" fill="#5c5a57">obs o_t stream</text>
      ${nodes}
    `;
  }

  function renderTrace() {
    const r = REGIMES[activeKey];
    const info = r.inspect(horizonK);
    traceHead.className = 'trace-card-head ' + info.headCls;
    traceHead.innerHTML = `<span>${r.short}</span><span>${info.badge}</span>`;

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
    kValEl.textContent = horizonK + ' turns';
    slider.value = horizonK;
    tabs.forEach(t => t.setAttribute('aria-pressed', t.dataset.regime === activeKey ? 'true' : 'false'));
    renderCurve();
    renderFlow();
    renderTrace();
  }

  tabs.forEach(t => t.addEventListener('click', () => { activeKey = t.dataset.regime; updateAll(); }));
  slider.addEventListener('input', () => {
    horizonK = parseInt(slider.value, 10);
    scenLabel.textContent = `Custom horizon (${horizonK} turns)`;
    updateAll();
  });

  function setScenario(idx) {
    scenIdx = (idx + SCENARIOS.length) % SCENARIOS.length;
    horizonK = SCENARIOS[scenIdx].K;
    scenLabel.textContent = `Scenario ${scenIdx + 1} of ${SCENARIOS.length}: ${SCENARIOS[scenIdx].name}`;
    updateAll();
  }

  prevBtn.addEventListener('click', () => setScenario(scenIdx - 1));
  nextBtn.addEventListener('click', () => setScenario(scenIdx + 1));
  setScenario(1);
})();
