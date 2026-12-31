// Public simulation tables and client-side comparisons. Source blobs are listed below.
const ink = '#13283a', teal = '#157568', rust = '#b74e28', muted = '#476171';
const mean = values => values.reduce((sum, x) => sum + x, 0) / values.length;
const pct = (p, n = 3) => (100 * p).toFixed(n) + '%';
const signed = (x, n = 2) => (x > 0 ? '+' : '') + x.toFixed(n);
const closest = (xs, v) => xs.reduce((best, x, i) =>
  Math.abs(x - v) < Math.abs(xs[best] - v) ? i : best, 0);

const panelStyle = `
.pe-lab { container-type:inline-size; --pe-muted:#476171; font-variant-numeric:tabular-nums; color:#13283a; min-width:0 }
.pe-lab .pe-bar {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
.pe-lab .controls {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pe-lab .controls button {min-height:42px;font-size:13px;line-height:1.35;cursor:pointer;white-space:normal}
.pe-lab .pe-share-status {font-size:12px;color:var(--pe-muted);min-width:10ch}
.pe-lab .pe-note {font-size:12px;color:var(--pe-muted);line-height:1.55;margin:18px 0 5px}
.pe-lab .pe-chart {display:block;width:100%;max-width:100%;height:auto;cursor:crosshair;touch-action:pan-y;user-select:none;overflow:visible}
.pe-lab .pe-values {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(128px,100%),1fr));gap:14px;padding:15px 0;border-block:1px solid #cddbd4;margin:14px 0}
.pe-lab .pe-values span {display:flex;align-items:center;gap:8px;line-height:1.3;font-size:13px;color:var(--pe-muted)}
.pe-lab .pe-values strong {display:block;margin-top:5px;font-size:clamp(21px,3vw,28px);line-height:1.15;letter-spacing:-.025em;font-weight:600}
.pe-lab .pe-values i {display:inline-block;flex:none;width:15px;border-top:3px solid}
.pe-lab .pe-scrub {margin-top:8px;display:grid;grid-template-columns:auto 1fr auto;gap:18px;align-items:center;font-size:14px;font-weight:600}
.pe-lab .pe-scrub output {color:#105a50;text-align:right;white-space:nowrap}
.pe-lab .pe-scrub input[type=range] {width:100%;min-width:0;height:36px;cursor:pointer;accent-color:#157568;margin:0}
.pe-lab .readout {margin:0;font-size:15px;line-height:1.65}
.pe-lab details {color:var(--pe-muted);font-size:13px;line-height:1.6;margin-top:14px}
.pe-lab summary {cursor:pointer;font-weight:600;text-decoration:underline;text-underline-offset:3px;padding:5px 0}
.pe-lab details p {margin:4px 0 0}
@container (max-width:460px) {
  .pe-lab .pe-values:has(div:nth-child(3)) {grid-template-columns:repeat(3,1fr);gap:6px}
  .pe-lab .pe-values:has(div:nth-child(3)) strong {font-size:clamp(16px,5.4cqw,21px)}
  .pe-lab .pe-values:has(div:nth-child(3)) span {font-size:12px;gap:5px}
  .pe-lab .pe-values:has(div:nth-child(3)) i {display:none}
  .pe-lab .pe-bar .controls {width:100%}
  .pe-lab .pe-bar .controls button {flex:1 1 0;min-width:0}
}
@container (max-width:580px) {
  .pe-lab .pe-scrub {grid-template-columns:auto 1fr;gap:0 8px;font-size:13px}
  .pe-lab .pe-scrub input[type=range] {grid-column:1/-1;grid-row:2}
  .pe-lab .controls button {font-size:12px;padding:8px 10px}
}
`;

// Common chart geometry. The range control exposes every point to keyboard users.
function mount(el, cfg) {
  let mode = 0, pos = cfg.start;
  const n = cfg.x.length, id = 'pe-' + cfg.id;
  const buttons = labels => labels.map(label => '<button type="button">' + label + '</button>').join('');
  el.innerHTML = `<div class="pe-lab">
    <style>${panelStyle}</style>
    <div class="pe-bar">
      <div class="controls pe-modes" role="group" aria-label="${cfg.group}">${buttons(cfg.modes)}</div>
      ${cfg.jumps ? `<div class="controls pe-jumps" role="group" aria-label="Jump to a setting">${buttons(cfg.jumps.map(j => j[0]))}</div>` : ''}
      <div class="controls pe-share"><button type="button" class="pe-share-button">Copy share link ↗</button><span class="pe-share-status" role="status" aria-live="polite"></span></div>
    </div>
    <p class="pe-note">${cfg.title}</p>
    <svg class="pe-chart plot" role="img" aria-label="${cfg.title}"></svg>
    <div class="pe-scrub"><label for="${id}">${cfg.label}</label>
      <input id="${id}" type="range" min="0" max="${n - 1}" step="1" value="${pos}">
      <output for="${id}"></output></div>
    <div class="pe-values"></div>
    <p class="readout" aria-live="polite" aria-atomic="true"></p>
    <details><summary>How to read this comparison</summary><p>${cfg.help}</p></details>
  </div>`;
  const root = el.querySelector('.pe-lab'), get = selector => root.querySelector(selector);
  const plot = get('.pe-chart'), input = get('input'), modes = root.querySelectorAll('.pe-modes button');
  const shareButton = get('.pe-share-button'), shareStatus = get('.pe-share-status');
  const saved = new URLSearchParams(location.hash.slice(1)).get('after-the-click');
  if (saved) {
    const [savedMode, savedPos] = saved.split(',').map(Number);
    if (Number.isInteger(savedMode) && savedMode >= 0 && savedMode < cfg.modes.length) mode = savedMode;
    if (Number.isInteger(savedPos) && savedPos >= 0 && savedPos < n) pos = savedPos;
  }
  let toPos, previousWidth = 0;

  function draw(result) {
    const { lines, ticks, formatTick, dots, meanLine } = result;
    const w = Math.max(plot.clientWidth, 225), h = w < 380 ? 212 : 242;
    const left = 39, right = w - 16, top = 13, bottom = h - 29;
    const min = ticks[0], max = ticks.at(-1), xMin = cfg.x[0], xMax = cfg.x.at(-1);
    const x = v => left + (right - left) * (v - xMin) / (xMax - xMin);
    const y = v => bottom - (bottom - top) * (v - min) / (max - min);
    const xx = x(cfg.x[pos]);
    toPos = clientX => {
      const r = plot.getBoundingClientRect();
      const u = ((clientX - r.left) / r.width * w - left) / (right - left);
      return closest(cfg.x, xMin + u * (xMax - xMin));
    };
    const rule = (x1, y1, x2, y2, color, dash = '') =>
      `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${color}" stroke-dasharray="${dash || 'none'}"/>`;
    const text = (a, b, t, anchor = 'middle') =>
      `<text x="${a}" y="${b}" font-size="11.5" fill="${muted}" text-anchor="${anchor}">${t}</text>`;
    let out = ticks.map(t =>
      rule(left, y(t), right, y(t), t === 0 ? '#869c98' : '#d7e1dd') +
      text(left - 7, y(t) + 4, formatTick(t), 'end')).join('');
    const xTicks = w < 420 ? cfg.small : cfg.ticks;
    out += xTicks.map(t => text(x(t), bottom + 21, t)).join('');
    out += rule(xx, top, xx, bottom, '#75918a', '3 3');
    if (meanLine !== undefined) out += rule(left, y(meanLine), right, y(meanLine), ink, '5 4');
    lines.forEach(({ values, color, dashed }) => {
      if (dots) {
        out += values.map((v, i) =>
          `<circle cx="${x(cfg.x[i])}" cy="${y(v)}" r="${w < 420 ? 2.35 : 3.35}" fill="${color}" opacity=".8"/>`).join('');
      } else {
        const points = values.map((v, i) => x(cfg.x[i]).toFixed(2) + ',' + y(v).toFixed(2)).join(' ');
        out += `<polyline points="${points}" stroke="${color}" stroke-width="2.6" stroke-dasharray="${dashed ? '7 4' : 'none'}" fill="none" stroke-linejoin="round"/>`;
      }
    });
    for (const {values,color,dashed} of lines) {
      const yy = y(values[pos]);
      out += dashed
        ? `<rect x="${xx-4.5}" y="${yy-4.5}" width="9" height="9" fill="${color}" stroke="white" stroke-width="1.5"/>`
        : `<circle cx="${xx}" cy="${yy}" r="5.3" fill="${color}" stroke="white" stroke-width="1.7"/>`;
    }
    plot.setAttribute('viewBox', `0 0 ${w} ${h}`);
    plot.setAttribute('aria-label', cfg.title + '. ' + result.alt);
    plot.innerHTML = out;
  }
  function update() {
    const result = cfg.run(mode, pos);
    modes.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === mode)));
    input.value = pos;
    input.setAttribute('aria-valuetext', result.cursor);
    get('output').value = result.cursor;
    get('.pe-values').innerHTML = result.values.map(([label,value,color,dashed]) =>
      `<div><span>${color ? `<i style="border-color:${color};border-top-style:${dashed ? 'dashed' : 'solid'}"></i>` : ''}${label}</span><strong>${value}</strong></div>`).join('');
    get('.readout').textContent = result.note;
    draw(result);
  }
  const move = i => { if (pos !== i) { pos = i; update(); } };
  shareButton.addEventListener('click', () => {
    const url = new URL(location.href);
    const params = new URLSearchParams(url.hash.slice(1));
    params.set('after-the-click', mode + ',' + pos);
    url.hash = params.toString();
    history.replaceState(null, '', url);
    const done = () => {
      shareStatus.textContent = 'Link copied';
      setTimeout(() => shareStatus.textContent = '', 1800);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url.href).then(done, () => shareStatus.textContent = 'Copy from address bar');
    else shareStatus.textContent = 'Copy from address bar';
  });
  input.addEventListener('input', () => move(input.valueAsNumber));
  modes.forEach((btn, i) => btn.addEventListener('click', () => { mode = i; update(); }));
  root.querySelectorAll('.pe-jumps button').forEach((btn, i) =>
    btn.addEventListener('click', () => move(cfg.jumps[i][1])));
  plot.addEventListener('pointerdown', e => {if (e.isPrimary) { plot.setPointerCapture(e.pointerId); move(toPos(e.clientX)); }});
  plot.addEventListener('pointermove', e => {if (plot.hasPointerCapture(e.pointerId)) move(toPos(e.clientX));});
  update();
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width !== previousWidth) {
      previousWidth = entry.contentRect.width;
      draw(cfg.run(mode, pos));
    }
  }).observe(root);
}

// Exact logical-class summation for independent spins with hidden detector labels.
// Each column of the Steane parity-check matrix is a distinct nonzero 3-bit vector.
function blindFailure(p) {
  const masses = Array.from({length:8}, () => [0,0]);
  for (let bits = 0; bits < 128; bits++) {
    let syndrome = 0, weight = 0;
    for (let j = 0; j < 7; j++) {
      if (bits & (1 << j)) { syndrome ^= j + 1; weight++; }
    }
    masses[syndrome][weight % 2] += p ** weight * (1-p) ** (7-weight);
  }
  return masses.reduce((total,[even,odd]) => total + Math.min(even,odd), 0);
}

function clickLab(el) {
  const x = cuts.map(r => r[0]), spin = cuts.map(r => r[1]), flagged = cuts.map(r => r[2]);
  const blind = spin.map(blindFailure);
  const best = values => values.indexOf(Math.min(...values));
  mount(el, {
    id:'detector', start:best(flagged), x, group:'Information available to the decoder',
    modes:['Labels visible','Labels hidden'], jumps:[['Spin minimum',best(spin)],['Flagged minimum',best(flagged)]],
    label:'Time cut κτ', title:'Error probability (%) by dimensionless time cut. Lower is better.',
    ticks:[-8,-6,-4,-2,0,2,4,6,8,10,12], small:[-8,-4,0,4,8,12],
    help:'Both curves use the default cavity simulation with independent spins. The hidden-label curve is recalculated here from the physical Z probability. For each Steane syndrome the decoder loses the smaller total probability of the even and odd error classes. All 128 patterns are included. The two shortcut buttons always refer to the same cuts.',
    run(mode,i) {
      const logical = mode ? blind : flagged;
      const note = `At κτ = ${x[i].toFixed(1)}, the click labels reduce logical failure by ${(100*(blind[i]-flagged[i])).toFixed(3)} percentage points. With labels ${mode ? 'hidden' : 'visible'}, the best cut on this grid is ${x[best(logical)].toFixed(1)}.`;
      return {
        cursor:x[i].toFixed(1), ticks:[1.5,2,2.5,3,3.5,4,4.5], formatTick:String,
        lines:[{values:spin.map(p=>100*p),color:rust,dashed:true},{values:logical.map(p=>100*p),color:teal}],
        alt:note,note,
        values:[['Physical Z',pct(spin[i]),rust,true],[mode?'Steane · hidden':'Steane · visible',pct(logical[i]),teal]]
      };
    }
  });
}

// chen-Quantum/after-the-click/default_sweep.csv, blob 323f31dc41a21d36ad0b996d062f33528172f4af
// dimensionless time cut, physical Z probability, Steane failure probability
const cuts = [
  [-8,0.0412397289,0.0276044492],
  [-7.9,0.0412389653,0.0276032871],
  [-7.8,0.0412380472,0.0276018899],
  [-7.7,0.0412369463,0.0276002146],
  [-7.6,0.04123563,0.0275982115],
  [-7.5,0.0412340605,0.0275958232],
  [-7.4,0.0412321945,0.0275929836],
  [-7.3,0.041229982,0.0275896169],
  [-7.2,0.0412273663,0.0275856368],
  [-7.1,0.0412242826,0.0275809449],
  [-7,0.0412206579,0.0275754299],
  [-6.9,0.0412164092,0.027568966],
  [-6.8,0.0412114439,0.0275614121],
  [-6.7,0.0412056581,0.0275526105],
  [-6.6,0.0411989359,0.0275423854],
  [-6.5,0.0411911493,0.0275305422],
  [-6.4,0.0411821567,0.0275168662],
  [-6.3,0.0411718029,0.027501122],
  [-6.2,0.0411599185,0.0274830528],
  [-6.1,0.0411463194,0.02746238],
  [-6,0.0411308074,0.0274387981],
  [-5.9,0.0411131696,0.0274119247],
  [-5.8,0.0410931795,0.0273814127],
  [-5.7,0.0410705981,0.0273469149],
  [-5.6,0.0410451747,0.0273080448],
  [-5.5,0.0410166492,0.0272643951],
  [-5.4,0.0409847549,0.0272155454],
  [-5.3,0.0409492211,0.0271610669],
  [-5.2,0.0409097775,0.0271005277],
  [-5.1,0.0408661589,0.0270334986],
  [-5,0.0408181111,0.0269595606],
  [-4.9,0.0407653974,0.0268783131],
  [-4.8,0.040707807,0.0267893968],
  [-4.7,0.0406451638,0.0266924905],
  [-4.6,0.0405773367,0.0265873326],
  [-4.5,0.0405042521,0.0264737355],
  [-4.4,0.0404259064,0.0263516028],
  [-4.3,0.0403423814,0.0262209497],
  [-4.2,0.0402538604,0.0260819238],
  [-4.1,0.0401606466,0.0259316109],
  [-4,0.0400631826,0.0257684651],
  [-3.9,0.0399620718,0.025590663],
  [-3.8,0.0398581018,0.0254024],
  [-3.7,0.0397522691,0.0252039852],
  [-3.6,0.0396458055,0.0249960348],
  [-3.5,0.0395402056,0.0247792534],
  [-3.4,0.0394372564,0.0245545467],
  [-3.3,0.0393390669,0.0243230363],
  [-3.2,0.0392480985,0.0240860725],
  [-3.1,0.0391671955,0.0238452459],
  [-3,0.0390996138,0.023602396],
  [-2.9,0.0390490468,0.0233596167],
  [-2.8,0.0390196456,0.0231192561],
  [-2.7,0.0390160273,0.0228838593],
  [-2.6,0.0390432653,0.0226556241],
  [-2.5,0.0391068398,0.022436314],
  [-2.4,0.0392125167,0.0222299129],
  [-2.3,0.0393660712,0.0220392061],
  [-2.2,0.0395726682,0.0218667094],
  [-2.1,0.0398354043,0.0217139664],
  [-2,0.0401516702,0.021580051],
  [-1.9,0.0405039312,0.0214578676],
  [-1.8,0.0408417485,0.0213272448],
  [-1.7,0.0410851966,0.0211578147],
  [-1.6,0.0412051096,0.0209427517],
  [-1.5,0.041241877,0.0207039666],
  [-1.4,0.0412351946,0.0204618813],
  [-1.3,0.0412060514,0.0202286455],
  [-1.2,0.041164873,0.020011951],
  [-1.1,0.0411173073,0.0198174139],
  [-1,0.0410667842,0.0196497859],
  [-0.9,0.0410156167,0.0195135747],
  [-0.8,0.0409654986,0.0193805643],
  [-0.7,0.040917743,0.0192721997],
  [-0.6,0.0408734016,0.0191964685],
  [-0.5,0.0408333265,0.0191562335],
  [-0.4,0.0407982036,0.0191540938],
  [-0.3,0.0407685703,0.0191925597],
  [-0.2,0.0407448262,0.0192740282],
  [-0.1,0.0407272398,0.019400823],
  [0,0.0407159538,0.0195751972],
  [0.1,0.0407109898,0.0197993328],
  [0.2,0.0407122544,0.0200753369],
  [0.3,0.040719545,0.0204052323],
  [0.4,0.0407325572,0.0207909422],
  [0.5,0.0407508929,0.0212342669],
  [0.6,0.0407740695,0.0217368526],
  [0.7,0.0408015293,0.0222936038],
  [0.8,0.0408326504,0.0227604217],
  [0.9,0.040866757,0.0231824497],
  [1,0.0409031306,0.0236360492],
  [1.1,0.0409410211,0.0241203038],
  [1.2,0.0409796575,0.0246210804],
  [1.3,0.0410182589,0.0251404518],
  [1.4,0.0410560446,0.0255208048],
  [1.5,0.041092244,0.0257850415],
  [1.6,0.0411261056,0.0259903505],
  [1.7,0.041156906,0.0261658131],
  [1.8,0.041183957,0.0263325132],
  [1.9,0.0412066135,0.0264983506],
  [2,0.0412242789,0.0266622734],
  [2.1,0.0412364113,0.0268251116],
  [2.2,0.0412425275,0.0269595542],
  [2.3,0.0412422073,0.0270706714],
  [2.4,0.0412350962,0.0271729357],
  [2.5,0.041220908,0.0272658972],
  [2.6,0.0411994262,0.027335016],
  [2.7,0.0411705047,0.0273894165],
  [2.8,0.0411340684,0.0274157322],
  [2.9,0.0410901121,0.0273767053],
  [3,0.0410387002,0.0272989059],
  [3.1,0.0409799646,0.02720978],
  [3.2,0.0409141027,0.0271099193],
  [3.3,0.0408413747,0.026999745],
  [3.4,0.0407621007,0.0268797704],
  [3.5,0.0406766569,0.0267505942],
  [3.6,0.0405854723,0.0266128944],
  [3.7,0.0404890238,0.0264674206],
  [3.8,0.0403878321,0.0263149867],
  [3.9,0.0402824568,0.0261564622],
  [4,0.0401734915,0.0259927644],
  [4.1,0.0400615583,0.0258248492],
  [4.2,0.0399473025,0.0256537028],
  [4.3,0.0398313875,0.0254803326],
  [4.4,0.0397144886,0.0253057583],
  [4.5,0.0395972879,0.0251310035],
  [4.6,0.0394804683,0.024957087],
  [4.7,0.0393647083,0.0247850145],
  [4.8,0.0392506764,0.0246157708],
  [4.9,0.0391390259,0.0244503119],
  [5,0.0390303896,0.0242895583],
  [5.1,0.038925375,0.0241221208],
  [5.2,0.0388245599,0.0239552314],
  [5.3,0.038728488,0.0237921988],
  [5.4,0.038637665,0.0236363375],
  [5.5,0.038552555,0.0234916613],
  [5.6,0.0384735778,0.023358213],
  [5.7,0.0384011057,0.0232365866],
  [5.8,0.038335462,0.0231275185],
  [5.9,0.038276919,0.0230312158],
  [6,0.0382256968,0.0229478112],
  [6.1,0.0381819632,0.0228773634],
  [6.2,0.038145833,0.0228198568],
  [6.3,0.0381173688,0.0227752085],
  [6.4,0.0380965819,0.0227432693],
  [6.5,0.0380834337,0.0227238225],
  [6.6,0.0380778371,0.0227165905],
  [6.7,0.0380796594,0.0227212374],
  [6.8,0.0380887247,0.0227373751],
  [6.9,0.0381048163,0.0227645674],
  [7,0.0381276808,0.0228023328],
  [7.1,0.038157031,0.0228501509],
  [7.2,0.0381925497,0.0229074616],
  [7.3,0.0382338934,0.0229736704],
  [7.4,0.0382806964,0.0230481891],
  [7.5,0.0383325746,0.0231303909],
  [7.6,0.0383891294,0.0232196324],
  [7.7,0.0384499513,0.0233152173],
  [7.8,0.0385146241,0.0234165505],
  [7.9,0.0385827284,0.0235229562],
  [8,0.0386538447,0.0236338192],
  [8.1,0.038727557,0.0237484975],
  [8.2,0.0388034558,0.0238663625],
  [8.3,0.0388811406,0.0239868031],
  [8.4,0.0389602227,0.0241092289],
  [8.5,0.0390403274,0.0242330727],
  [8.6,0.0391210956,0.0243577931],
  [8.7,0.039202186,0.0244828764],
  [8.8,0.0392832762,0.0246078387],
  [8.9,0.0393640637,0.024732227],
  [9,0.0394442672,0.0248556203],
  [9.1,0.0395236267,0.0249776302],
  [9.2,0.039601904,0.0250979015],
  [9.3,0.0396788832,0.0252161124],
  [9.4,0.0397543701,0.0253319737],
  [9.5,0.0398281921,0.025445229],
  [9.6,0.0399001979,0.0255556537],
  [9.7,0.0399702569,0.0256630541],
  [9.8,0.0400382581,0.0257672664],
  [9.9,0.0401041098,0.0258681551],
  [10,0.0401677383,0.0259656122],
  [10.1,0.0402290871,0.0260595552],
  [10.2,0.0402881156,0.0261499256],
  [10.3,0.0403447981,0.0262366872],
  [10.4,0.040399123,0.026319825],
  [10.5,0.0404510909,0.0263993429],
  [10.6,0.0405007143,0.0264752617],
  [10.7,0.0405480159,0.0265476183],
  [10.8,0.0405930277,0.0266164631],
  [10.9,0.0406357898,0.0266818591],
  [11,0.0406763497,0.0267438802],
  [11.1,0.040714761,0.0268026092],
  [11.2,0.0407510825,0.0268581372],
  [11.3,0.0407853773,0.0269105616],
  [11.4,0.0408177123,0.0269599853],
  [11.5,0.0408481569,0.0270065153],
  [11.6,0.0408767828,0.0270502616],
  [11.7,0.040903663,0.0270913362],
  [11.8,0.0409288713,0.0271298524],
  [11.9,0.0409524821,0.0271659247],
  [12,0.0409745692,0.0271996666]
];

export const labs = { 'after-the-click': clickLab }
