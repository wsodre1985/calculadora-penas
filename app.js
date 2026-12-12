/* ==========================================================================
   APP CONFIG & STATE MANAGEMENT
   ========================================================================== */

let currentFocus = 'anos'; // 'anos', 'meses', 'dias', or 'multa'
let theme = localStorage.getItem('theme') || 'dark';

// Penalty calculation values
let acumDias = 0;
let acumLog = [];
let opPending = null;
let opBase = 0;
let multaAcum = 0;
let multaOpBase = 0;
let customCount = 0;
let _perAMD = null;

const extraSelected = new Map();

// UI Elements
const displayBoxes = {
  anos: document.getElementById('disp-anos'),
  meses: document.getElementById('disp-meses'),
  dias: document.getElementById('disp-dias'),
  multa: document.getElementById('disp-multa')
};

// Initialize Application Settings
document.addEventListener('DOMContentLoaded', () => {
  // Theme Setup
  setTheme(theme);
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

  // Tab Setup
  initTabs();

  // Virtual Keypad Setup
  initKeypad();

  // Focus Handling
  initFocusHandlers();

  // Criteria (Fractions/Percentages) Setup
  initCriteria();

  // Clock Setup
  initClock();

  // Períodos: semeia um intervalo inicial (preso → solto)
  initPeriodos();

  // Recolhimento domiciliar: semeia um período inicial
  initRecolhimento();

  // Real Keyboard Support
  document.addEventListener('keydown', handlePhysicalKeyboard);
  
  // Set initial focus
  setFoco('anos');
  recalc();
  calcPenaBase();
});

/* ==========================================================================
   THEMING & UTILITIES
   ========================================================================== */

function setTheme(newTheme) {
  document.documentElement.setAttribute('data-theme', newTheme);
  theme = newTheme;
  localStorage.setItem('theme', newTheme);
  
  const sunIcon = document.querySelector('.sun-icon');
  const moonIcon = document.querySelector('.moon-icon');
  const themeText = document.querySelector('.sidebar-footer span');
  
  if (theme === 'dark') {
    sunIcon.style.display = 'block';
    moonIcon.style.display = 'none';
    themeText.textContent = 'Tema Escuro';
  } else {
    sunIcon.style.display = 'none';
    moonIcon.style.display = 'block';
    themeText.textContent = 'Tema Claro';
  }
}

function toggleTheme() {
  setTheme(theme === 'dark' ? 'light' : 'dark');
  showToast(`Tema ${theme === 'dark' ? 'Escuro' : 'Claro'} ativado!`, 'success');
}

function initClock() {
  const clockEl = document.getElementById('time-display');
  const updateClock = () => {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('pt-BR');
  };
  updateClock();
  setInterval(updateClock, 1000);
}

/* ==========================================================================
   TOAST NOTIFICATIONS
   ========================================================================== */

function showToast(message, type = 'success', duration = 3000) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.style.setProperty('--toast-duration', `${duration}ms`);
  
  // Choose icon based on type
  let iconSVG = '';
  if (type === 'success') {
    iconSVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  } else if (type === 'error') {
    iconSVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
  } else {
    iconSVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
  }
  
  toast.innerHTML = `
    <span class="toast-icon">${iconSVG}</span>
    <span class="toast-text">${message}</span>
  `;
  
  container.appendChild(toast);
  
  // Remove toast from DOM after duration
  setTimeout(() => {
    toast.remove();
  }, duration + 300);
}

/* ==========================================================================
   TAB NAVIGATION SYSTEM
   ========================================================================== */

function initTabs() {
  const menuItems = document.querySelectorAll('.menu-item');
  const tabPanes = document.querySelectorAll('.tab-pane');

  menuItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');
      
      // Update menu items active state
      menuItems.forEach(btn => btn.classList.remove('active'));
      item.classList.add('active');

      // Show/Hide Tab Panes
      tabPanes.forEach(pane => {
        if (pane.id === targetTab) {
          pane.classList.add('active');
        } else {
          pane.classList.remove('active');
        }
      });
    });
  });
}

/* ==========================================================================
   LEP ARITHMETIC CONVENTIONS (1 year = 360 days, 1 month = 30 days)
   ========================================================================== */

function toDias(a, m, d) {
  return a * 360 + m * 30 + d;
}

function toAMD(t) {
  t = Math.max(0, Math.floor(t));
  const a = Math.floor(t / 360);
  const r = t - a * 360;
  const m = Math.floor(r / 30);
  const d = r - m * 30;
  return { a, m, d };
}

function fmt(a, m, d) {
  const parts = [];
  if (a) parts.push(a + (a === 1 ? ' ano' : ' anos'));
  if (m) parts.push(m + (m === 1 ? ' mês' : ' meses'));
  if (d) parts.push(d + (d === 1 ? ' dia' : ' dias'));
  return parts.length ? parts.join(', ') : '0 dias';
}

const NUMS = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez',
  'onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove','vinte',
  'vinte e um','vinte e dois','vinte e três','vinte e quatro','vinte e cinco','vinte e seis',
  'vinte e sete','vinte e oito','vinte e nove','trinta'];
const DEZENAS = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
const CENTENAS = ['','cem','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];

function porExtenso(n) {
  n = Math.floor(n);
  if (n <= 30) return NUMS[n];
  if (n < 100) {
    const d = Math.floor(n / 10), u = n % 10;
    return u === 0 ? DEZENAS[d] : DEZENAS[d] + ' e ' + NUMS[u];
  }
  if (n === 100) return 'cem';
  if (n < 200) {
    const r = n - 100;
    return r === 0 ? 'cem' : 'cento e ' + porExtenso(r);
  }
  if (n < 1000) {
    const c = Math.floor(n / 100), r = n % 100;
    return r === 0 ? CENTENAS[c] : CENTENAS[c] + ' e ' + porExtenso(r);
  }
  if (n < 2000) {
    const r = n - 1000;
    return r === 0 ? 'mil' : 'mil' + ligaMilhar(r) + porExtenso(r);
  }
  if (n < 1000000) {
    const m = Math.floor(n / 1000), r = n % 1000;
    return r === 0 ? porExtenso(m) + ' mil' : porExtenso(m) + ' mil' + ligaMilhar(r) + porExtenso(r);
  }
  return n + '';
}

// Depois de "mil", a conjunção "e" só entra quando o resto é menor que cem ou
// centena exata: "mil e quarenta", "mil e duzentos", mas "mil quatrocentos e quarenta".
function ligaMilhar(r) {
  return (r < 100 || r % 100 === 0) ? ' e ' : ' ';
}

function fmtRedacao(a, m, d) {
  const p = [];
  if (a) p.push(String(a).padStart(2, '0') + ' (' + porExtenso(a) + ') ' + (a === 1 ? 'ano' : 'anos'));
  if (m) p.push(String(m).padStart(2, '0') + ' (' + porExtenso(m) + ') ' + (m === 1 ? 'mês' : 'meses'));
  if (d) p.push(String(d).padStart(2, '0') + ' (' + porExtenso(d) + ') ' + (d === 1 ? 'dia' : 'dias'));
  if (!p.length) return '';
  if (p.length === 1) return p[0];
  return p.slice(0, -1).join(', ') + ' e ' + p[p.length - 1];
}

function addD(str, n) {
  const x = new Date(str + 'T12:00:00');
  x.setDate(x.getDate() + n);
  return x;
}

function fmtD(d) {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function sit(da) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  const x = new Date(da); x.setHours(0, 0, 0, 0);
  if (x < h) return 'passado';
  if (x.getTime() === h.getTime()) return 'hoje';
  return 'futuro';
}

/* ==========================================================================
   DISPLAY FOCUS MANAGEMENT & INPUTS
   ========================================================================== */

function initFocusHandlers() {
  const containers = document.querySelectorAll('.display-box');
  containers.forEach(box => {
    box.addEventListener('click', () => {
      // Extract target field from child input ID
      const input = box.querySelector('input');
      const fieldName = input.id.replace('disp-', '');
      setFoco(fieldName);
    });
  });
}

function setFoco(campo) {
  currentFocus = campo;
  
  // Toggle active class on UI elements
  Object.keys(displayBoxes).forEach(key => {
    const boxContainer = displayBoxes[key].closest('.display-box');
    if (key === campo) {
      boxContainer.classList.add('active-field');
    } else {
      boxContainer.classList.remove('active-field');
    }
  });
}

function getDisp(c) {
  return parseInt(document.getElementById('disp-' + c).value) || 0;
}

function setDisp(c, v) {
  document.getElementById('disp-' + c).value = v;
}

function getPena() {
  return { anos: getDisp('anos'), meses: getDisp('meses'), dias: getDisp('dias') };
}

function setPena(a, m, d) {
  setDisp('anos', a);
  setDisp('meses', m);
  setDisp('dias', d);
}

function getMulta() {
  return parseInt(document.getElementById('disp-multa').value) || 0;
}

/* ==========================================================================
   KEYPAD LOGIC (Virtual & Physical)
   ========================================================================== */

function initKeypad() {
  const kp = document.getElementById('keypad');
  kp.innerHTML = ''; // Clear original list if any
  
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, '⌫'];
  keys.forEach(k => {
    const btn = document.createElement('button');
    btn.className = `keypad-btn ${k === '⌫' ? 'backspace' : ''}`;
    btn.innerHTML = k === '⌫' ? `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path>
        <line x1="18" y1="9" x2="12" y2="15"></line>
        <line x1="12" y1="9" x2="18" y2="15"></line>
      </svg>
    ` : k;
    btn.onclick = () => pressKey(k === '⌫' ? 'del' : String(k));
    kp.appendChild(btn);
  });
}

function pressKey(k) {
  const el = displayBoxes[currentFocus];
  if (!el) return;
  
  if (k === 'del') {
    el.value = Math.floor((parseInt(el.value) || 0) / 10);
  } else {
    const cur = parseInt(el.value) || 0;
    const combinedStr = '' + cur + k;
    
    // Prevent oversized numbers (limit penalty size values or fine digits)
    if (combinedStr.length > 5) return;
    el.value = parseInt(combinedStr) || 0;
  }
  
  el.dispatchEvent(new Event('input'));
  recalc();
}

function handlePhysicalKeyboard(e) {
  // Check if user is inside normal text/number form inputs (not base displays)
  if (e.target.tagName === 'INPUT' && e.target.type !== 'text') return;
  if (e.target.id === 'm-pct' || e.target.id === 'm-num' || e.target.id === 'm-den' || e.target.id === 'm-label') return;

  if (e.key >= '0' && e.key <= '9') {
    pressKey(e.key);
  } else if (e.key === 'Backspace') {
    pressKey('del');
  } else if (e.key === '+') {
    opAcum('+');
  } else if (e.key === '-' || e.key === '−') {
    opAcum('−');
  } else if (e.key === 'Enter' || e.key === '=') {
    opIgual();
  } else if (e.key === 'Escape') {
    clearAll();
  }
}

/* ==========================================================================
   PENALTY MATH OPERATIONS (Accumulator)
   ========================================================================== */

function opAcum(op) {
  const p = getPena();
  const dias = toDias(p.anos, p.meses, p.dias);
  if (!dias) {
    showToast('Informe o valor da pena primeiro!', 'error');
    return;
  }

  const multa = getMulta();

  if (acumLog.length === 0) {
    acumDias = dias;
    multaAcum = multa;
    acumLog.push(fmt(p.anos, p.meses, p.dias));
  } else if (opPending !== null) {
    acumDias += ((opPending === '+') ? 1 : -1) * dias;
    multaAcum += ((opPending === '+') ? 1 : -1) * multa;
    acumLog.push(opPending + ' ' + fmt(p.anos, p.meses, p.dias));
  }

  opPending = op;
  opBase = dias;
  multaOpBase = multa;
  setPena(0, 0, 0);
  displayBoxes.multa.value = 0;
  
  atualizarAcumBar('← Selecione fração ou digite valor e aperte "="');
}

function opIgual() {
  const p = getPena();
  const dias = toDias(p.anos, p.meses, p.dias);
  const multa = getMulta();

  if (opPending !== null) {
    if (!dias) {
      showToast('Digite um valor ou selecione uma fração!', 'error');
      return;
    }
    acumDias += ((opPending === '+') ? 1 : -1) * dias;
    multaAcum += ((opPending === '+') ? 1 : -1) * multa;
    acumLog.push(opPending + ' ' + fmt(p.anos, p.meses, p.dias));
    opPending = null;
    opBase = 0;
    multaOpBase = 0;
  } else {
    if (!dias && acumLog.length === 0) {
      showToast('Informe uma pena base para calcular.', 'error');
      return;
    }
    if (dias) {
      acumDias += dias;
      multaAcum += multa;
      acumLog.push(fmt(p.anos, p.meses, p.dias));
    }
  }

  if (acumDias <= 0) {
    showToast('Resultado zerado ou negativo na operação.', 'error');
    resetAcum();
    return;
  }

  const res = toAMD(acumDias);
  setPena(res.a, res.m, res.d);
  mostrarMultaResult(Math.max(0, Math.round(multaAcum)));
  resetAcum();
  recalc();
  showToast('Operação realizada com sucesso!', 'success');
}

function atualizarAcumBar(hint) {
  const bar = document.getElementById('acum-bar');
  bar.style.visibility = 'visible';
  bar.style.opacity = '1';
  
  const p = toAMD(Math.abs(acumDias));
  document.getElementById('acum-val').textContent = (acumDias < 0 ? '− ' : '') + fmt(p.a, p.m, p.d);
  document.getElementById('acum-ops').textContent = acumLog.join(' ') + (hint ? ' ' + hint : '');
}

function resetAcum() {
  acumDias = 0;
  acumLog = [];
  opPending = null;
  opBase = 0;
  multaAcum = 0;
  multaOpBase = 0;
  const bar = document.getElementById('acum-bar');
  bar.style.visibility = 'hidden';
  bar.style.opacity = '0';
}

// Botão "AC": zera o cálculo atual (pena + multa + acumulador) e recalcula.
// Não mexe nos parâmetros (data/remidos/interrupção) — isso é o "Limpar Tudo".
function acClear() {
  setPena(0, 0, 0);
  displayBoxes.multa.value = 0;
  document.getElementById('multa-res-val').textContent = '0';
  document.getElementById('multa-result').style.display = 'none';
  resetAcum();
  recalc();
  showToast('Cálculo zerado.', 'info');
}

function mostrarMultaResult(val) {
  const sec = document.getElementById('multa-result');
  if (val > 0) {
    document.getElementById('multa-res-val').textContent = val;
    sec.style.display = 'flex';
    displayBoxes.multa.value = val;
  } else {
    sec.style.display = 'none';
    displayBoxes.multa.value = 0;
  }
}

function clearAll() {
  setPena(0, 0, 0);
  resetAcum();
  displayBoxes.multa.value = 0;
  document.getElementById('multa-result').style.display = 'none';
  ['ia', 'im', 'id', 'remidos'].forEach(id => document.getElementById(id).value = 0);
  document.getElementById('inicio').value = '';
  document.getElementById('redacao-txt').textContent = '—';
  
  // Clear custom chips
  const customChips = document.querySelectorAll('.fraction-btn.custom-fraction');
  customChips.forEach(chip => chip.remove());
  extraSelected.clear();
  
  recalc();
  showToast('Campos resetados!', 'info');
}

/* ==========================================================================
   CRITERIA & FRACTIONS SELECTION SYSTEM
   ========================================================================== */

const CRITERIOS = [
  { label: '1/6 (16%)', pct: 1/6 },
  { label: '1/5 (20%)', pct: 1/5 },
  { label: '1/4 (25%)', pct: 1/4 },
  { label: '30%', pct: 0.30 },
  { label: '1/3 (33%)', pct: 1/3 },
  { label: '2/5 (40%)', pct: 2/5 },
  { label: '1/2 (50%)', pct: 1/2 },
  { label: '55%', pct: 0.55, vedado: true },
  { label: '3/5 (60%)', pct: 3/5 },
  { label: '2/3 (67%)', pct: 2/3 },
  { label: '70%', pct: 0.70 },
  { label: '75%', pct: 0.75, vedado: true },
  { label: '80%', pct: 0.80 },
  { label: '85%', pct: 0.85, vedado: true },
];

const FRACOES_GRADE = [
  { label: '1/6 (16%)', pct: 1/6 },
  { label: '2/5 (40%)', pct: 2/5 },
  { label: '3/5 (60%)', pct: 3/5 },
  { label: '70%', pct: 0.70 },
];

function initCriteria() {
  const grp = document.getElementById('grp-criterios');
  // Ordena por pct crescente (progressivo)
  const sorted = [...CRITERIOS].sort((a, b) => a.pct - b.pct);
  sorted.forEach((item, i) => {
    const id = 'c_' + i;
    item._id = id;
    const btn = document.createElement('button');
    btn.className = 'fraction-btn';
    btn.id = 'fbtn_' + id;
    btn.innerHTML = `<span>${item.label}</span>${item.vedado ? ' <span style="font-size:0.6rem;">⛔</span>' : ''}`;
    if (item.vedado) {
      btn.title = 'Vedado livramento condicional';
    }
    btn.onclick = () => clicarBtn(id, item, btn);
    grp.appendChild(btn);
  });
}

function clicarBtn(id, item, btn) {
  // If there's a mathematical operation pending, calculate equivalent fraction instead
  if (opPending !== null) {
    const fracDias = Math.floor(opBase * item.pct);
    const fracMulta = Math.round(multaOpBase * item.pct);
    const sinal = (opPending === '+') ? 1 : -1;
    
    acumDias += sinal * fracDias;
    multaAcum += sinal * fracMulta;
    
    const amd = toAMD(fracDias);
    acumLog.push(opPending + ' ' + item.label + ' (' + fmt(amd.a, amd.m, amd.d) + ')');
    
    opPending = null;
    opBase = 0;
    multaOpBase = 0;
    
    atualizarAcumBar(null);
    const res = toAMD(Math.abs(acumDias));
    setPena(res.a, res.m, res.d);
    mostrarMultaResult(Math.max(0, Math.round(multaAcum)));
    recalc();
    showToast(`Fração ${item.label} aplicada à conta!`, 'success');
    return;
  }
  
  if (extraSelected.has(id)) {
    extraSelected.delete(id);
    btn.classList.remove('active');
  } else {
    extraSelected.set(id, item);
    btn.classList.add('active');
  }
  recalc();
}

/* ==========================================================================
   RECALCULATOR LOGIC
   ========================================================================== */

function recalc() {
  const p = getPena();
  const bruta = toDias(p.anos, p.meses, p.dias);
  
  // Show or hide results & redação sections based on penalty input
  const resSec = document.getElementById('results-section');
  const redSec = document.getElementById('redacao-section');
  
  if (!bruta) {
    resSec.style.display = 'none';
    redSec.style.display = 'none';
    document.getElementById('results-grid').innerHTML = '';
    document.getElementById('res-term').textContent = '—';
    document.getElementById('redacao-txt').textContent = '—';
    return;
  }
  
  resSec.style.display = 'block';
  redSec.style.display = 'block';

  const intD = toDias(
    parseInt(document.getElementById('ia').value) || 0,
    parseInt(document.getElementById('im').value) || 0,
    parseInt(document.getElementById('id').value) || 0
  );
  
  const rem = parseInt(document.getElementById('remidos').value) || 0;
  const remAntes = document.querySelector('input[name="remopt"]:checked').value === 'antes';
  const inicio = document.getElementById('inicio').value;
  const temData = !!inicio;

  const efetBase = Math.max(0, bruta - intD - (remAntes ? rem : 0));
  const efetTotal = Math.max(0, bruta - intD - rem);
  const ef = toAMD(efetTotal);

  // Termino da Pena
  document.getElementById('res-term').textContent = temData ? fmtD(addD(inicio, efetTotal)) : fmt(ef.a, ef.m, ef.d);

  // Redação por Extenso para Peça
  const multa = parseInt(document.getElementById('multa-res-val').textContent) || getMulta();
  const multaStr = multa > 0
    ? ' e ' + String(multa).padStart(2, '0') + ' (' + porExtenso(multa) + ') ' + (multa === 1 ? 'dia-multa' : 'dias-multa')
    : '';
  const penaStr = fmtRedacao(ef.a, ef.m, ef.d);
  document.getElementById('redacao-txt').textContent = penaStr ? (penaStr + ' de reclusão' + multaStr) : '—';

  // Build Results Grid
  const grid = document.getElementById('results-grid');
  grid.innerHTML = '';

  function buildRow(item, isCustom = false) {
    const fracDias = Math.floor(efetBase * item.pct);
    const fracEfet = remAntes ? fracDias : Math.max(0, fracDias - rem);
    const amd = toAMD(fracDias);
    
    const row = document.createElement('div');
    row.className = `results-row ${isCustom ? 'custom-row' : ''}`;
    
    let dateHTML = '<div>—</div>';
    let sitHTML = '<div>—</div>';
    
    if (temData) {
      const da = addD(inicio, fracEfet);
      const s = sit(da);
      const badgeClass = s === 'passado' ? 'passado' : (s === 'hoje' ? 'hoje' : 'futuro');
      const badgeText = s === 'passado' ? '✔ Atingido' : (s === 'hoje' ? 'HOJE' : 'Pendente');
      
      dateHTML = `<div class="cell-date">${fmtD(da)}</div>`;
      sitHTML = `<div><span class="badge ${badgeClass}">${badgeText}${item.vedado ? ' ⛔' : ''}</span></div>`;
    }

    row.innerHTML = `
      <div class="cell-frac">${item.label}</div>
      <div class="cell-time">${fmt(amd.a, amd.m, amd.d)}</div>
      ${dateHTML}
      ${sitHTML}
    `;
    return row;
  }

  // Draw Default Fractions
  FRACOES_GRADE.forEach(item => {
    grid.appendChild(buildRow(item, false));
  });

  // Draw Custom Added & Selected Criteria
  const sortedExtras = [...extraSelected.values()].sort((a, b) => a.pct - b.pct);
  sortedExtras.forEach(item => {
    grid.appendChild(buildRow(item, true));
  });
}

/* ==========================================================================
   COPIAR REDAÇÃO
   ========================================================================== */

function copiarRedacao(el) {
  const textElement = el.querySelector('#redacao-txt');
  const txt = textElement.textContent;
  if (txt === '—') return;
  
  navigator.clipboard.writeText(txt).then(() => {
    showToast('Redação copiada para a área de transferência!', 'success');
  }).catch(() => {
    showToast('Falha ao copiar texto automaticamente.', 'error');
  });
}

/* ==========================================================================
   CUSTOM BENEFIT / CRITERIA MODAL SYSTEM
   ========================================================================== */

const modal = document.getElementById('modal');

function openModal() {
  modal.classList.add('open');
}

function closeModal() {
  modal.classList.remove('open');
  ['m-pct', 'm-num', 'm-den', 'm-label'].forEach(id => document.getElementById(id).value = '');
}

// Close modal when clicking on dark overlay
modal.addEventListener('click', e => {
  if (e.target === modal) closeModal();
});

function addCustom() {
  const pctStr = document.getElementById('m-pct').value.trim().replace(',', '.');
  const num = parseFloat(document.getElementById('m-num').value);
  const den = parseFloat(document.getElementById('m-den').value);
  const lbl = document.getElementById('m-label').value.trim();
  
  let frac, label;
  
  if (pctStr) {
    frac = parseFloat(pctStr) / 100;
    label = lbl || (pctStr.replace('.', ',') + '%');
  } else if (num && den) {
    frac = num / den;
    label = lbl || (num + '/' + den);
  } else {
    showToast('Informe o percentual ou os dados da fração!', 'error');
    return;
  }

  if (isNaN(frac) || frac <= 0 || frac > 1) {
    showToast('Valor numérico inválido!', 'error');
    return;
  }

  customCount++;
  const id = 'custom_' + customCount;
  const item = { label, pct: frac, _id: id };
  
  extraSelected.set(id, item);
  
  // Add new chip to the sidebar container
  const grp = document.getElementById('grp-criterios');
  const btn = document.createElement('button');
  btn.className = 'fraction-btn custom-fraction active';
  btn.id = 'fbtn_' + id;
  btn.title = label;
  
  btn.innerHTML = `
    <span>${label}</span>
    <span class="remove-custom" onclick="event.stopPropagation(); removeCustomChip('${id}')">×</span>
  `;
  
  btn.onclick = () => clicarBtn(id, item, btn);
  grp.appendChild(btn);
  
  closeModal();
  recalc();
  showToast(`Critério customizado "${label}" criado!`, 'success');
}

function removeCustomChip(id) {
  const btn = document.getElementById('fbtn_' + id);
  if (btn) btn.remove();
  extraSelected.delete(id);
  recalc();
  showToast('Critério customizado removido.', 'info');
}

/* ==========================================================================
   DATE INTERVAL CALCULATOR TAB LOGIC
   ========================================================================== */

// Mantém a Data de Início sincronizada entre a aba Períodos e o card de Resultados
function setInicio(v) {
  const a = document.getElementById('inicio');
  const b = document.getElementById('inicio-res');
  if (a && a.value !== v) a.value = v;
  if (b && b.value !== v) b.value = v;
  recalc();
}

function fmtDateBR(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// Adiciona uma linha de intervalo (prisão → soltura) à lista
function addIntervalo(ini = '', fim = '') {
  const list = document.getElementById('intervalos-list');
  if (!list) return;
  const row = document.createElement('div');
  row.className = 'intervalo-row';
  row.innerHTML = `
    <div class="intervalo-head">
      <span class="intervalo-label">Período <span class="intervalo-num">1</span></span>
      <button type="button" class="btn-remove-intervalo" onclick="removeIntervalo(this)" title="Remover período">&times;</button>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="input-label">Data Inicial (prisão)</label>
        <input type="date" class="form-control per-ini" value="${ini}">
      </div>
      <div class="form-group">
        <label class="input-label">Data Final (soltura)</label>
        <input type="date" class="form-control per-fim" value="${fim}">
      </div>
    </div>
  `;
  list.appendChild(row);
  renumberIntervalos();
}

function removeIntervalo(btn) {
  const rows = document.querySelectorAll('#intervalos-list .intervalo-row');
  if (rows.length <= 1) {
    showToast('É necessário manter ao menos um período.', 'info');
    return;
  }
  btn.closest('.intervalo-row').remove();
  renumberIntervalos();
}

// Renumera os rótulos e oculta o botão remover quando há apenas um período
function renumberIntervalos() {
  const rows = document.querySelectorAll('#intervalos-list .intervalo-row');
  rows.forEach((r, i) => {
    const num = r.querySelector('.intervalo-num');
    if (num) num.textContent = i + 1;
    const rm = r.querySelector('.btn-remove-intervalo');
    if (rm) rm.style.visibility = rows.length <= 1 ? 'hidden' : 'visible';
  });
}

// Semeia a aba de Períodos com um intervalo inicial (datas = hoje)
function initPeriodos() {
  const hoje = new Date().toISOString().slice(0, 10);
  addIntervalo(hoje, hoje);
}

function calcPeriodo() {
  const rows = [...document.querySelectorAll('#intervalos-list .intervalo-row')];
  if (!rows.length) {
    showToast('Adicione ao menos um período.', 'error');
    return;
  }

  let totalDias = 0;
  const detalhes = [];

  for (let i = 0; i < rows.length; i++) {
    const ini = rows[i].querySelector('.per-ini').value;
    const fim = rows[i].querySelector('.per-fim').value;

    if (!ini || !fim) {
      showToast(`Preencha as duas datas do Período ${i + 1}.`, 'error');
      return;
    }

    const d1 = new Date(ini + 'T12:00:00');
    const d2 = new Date(fim + 'T12:00:00');

    if (d2 < d1) {
      showToast(`No Período ${i + 1}, a data final deve ser igual ou posterior à inicial.`, 'error');
      return;
    }

    const dias = Math.round((d2 - d1) / 86400000);
    totalDias += dias;
    detalhes.push({ n: i + 1, ini, fim, dias, amd: toAMD(dias) });
  }

  // Soma em dias corridos, convertida para anos-meses-dias na convenção penal (360/30)
  _perAMD = toAMD(totalDias);

  const multi = detalhes.length > 1;
  const breakdown = multi ? `
    <div class="periodo-breakdown">
      ${detalhes.map(p => `
        <div class="periodo-line">
          <span class="pl-label">Período ${p.n}</span>
          <span class="pl-dates">${fmtDateBR(p.ini)} → ${fmtDateBR(p.fim)}</span>
          <span class="pl-val">${fmt(p.amd.a, p.amd.m, p.amd.d)} <em>(${p.dias}d)</em></span>
        </div>`).join('')}
    </div>` : '';

  const res = document.getElementById('per-res');
  res.style.display = 'flex';
  res.innerHTML = `
    ${breakdown}
    <div class="periodo-total-label">${multi ? 'Soma dos períodos' : 'Período'}</div>
    <div class="period-val">${fmt(_perAMD.a, _perAMD.m, _perAMD.d)}</div>
    <div class="period-days">Equivalente a ${totalDias} dias corridos${multi ? ` (soma de ${detalhes.length} períodos)` : ''}</div>
    <div class="period-action-buttons">
      <button class="btn-period-copy to-pena" onclick="cpPena()">Aplicar à Pena Base</button>
      <button class="btn-period-copy to-int" onclick="cpInt()">Aplicar à Interrupção</button>
    </div>
  `;
  showToast(multi ? 'Períodos somados!' : 'Período calculado!', 'success');
}

function cpPena() {
  if (!_perAMD) return;
  setPena(_perAMD.a, _perAMD.m, _perAMD.d);
  recalc();
  showToast('Período transferido para Pena Base!', 'success');
}

function cpInt() {
  if (!_perAMD) return;
  document.getElementById('ia').value = _perAMD.a;
  document.getElementById('im').value = _perAMD.m;
  document.getElementById('id').value = _perAMD.d;
  recalc();
  showToast('Período transferido para Interrupção!', 'success');
}

/* ==========================================================================
   PENA-BASE CALCULATOR (1ª FASE)
   ========================================================================== */

let _baseAMD = null;
let _baseMulta = null;

function calcPenaBase() {
  const minA = parseInt(document.getElementById('base-min-a').value) || 0;
  const minM = parseInt(document.getElementById('base-min-m').value) || 0;
  const maxA = parseInt(document.getElementById('base-max-a').value) || 0;
  const maxM = parseInt(document.getElementById('base-max-m').value) || 0;
  const circ = parseInt(document.getElementById('base-circ').value) || 0;
  
  const minMulta = parseInt(document.getElementById('base-min-multa').value) || 0;
  const maxMulta = parseInt(document.getElementById('base-max-multa').value) || 0;

  // Limites
  const validCirc = Math.max(0, Math.min(8, circ));
  if (circ !== validCirc) {
    document.getElementById('base-circ').value = validCirc;
  }

  const diasMin = toDias(minA, minM, 0);
  const diasMax = toDias(maxA, maxM, 0);
  const diffDias = diasMax - diasMin;

  const diffMulta = maxMulta - minMulta;

  if (diffDias <= 0 && diffMulta <= 0) {
    document.getElementById('base-val-oitavo').textContent = '—';
    document.getElementById('base-val-diff').textContent = 'Intervalo inválido';
    document.getElementById('base-resultado').textContent = '—';
    document.getElementById('base-multa-resultado').textContent = '—';
    _baseAMD = null;
    _baseMulta = null;
    return;
  }

  let textDiff = '';
  let textOitavo = '';

  // Critério de aumento por circunstância desfavorável: o MENOR entre
  // 1/6 da pena mínima e 1/8 do intervalo entre a mínima e a máxima.
  // Como a fração nunca excede 1/8 do intervalo, 8 circunstâncias não
  // ultrapassam a pena máxima.
  const marca = (aplicada, outra) => aplicada === outra ? ' (iguais)' : ' ✔';

  if (diffDias > 0) {
    const amdDiff = toAMD(diffDias);
    const sextoDias = Math.floor(diasMin / 6);
    const oitavoDias = Math.floor(diffDias / 8);
    const fracaoDias = Math.min(sextoDias, oitavoDias);
    const amdSexto = toAMD(sextoDias);
    const amdOitavo = toAMD(oitavoDias);

    textDiff += 'Privativa: ' + fmt(amdDiff.a, amdDiff.m, amdDiff.d);
    textOitavo += 'Pena: 1/6 mín = ' + fmt(amdSexto.a, amdSexto.m, amdSexto.d) +
                  (fracaoDias === sextoDias ? marca(sextoDias, oitavoDias) : '') +
                  ' · 1/8 int = ' + fmt(amdOitavo.a, amdOitavo.m, amdOitavo.d) +
                  (fracaoDias === oitavoDias && sextoDias !== oitavoDias ? ' ✔' : '');

    const aumento = fracaoDias * validCirc;
    _baseAMD = toAMD(diasMin + aumento);
    document.getElementById('base-resultado').textContent = fmt(_baseAMD.a, _baseAMD.m, _baseAMD.d);
  } else {
    _baseAMD = toAMD(diasMin);
    document.getElementById('base-resultado').textContent = fmt(_baseAMD.a, _baseAMD.m, _baseAMD.d);
  }

  if (diffMulta > 0) {
    const sextoMulta = minMulta / 6;
    const oitavoMulta = diffMulta / 8;
    const fracaoMulta = Math.min(sextoMulta, oitavoMulta);
    const f1 = v => v.toFixed(1).replace('.', ',');

    if (textDiff) textDiff += ' | ';
    textDiff += 'Multa: ' + diffMulta + ' dias';

    if (textOitavo) textOitavo += '\n';
    textOitavo += 'Multa: 1/6 mín = ' + f1(sextoMulta) +
                  (fracaoMulta === sextoMulta ? marca(sextoMulta, oitavoMulta) : '') +
                  ' · 1/8 int = ' + f1(oitavoMulta) +
                  (fracaoMulta === oitavoMulta && sextoMulta !== oitavoMulta ? ' ✔' : '');

    const aumentoMulta = Math.round(fracaoMulta * validCirc);
    _baseMulta = minMulta + aumentoMulta;
    document.getElementById('base-multa-resultado').textContent = _baseMulta;
  } else {
    _baseMulta = minMulta;
    document.getElementById('base-multa-resultado').textContent = _baseMulta;
  }

  document.getElementById('base-val-diff').textContent = textDiff || 'Diferença nula';
  document.getElementById('base-val-oitavo').textContent = textOitavo || '—';
}

function limparPenaBase() {
  document.getElementById('base-min-a').value = 5;
  document.getElementById('base-min-m').value = 0;
  document.getElementById('base-max-a').value = 15;
  document.getElementById('base-max-m').value = 0;
  document.getElementById('base-min-multa').value = 10;
  document.getElementById('base-max-multa').value = 360;
  document.getElementById('base-circ').value = 1;
  calcPenaBase();
  showToast('Campos da Pena-Base resetados', 'info');
}

function cpBaseParaPrincipal() {
  if (!_baseAMD && _baseMulta === null) {
    showToast('Calcule uma pena-base válida primeiro!', 'error');
    return;
  }
  
  clearAll(); // Limpa acumulador e exibições antigas
  
  if (_baseAMD) setPena(_baseAMD.a, _baseAMD.m, _baseAMD.d);
  if (_baseMulta !== null) {
    document.getElementById('disp-multa').value = _baseMulta;
  }
  
  // Muda para a aba da calculadora
  document.querySelector('.menu-item[data-tab="calc-tab"]').click();
  
  recalc();
  showToast('Pena-Base e Multa transferidas para a calculadora!', 'success');
}


/* ==========================================================================
   RECOLHIMENTO DOMICILIAR (DETRAÇÃO — art. 42 c/c art. 11 do CP)
   ========================================================================== */

let _recDias = null;      // dias inteiros de abatimento apurados no último cálculo
let _recResto = 0;        // horas residuais desprezadas (art. 11 do CP)
let _recDetalhes = [];    // memória de cálculo de cada período (base da redação)
let _recTotalHoras = 0;
let _recTotalDias = 0;
let recCount = 0;

// Horas entre dois horários "HH:MM". Períodos que viram a meia-noite
// (ex.: 22:00 → 06:00) são lidos como término no dia seguinte; horários
// iguais equivalem a recolhimento integral (24h).
function horasEntre(hi, hf) {
  if (!hi || !hf) return 0;
  const [h1, m1] = hi.split(':').map(Number);
  const [h2, m2] = hf.split(':').map(Number);
  if ([h1, m1, h2, m2].some(isNaN)) return 0;
  let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (mins <= 0) mins += 1440;
  return mins / 60;
}

// Formata horas decimais como "8h" ou "8h30min"
function fmtHoras(h) {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return mm ? hh + 'h' + String(mm).padStart(2, '0') + 'min' : hh + 'h';
}

// Adiciona uma linha de período de recolhimento domiciliar
function addRecolhimento(ini = '', fim = '', hi = '22:00', hf = '06:00', fds = false) {
  const list = document.getElementById('recolhimento-list');
  if (!list) return;
  recCount++;

  const row = document.createElement('div');
  row.className = 'intervalo-row recolhimento-row';
  row.innerHTML = `
    <div class="intervalo-head">
      <span class="intervalo-label">Período <span class="rec-num">1</span></span>
      <button type="button" class="btn-remove-intervalo" onclick="removeRecolhimento(this)" title="Remover período">&times;</button>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="input-label">Data Inicial</label>
        <input type="date" class="form-control rec-ini" value="${ini}" oninput="atualizarHintRec(this)" onchange="atualizarHintRec(this)">
      </div>
      <div class="form-group">
        <label class="input-label">Data Final</label>
        <input type="date" class="form-control rec-fim" value="${fim}" oninput="atualizarHintRec(this)" onchange="atualizarHintRec(this)">
      </div>
    </div>
    <div class="form-row mt-2">
      <div class="form-group">
        <label class="input-label">Horário Inicial</label>
        <input type="time" class="form-control rec-hi" value="${hi}" oninput="atualizarHintRec(this)" onchange="atualizarHintRec(this)">
      </div>
      <div class="form-group">
        <label class="input-label">Horário Final</label>
        <input type="time" class="form-control rec-hf" value="${hf}" oninput="atualizarHintRec(this)" onchange="atualizarHintRec(this)">
      </div>
    </div>
    <label class="check-label mt-2">
      <input type="checkbox" class="rec-fds" ${fds ? 'checked' : ''} onchange="atualizarHintRec(this)">
      <span class="check-custom"></span>
      <span>Contar fins de semana como recolhimento integral (24h)</span>
    </label>
    <div class="rec-row-hint">—</div>
  `;

  list.appendChild(row);
  renumberRecolhimentos();
  atualizarHintRec(row);
}

function removeRecolhimento(btn) {
  const rows = document.querySelectorAll('#recolhimento-list .recolhimento-row');
  if (rows.length <= 1) {
    showToast('É necessário manter ao menos um período.', 'info');
    return;
  }
  btn.closest('.recolhimento-row').remove();
  renumberRecolhimentos();
}

// Renumera os rótulos e oculta o botão remover quando há apenas um período
function renumberRecolhimentos() {
  const rows = document.querySelectorAll('#recolhimento-list .recolhimento-row');
  rows.forEach((r, i) => {
    const num = r.querySelector('.rec-num');
    if (num) num.textContent = i + 1;
    const rm = r.querySelector('.btn-remove-intervalo');
    if (rm) rm.style.visibility = rows.length <= 1 ? 'hidden' : 'visible';
  });
}

// Semeia a aba com um período inicial (datas = hoje, horário noturno padrão)
function initRecolhimento() {
  const hoje = new Date().toISOString().slice(0, 10);
  addRecolhimento(hoje, hoje);
}

// Apura horas/dias de uma linha de período. Retorna { ok:false, erro } se inválida.
function medirRecolhimento(row) {
  const ini = row.querySelector('.rec-ini').value;
  const fim = row.querySelector('.rec-fim').value;
  const hi = row.querySelector('.rec-hi').value;
  const hf = row.querySelector('.rec-hf').value;
  const fds = row.querySelector('.rec-fds').checked;

  if (!ini || !fim) return { ok: false, erro: 'Informe as datas inicial e final.' };
  if (!hi || !hf) return { ok: false, erro: 'Informe os horários inicial e final.' };

  const d1 = new Date(ini + 'T12:00:00');
  const d2 = new Date(fim + 'T12:00:00');
  if (d2 < d1) return { ok: false, erro: 'A data final deve ser igual ou posterior à inicial.' };

  // O dia do começo entra no cômputo (art. 10 do CP)
  const dias = Math.round((d2 - d1) / 86400000) + 1;
  if (dias > 36600) return { ok: false, erro: 'Período longo demais para cálculo.' };

  const hpd = horasEntre(hi, hf);

  // Percorre dia a dia para separar os fins de semana (24h quando marcado)
  let horas = 0, diasFds = 0;
  const cur = new Date(d1);
  for (let i = 0; i < dias; i++) {
    const dow = cur.getDay();
    const eFds = (dow === 0 || dow === 6);
    if (eFds) diasFds++;
    horas += (fds && eFds) ? 24 : hpd;
    cur.setDate(cur.getDate() + 1);
  }

  return { ok: true, ini, fim, hi, hf, fds, hpd, dias, diasFds, diasComuns: dias - diasFds, horas };
}

// Resumo ao vivo exibido abaixo de cada período
function atualizarHintRec(el) {
  const row = el.closest ? el.closest('.recolhimento-row') : null;
  if (!row) return;
  const hint = row.querySelector('.rec-row-hint');
  const d = medirRecolhimento(row);

  if (!d.ok) {
    hint.classList.add('is-warn');
    hint.textContent = d.erro;
    return;
  }

  hint.classList.remove('is-warn');
  const fdsTxt = d.diasFds ? `, ${d.diasFds} de fim de semana${d.fds ? ' a 24h' : ''}` : '';
  hint.innerHTML = `<strong>${fmtHoras(d.hpd)}</strong> por dia · <strong>${d.dias}</strong> ${d.dias === 1 ? 'dia' : 'dias'}${fdsTxt} · total <strong>${fmtHoras(d.horas)}</strong>`;
}

function calcRecolhimento() {
  const rows = [...document.querySelectorAll('#recolhimento-list .recolhimento-row')];
  if (!rows.length) {
    showToast('Adicione ao menos um período.', 'error');
    return;
  }

  let totalHoras = 0, totalDias = 0, totalFds = 0;
  const detalhes = [];

  for (let i = 0; i < rows.length; i++) {
    const d = medirRecolhimento(rows[i]);
    if (!d.ok) {
      showToast(`Período ${i + 1}: ${d.erro}`, 'error');
      return;
    }
    totalHoras += d.horas;
    totalDias += d.dias;
    totalFds += d.diasFds;
    detalhes.push(Object.assign({ n: i + 1 }, d));
  }

  // Art. 11 do CP: desprezam-se as frações de dia
  _recDias = Math.floor(totalHoras / 24);
  _recResto = totalHoras - _recDias * 24;
  _recDetalhes = detalhes;
  _recTotalHoras = totalHoras;
  _recTotalDias = totalDias;

  const amd = toAMD(_recDias);
  const multi = detalhes.length > 1;

  const breakdown = `
    <div class="periodo-breakdown">
      ${detalhes.map(p => `
        <div class="periodo-line">
          <span class="pl-label">Período ${p.n}</span>
          <span class="pl-dates">${fmtDateBR(p.ini)} → ${fmtDateBR(p.fim)} · ${p.hi}–${p.hf}${p.fds ? ' · FDS 24h' : ''}</span>
          <span class="pl-val">${fmtHoras(p.horas)} <em>(${p.dias}d × ${fmtHoras(p.hpd)})</em></span>
        </div>`).join('')}
    </div>`;

  const res = document.getElementById('rec-res');
  res.style.display = 'flex';
  res.innerHTML = `
    ${breakdown}
    <div class="periodo-total-label">Abatimento (detração)</div>
    <div class="period-val">${_recDias} ${_recDias === 1 ? 'dia' : 'dias'}</div>
    <div class="period-days">
      ${totalDias} ${totalDias === 1 ? 'dia' : 'dias'} de medida cautelar${multi ? ` em ${detalhes.length} períodos` : ''}${totalFds ? ` (${totalFds} de fim de semana)` : ''} ·
      ${fmtHoras(totalHoras)} ÷ 24 = ${(totalHoras / 24).toFixed(2).replace('.', ',')}${_recDias ? ` · equivalente a ${fmt(amd.a, amd.m, amd.d)}` : ''}
    </div>
    <div class="rec-resto${_recResto > 0 ? '' : ' is-zero'}">
      ${_recResto > 0
        ? `Restam ${fmtHoras(_recResto)} — fração inferior a 24h desprezada (art. 11 do CP).`
        : 'Sem fração residual de horas.'}
    </div>
    <div class="rec-redacao" id="rec-redacao">
      <span class="rec-redacao-title">Fundamentação para a peça</span>
      <p>${redacaoRecolhimento()}</p>
    </div>
    <div class="period-action-buttons">
      <button class="btn-period-copy to-rem" onclick="cpRecolhimentoRem()">Aplicar aos Remidos</button>
      <button class="btn-period-copy to-int" onclick="cpRecolhimentoInt()">Aplicar à Interrupção</button>
      <button class="btn-period-copy to-copy" onclick="copiarRecolhimento()">Copiar redação</button>
    </div>
  `;

  showToast(`Abatimento: ${_recDias} ${_recDias === 1 ? 'dia' : 'dias'}.`, 'success');
}

// Variante feminina de porExtenso — "horas" exige concordância
// ("duas mil quatrocentas e quarenta horas", não "dois mil quatrocentos").
function porExtensoF(n) {
  return porExtenso(n)
    .replace(/\bum\b/g, 'uma')
    .replace(/\bdois\b/g, 'duas')
    .replace(/\b(duzent|trezent|quatrocent|quinhent|seiscent|setecent|oitocent|novecent)os\b/g, '$1as');
}

// "1.440 (mil quatrocentos e quarenta)" — algarismo seguido do extenso
function numExtM(n) {
  return n.toLocaleString('pt-BR') + ' (' + porExtenso(n) + ')';
}

function numExtF(n) {
  return n.toLocaleString('pt-BR') + ' (' + porExtensoF(n) + ')';
}

// Horas decimais por extenso: "8 (oito) horas" / "10 (dez) horas e 30 (trinta) minutos"
function horasExt(h) {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  let s = numExtF(hh) + ' ' + (hh === 1 ? 'hora' : 'horas');
  if (mm) s += ' e ' + numExtM(mm) + ' ' + (mm === 1 ? 'minuto' : 'minutos');
  return s;
}

// "22:00" → "22h"; "06:30" → "6h30"
function fmtHoraBR(hm) {
  const [h, m] = hm.split(':');
  return parseInt(h, 10) + 'h' + (parseInt(m, 10) ? m : '');
}

// Qualifica a modalidade do recolhimento pelo horário lançado
function qualificaRec(p) {
  if (p.hpd >= 24) return ' integral';
  const [h1, m1] = p.hi.split(':').map(Number);
  const [h2, m2] = p.hf.split(':').map(Number);
  // Vira a meia-noite ⇒ recolhimento noturno
  return ((h2 * 60 + m2) - (h1 * 60 + m1)) <= 0 ? ' noturno' : '';
}

// Cláusula sobre os fins de semana, na forma como foram computados
function fdsRec(p) {
  if (!p.diasFds) return '';
  return p.fds
    ? ', além de integralmente aos sábados e domingos'
    : ', incluídos os sábados e domingos';
}

// Horas em algarismos, para os subtotais entre parênteses: "1.040 horas",
// "241 horas e 30 minutos"
function horasNum(h) {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  let s = hh.toLocaleString('pt-BR') + (hh === 1 ? ' hora' : ' horas');
  if (mm) s += ' e ' + mm + (mm === 1 ? ' minuto' : ' minutos');
  return s;
}

// Datas, horário e memória de cálculo de um período
function descreverPeriodoRec(p, comQualificacao, comArt10, integralJaDito) {
  const qual = comQualificacao ? qualificaRec(p) : '';
  const integral = p.hpd >= 24;

  let s = `${qual ? 'recolhimento domiciliar' + qual + ' ' : ''}de ${fmtDateBR(p.ini)} a ${fmtDateBR(p.fim)}`;
  if (!integral) {
    s += `, das ${fmtHoraBR(p.hi)} às ${fmtHoraBR(p.hf)}${fdsRec(p)}`;
  } else if (!integralJaDito && !qual) {
    // Só anuncia o regime integral se nenhum qualificador já o disse
    s += ', em tempo integral';
  }

  const art10 = comArt10 ? ' (computado o dia do início, art. 10 do Código Penal)' : '';
  s += `, o que corresponde a ${numExtM(p.dias)} ${p.dias === 1 ? 'dia' : 'dias'} de cumprimento${art10}`;

  if (p.fds && p.diasFds && !integral) {
    s += `, sendo ${numExtM(p.diasComuns)} à razão diária de ${horasExt(p.hpd)} (${horasNum(p.diasComuns * p.hpd)}) ` +
         `e ${numExtM(p.diasFds)} de fim de semana à razão de ${horasExt(24)} (${horasNum(p.diasFds * 24)}), ` +
         `perfazendo ${horasExt(p.horas)}`;
  } else {
    s += `, à razão diária de ${horasExt(p.hpd)}, perfazendo ${horasExt(p.horas)}`;
  }
  return s;
}

// Parágrafo único em estilo jurídico. Expõe cada premissa do cálculo — datas,
// horário, dias, jornada diária e divisão por 24 — para permitir o contraditório.
function redacaoRecolhimento() {
  if (_recDias === null || !_recDetalhes.length) return '—';

  const multi = _recDetalhes.length > 1;
  // O qualificador (noturno/integral) só encabeça a frase se valer para todos os períodos
  const quals = _recDetalhes.map(qualificaRec);
  const qualComum = quals.every(q => q === quals[0]) ? quals[0] : '';

  let txt = `Considerando que a parte ré se sujeitou ao recolhimento domiciliar${qualComum} `;

  if (multi) {
    txt += `nos seguintes períodos: ` +
           _recDetalhes.map((p, i) => `${i + 1}º) ${descreverPeriodoRec(p, !qualComum, false, qualComum === ' integral')}`).join('; ') +
           `; computado o dia do início de cada período (art. 10 do Código Penal), apura-se o total de ` +
           `${numExtM(_recTotalDias)} ${_recTotalDias === 1 ? 'dia' : 'dias'} de cumprimento e ` +
           `${horasExt(_recTotalHoras)} de efetivo recolhimento`;
  } else {
    txt += descreverPeriodoRec(_recDetalhes[0], false, true, qualComum === ' integral');
  }

  const quociente = (_recTotalHoras / 24).toFixed(2).replace('.', ',');

  if (_recDias > 0) {
    txt += `; divididas por 24 (vinte e quatro) horas, correspondentes a um dia de recolhimento integral, ` +
           `obtém-se o quociente de ${quociente}, do que resultam ${numExtM(_recDias)} ` +
           `${_recDias === 1 ? 'dia' : 'dias'} a detrair`;

    if (_recResto > 0) {
      txt += `, desprezada a fração residual de ${horasExt(_recResto)}, por inferior a um dia, ` +
             `na forma do art. 11 do Código Penal`;
    }

    const amd = toAMD(_recDias);
    if (_recDias >= 30) {
      txt += `, equivalentes a ${fmtRedacao(amd.a, amd.m, amd.d)}`;
    }

    txt += `, o que ora se abate da pena imposta, na forma do art. 42 do Código Penal.`;
  } else {
    txt += `; divididas por 24 (vinte e quatro) horas, correspondentes a um dia de recolhimento integral, ` +
           `obtém-se o quociente de ${quociente}, inferior à unidade, razão pela qual inexiste dia inteiro a detrair, ` +
           `desprezada a fração de ${horasExt(_recResto)} na forma do art. 11 do Código Penal.`;
  }

  return txt;
}

function copiarRecolhimento() {
  const txt = redacaoRecolhimento();
  if (txt === '—') return;
  navigator.clipboard.writeText(txt).then(() => {
    showToast('Redação copiada para a área de transferência!', 'success');
  }).catch(() => {
    showToast('Falha ao copiar texto automaticamente.', 'error');
  });
}

function cpRecolhimentoRem() {
  if (!_recDias) {
    showToast('Calcule um abatimento maior que zero primeiro!', 'error');
    return;
  }
  document.getElementById('remidos').value = _recDias;
  recalc();
  showToast(`${_recDias} dia(s) lançados no campo "Dias Remidos".`, 'success');
}

function cpRecolhimentoInt() {
  if (!_recDias) {
    showToast('Calcule um abatimento maior que zero primeiro!', 'error');
    return;
  }
  const amd = toAMD(_recDias);
  document.getElementById('ia').value = amd.a;
  document.getElementById('im').value = amd.m;
  document.getElementById('id').value = amd.d;
  recalc();
  showToast('Abatimento lançado na Interrupção da Pena.', 'success');
}

function limparRecolhimento() {
  document.getElementById('recolhimento-list').innerHTML = '';
  const res = document.getElementById('rec-res');
  res.style.display = 'none';
  res.innerHTML = '';
  _recDias = null;
  _recResto = 0;
  _recDetalhes = [];
  _recTotalHoras = 0;
  _recTotalDias = 0;
  recCount = 0;
  initRecolhimento();
  showToast('Períodos de recolhimento resetados', 'info');
}
