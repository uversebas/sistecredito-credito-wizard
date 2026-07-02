// Estado del wizard
const state = {
  step: 1,
  documento: { tipo: 'C.C.', numero: '1128276552', fuente: '' },
  creditValue: 0,
  matrixTier: null,       // tier de CREDIT_MATRIX resuelto para fuente+valor
  frequency: null,        // 'weekly' | 'Biweekly' | 'Monthly'
  selectedFeeCount: null, // número de cuotas elegido dentro de la frecuencia activa
  expandedFeeCount: null, // acordeón: qué cuota tiene el detalle abierto (experiencia Tarjetas)
  activeExperience: 'tarjetas', // 'tarjetas' | 'tabla' | 'deslizador' | 'pastillas'
  otp: ['', '', '', '', '', ''],
  resendSecondsLeft: 36,
};

let resendInterval = null;
const otpBoxes = Array.from(document.querySelectorAll('.otp-box'));
const EXPERIENCES = ['tarjetas', 'tabla', 'deslizador', 'pastillas'];

// ---------- helpers ----------
function formatCurrency(value) {
  return '$' + Math.round(value).toLocaleString('es-CO');
}

function formatPercent(value, decimals = 2) {
  return (value * 100).toLocaleString('es-CO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }) + '%';
}

function formatCurrencyInputLive(el) {
  const digits = el.value.replace(/\D/g, '');
  el.value = digits ? formatCurrency(parseInt(digits, 10)) : '';
}

function getValorCreditoRaw() {
  const digits = document.getElementById('valorCredito').value.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function getMatrixTier(fuente, valor) {
  const tiers = CREDIT_MATRIX[fuente];
  if (!tiers) return null;
  return tiers.find(t => valor >= t.montoDesde && (t.montoHasta === null || valor <= t.montoHasta)) || null;
}

// Calcula el valor de una cuota para n cuotas totales a una frecuencia dada.
// Si n cae dentro del número de "cuotas sin interés" del tier, el plan completo
// queda a 0% interés; si no, se amortiza con la tasa periódica de ejemplo.
function computeFeePlan(n, frequencyKey, creditValue, cuotasSinInteres) {
  const noInterest = n <= cuotasSinInteres;
  const periodRate = noInterest ? 0 : DEMO_PERIOD_RATE[frequencyKey];
  const effectiveAnnualRate = noInterest
    ? 0
    : Math.pow(1 + periodRate, PERIODS_PER_YEAR[frequencyKey]) - 1;

  const principalPerFee = noInterest
    ? creditValue / n
    : (creditValue * periodRate) / (1 - Math.pow(1 + periodRate, -n));

  const assurancePerFee = (creditValue * DEMO_ASSURANCE_PERCENTAGE) / n;

  return {
    fee: n,
    totalFeeValue: principalPerFee + assurancePerFee,
    interestRate: periodRate,
    effectiveAnnualRate,
    assurancePercentage: DEMO_ASSURANCE_PERCENTAGE,
    noInterest
  };
}

// ---------- navegación ----------
function goToStep(n) {
  document.querySelectorAll('.step').forEach(s => { s.hidden = true; });
  document.getElementById('step-' + n).hidden = false;
  state.step = n;

  document.querySelectorAll('.progress-segment').forEach(seg => {
    seg.classList.toggle('active', Number(seg.dataset.segment) <= n);
  });
  document.getElementById('stepLabel').textContent = `Paso ${n}/4`;

  if (n === 2) {
    initStep2();
  }

  if (n === 3) {
    state.otp = ['', '', '', '', '', ''];
    otpBoxes.forEach(b => { b.value = ''; });
    updateOtpConfirmState();
    startResendTimer();
    setTimeout(() => otpBoxes[0].focus(), 50);
  } else {
    clearInterval(resendInterval);
  }

  if (n === 4) {
    renderSummary();
  }
}

// ---------- Paso 1: documento ----------
function validateStep1() {
  const numero = document.getElementById('numeroDocumento').value.trim();
  const fuente = document.getElementById('fuenteSelect').value;
  const valor = getValorCreditoRaw();

  state.creditValue = valor;
  state.matrixTier = (fuente && valor > 0) ? getMatrixTier(fuente, valor) : null;

  document.getElementById('btnStep1Continuar').disabled = !(numero && fuente && valor > 0);
}

// ---------- Paso 2: cuotas ----------
function initStep2() {
  const tier = state.matrixTier;
  document.getElementById('purchaseValue').textContent = formatCurrency(state.creditValue);

  const noOfferCard = document.getElementById('noOfferCard');
  const offerContent = document.getElementById('offerContent');

  if (!tier) {
    noOfferCard.hidden = false;
    offerContent.hidden = true;
    updateStep2ContinueState();
    return;
  }

  noOfferCard.hidden = true;
  offerContent.hidden = false;

  const select = document.getElementById('frequencySelect');
  select.innerHTML = '';
  tier.frecuencias.forEach(key => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = FREQUENCY_LABELS[key];
    select.appendChild(opt);
  });

  document.getElementById('frequencyField').hidden = tier.frecuencias.length <= 1;

  state.frequency = tier.frecuencias.includes('Monthly') ? 'Monthly' : tier.frecuencias[0];
  select.value = state.frequency;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;

  document.getElementById('feeSlider').max = tier.maxCuotas;

  switchExperience('tarjetas');
  renderAllExperiences();
  updateStep2ContinueState();
}

function switchExperience(name) {
  state.activeExperience = name;
  document.querySelectorAll('.exp-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.exp === name);
  });
  EXPERIENCES.forEach(exp => {
    document.getElementById('panel-' + exp).hidden = exp !== name;
  });
}

function getPlans() {
  const tier = state.matrixTier;
  const plans = [];
  for (let n = 1; n <= tier.maxCuotas; n++) {
    plans.push(computeFeePlan(n, state.frequency, state.creditValue, tier.cuotasSinInteres));
  }
  return plans;
}

function onPlanClick(n, toggleExpand) {
  state.selectedFeeCount = n;
  if (toggleExpand) {
    state.expandedFeeCount = state.expandedFeeCount === n ? null : n;
  }
  renderAllExperiences();
  updateStep2ContinueState();
}

function feeDetailRowsHtml(plan) {
  return `
    <div class="fee-detail-row">
      <span class="fee-detail-label">Interés <span class="info-icon">ⓘ</span></span>
      <span class="fee-detail-value">
        <span class="primary-rate">${formatPercent(plan.interestRate)} M.V</span>
        <span class="secondary-rate">${formatPercent(plan.effectiveAnnualRate)} E.A</span>
      </span>
    </div>
    <div class="fee-detail-row">
      <span class="fee-detail-label">Aval <span class="info-icon">ⓘ</span></span>
      <span class="fee-detail-value">
        <span class="primary-rate">${formatPercent(plan.assurancePercentage, 0)}</span>
      </span>
    </div>
  `;
}

function renderAllExperiences() {
  const plans = getPlans();
  const adjective = FREQUENCY_UNIT[state.frequency];
  const adjectivePlural = adjective + 'es';

  document.getElementById('feesQuestion').textContent =
    `¿En cuántas cuotas ${adjectivePlural} quieres pagar?`;

  renderTarjetas(plans, adjective, adjectivePlural);
  renderTabla(plans);
  renderDeslizador(plans, adjective, adjectivePlural);
  renderPastillas(plans);
}

// Experiencia 1: Tarjetas (lista con acordeón de detalle)
function renderTarjetas(plans, adjective, adjectivePlural) {
  const listEl = document.getElementById('feeListTarjetas');
  listEl.innerHTML = '';

  plans.forEach(plan => {
    const isSelected = state.selectedFeeCount === plan.fee;
    const isExpanded = state.expandedFeeCount === plan.fee;

    const card = document.createElement('div');
    card.className = 'fee-card';
    if (plan.noInterest) card.classList.add('no-interest');
    if (isSelected) card.classList.add('selected');
    if (isExpanded) card.classList.add('expanded');

    const label = plan.fee === 1
      ? `1 Cuota ${adjective} de`
      : `${plan.fee} Cuotas ${adjectivePlural} de`;

    card.innerHTML = `
      <div class="fee-card-top">
        <span class="fee-card-label">${label}</span>
        <span class="fee-card-value">${formatCurrency(plan.totalFeeValue)}</span>
      </div>
      ${plan.noInterest ? '<span class="no-interest-badge">Sin intereses</span>' : ''}
    `;

    if (isExpanded) {
      const detail = document.createElement('div');
      detail.className = 'fee-detail';
      detail.innerHTML = feeDetailRowsHtml(plan);
      card.appendChild(detail);
    }

    card.addEventListener('click', () => onPlanClick(plan.fee, true));
    listEl.appendChild(card);
  });
}

// Experiencia 2: Tabla comparativa
function renderTabla(plans) {
  const body = document.getElementById('feeTableBody');
  body.innerHTML = '';

  plans.forEach(plan => {
    const row = document.createElement('tr');
    row.className = 'fee-row';
    if (state.selectedFeeCount === plan.fee) row.classList.add('selected');

    const interestCell = plan.noInterest
      ? '<span class="no-interest-text">Sin interés</span>'
      : formatPercent(plan.interestRate);

    row.innerHTML = `
      <td>${plan.fee}</td>
      <td>${formatCurrency(plan.totalFeeValue)}</td>
      <td>${interestCell}</td>
      <td>${formatCurrency(plan.totalFeeValue * plan.fee)}</td>
    `;

    row.addEventListener('click', () => onPlanClick(plan.fee, false));
    body.appendChild(row);
  });
}

// Experiencia 3: Deslizador
function renderDeslizador(plans, adjective, adjectivePlural) {
  const slider = document.getElementById('feeSlider');
  const current = state.selectedFeeCount || 1;
  slider.max = plans.length;
  slider.value = current;

  const plan = plans[current - 1];
  const label = current === 1
    ? `1 Cuota ${adjective} de ${formatCurrency(plan.totalFeeValue)}`
    : `${current} Cuotas ${adjectivePlural} de ${formatCurrency(plan.totalFeeValue)}`;

  document.getElementById('sliderSummary').innerHTML =
    label + (plan.noInterest ? '<span class="no-interest-badge">Sin intereses</span>' : '');

  document.getElementById('sliderScale').innerHTML =
    `<span>1</span><span>${plans.length}</span>`;

  document.getElementById('sliderDetail').innerHTML = feeDetailRowsHtml(plan);
}

// Experiencia 4: Pastillas
function renderPastillas(plans) {
  const chipsEl = document.getElementById('feeChips');
  chipsEl.innerHTML = '';

  plans.forEach(plan => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'fee-chip';
    if (plan.noInterest) chip.classList.add('no-interest');
    if (state.selectedFeeCount === plan.fee) chip.classList.add('selected');
    chip.textContent = plan.fee;
    chip.addEventListener('click', () => onPlanClick(plan.fee, false));
    chipsEl.appendChild(chip);
  });

  const detailEl = document.getElementById('chipDetail');
  if (state.selectedFeeCount === null) {
    detailEl.innerHTML = '<div class="chip-detail-empty">Elige una cuota para ver el detalle</div>';
  } else {
    const plan = plans[state.selectedFeeCount - 1];
    detailEl.innerHTML = feeDetailRowsHtml(plan);
  }
}

function updateStep2ContinueState() {
  document.getElementById('btnStep2Continuar').disabled = state.selectedFeeCount === null;
}

// ---------- Paso 3: OTP ----------
function updateOtpConfirmState() {
  const complete = state.otp.every(d => d !== '');
  document.getElementById('btnConfirmarCredito').disabled = !complete;
}

function startResendTimer() {
  state.resendSecondsLeft = 36;
  updateResendButton();
  clearInterval(resendInterval);
  resendInterval = setInterval(() => {
    state.resendSecondsLeft--;
    if (state.resendSecondsLeft <= 0) {
      state.resendSecondsLeft = 0;
      clearInterval(resendInterval);
    }
    updateResendButton();
  }, 1000);
}

function updateResendButton() {
  const btn = document.getElementById('btnResend');
  if (state.resendSecondsLeft > 0) {
    const s = String(state.resendSecondsLeft % 60).padStart(2, '0');
    btn.textContent = `Solicitar nuevo código 0:${s}`;
    btn.disabled = true;
    btn.classList.remove('enabled');
  } else {
    btn.textContent = 'Solicitar nuevo código';
    btn.disabled = false;
    btn.classList.add('enabled');
  }
}

// ---------- Paso 4: resumen ----------
function generateReference() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID().split('-')[0].toUpperCase();
  }
  return Math.random().toString(36).slice(2, 10).toUpperCase();
}

function renderSummary() {
  const tier = state.matrixTier;
  const plan = computeFeePlan(state.selectedFeeCount, state.frequency, state.creditValue, tier.cuotasSinInteres);

  document.getElementById('summaryFrequency').textContent = FREQUENCY_LABELS[state.frequency];
  document.getElementById('summaryFeeCount').textContent = plan.fee;
  document.getElementById('summaryFeeValue').textContent = formatCurrency(plan.totalFeeValue);
  document.getElementById('summaryTotal').textContent = formatCurrency(plan.totalFeeValue * plan.fee);
  document.getElementById('summaryRef').textContent = generateReference();
}

// ---------- reset ----------
function resetWizard() {
  state.documento = { tipo: 'C.C.', numero: '1128276552', fuente: '' };
  state.creditValue = 0;
  state.matrixTier = null;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;
  state.activeExperience = 'tarjetas';
  state.otp = ['', '', '', '', '', ''];

  document.getElementById('tipoDocumento').value = 'C.C.';
  document.getElementById('numeroDocumento').value = '1128276552';
  document.getElementById('fuenteSelect').value = '';
  document.getElementById('valorCredito').value = '';
  validateStep1();

  goToStep(1);
}

// ---------- listeners ----------
document.getElementById('numeroDocumento').addEventListener('input', validateStep1);
document.getElementById('fuenteSelect').addEventListener('change', validateStep1);
document.getElementById('valorCredito').addEventListener('input', (e) => {
  formatCurrencyInputLive(e.target);
  validateStep1();
});

document.getElementById('btnVolverTienda').addEventListener('click', () => {
  alert('Esto te llevaría de vuelta a la tienda.');
});

document.getElementById('btnStep1Continuar').addEventListener('click', () => {
  state.documento.tipo = document.getElementById('tipoDocumento').value;
  state.documento.numero = document.getElementById('numeroDocumento').value.trim();
  state.documento.fuente = document.getElementById('fuenteSelect').value;
  goToStep(2);
});

document.getElementById('frequencySelect').addEventListener('change', (e) => {
  state.frequency = e.target.value;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;
  renderAllExperiences();
  updateStep2ContinueState();
});

document.querySelectorAll('.exp-tab').forEach(btn => {
  btn.addEventListener('click', () => switchExperience(btn.dataset.exp));
});

document.getElementById('feeSlider').addEventListener('input', (e) => {
  onPlanClick(Number(e.target.value), false);
});

document.getElementById('btnStep2Volver').addEventListener('click', () => goToStep(1));
document.getElementById('btnStep2Continuar').addEventListener('click', () => {
  if (state.selectedFeeCount !== null) goToStep(3);
});

otpBoxes.forEach((box, idx) => {
  box.addEventListener('input', (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(-1);
    e.target.value = val;
    state.otp[idx] = val;
    if (val && idx < otpBoxes.length - 1) otpBoxes[idx + 1].focus();
    updateOtpConfirmState();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !e.target.value && idx > 0) {
      otpBoxes[idx - 1].focus();
    }
  });
});

document.getElementById('btnResend').addEventListener('click', () => {
  if (state.resendSecondsLeft <= 0) startResendTimer();
});

document.getElementById('btnStep3Volver').addEventListener('click', () => goToStep(2));

document.getElementById('btnConfirmarCredito').addEventListener('click', function () {
  if (state.otp.some(d => d === '')) return;
  this.disabled = true;
  this.textContent = 'Confirmando...';
  clearInterval(resendInterval);
  setTimeout(() => {
    this.disabled = false;
    this.textContent = 'Confirmar crédito';
    goToStep(4);
  }, 900);
});

document.getElementById('btnVolverTiendaFinal').addEventListener('click', resetWizard);

// ---------- init ----------
validateStep1();
goToStep(1);
