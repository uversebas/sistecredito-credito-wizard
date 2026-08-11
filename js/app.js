// Estado del wizard
const state = {
  step: 1,
  transactionId: null,
  storeId: null,          // tienda de prueba elegida al azar para este proceso
  documento: { tipo: 'C.C.', numero: '1128276552', fuente: '' },
  creditValue: 0,
  offers: [],             // respuesta de GetCreditOffersSimulation
  frequency: null,        // frequencyName de la oferta activa
  selectedOffer: null,    // oferta de state.offers que coincide con state.frequency
  selectedFeeCount: null, // número de cuotas elegido
  expandedFeeCount: null, // acordeón: qué cuota tiene el detalle abierto
  otp: ['', '', '', '', '', ''],
  resendSecondsLeft: 0,
  lastCreateResult: null, // respuesta de /api/credit/create
};

let resendInterval = null;
const otpBoxes = Array.from(document.querySelectorAll('.otp-box'));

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

function newTransactionId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mappedDocumentType() {
  return DOCUMENT_TYPE_MAP[state.documento.tipo] || state.documento.tipo;
}

function mappedSource() {
  return SOURCE_BY_FUENTE[state.documento.fuente];
}

// ---------- errores / carga ----------
function showStep1Error(msg) {
  const el = document.getElementById('step1Error');
  el.textContent = msg;
  el.hidden = false;
}
function hideStep1Error() {
  document.getElementById('step1Error').hidden = true;
}

function showStep3Error(msg) {
  const el = document.getElementById('step3Error');
  el.textContent = msg;
  el.hidden = false;
}
function hideStep3Error() {
  document.getElementById('step3Error').hidden = true;
}

function setStep1Loading(loading) {
  const btn = document.getElementById('btnStep1Continuar');
  if (loading) {
    btn.disabled = true;
    btn.textContent = 'Consultando...';
  } else {
    btn.textContent = 'Continuar';
    validateStep1();
  }
}

function setResendLoading(loading) {
  const btn = document.getElementById('btnResend');
  if (loading) {
    btn.disabled = true;
    btn.textContent = 'Enviando código...';
  } else {
    updateResendButton();
  }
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
    enterStep3();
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

  document.getElementById('btnStep1Continuar').disabled = !(numero && fuente && valor > 0);
}

async function handleStep1Continue() {
  state.documento.tipo = document.getElementById('tipoDocumento').value;
  state.documento.numero = document.getElementById('numeroDocumento').value.trim();
  state.documento.fuente = document.getElementById('fuenteSelect').value;
  state.creditValue = getValorCreditoRaw();
  state.transactionId = newTransactionId();
  state.storeId = pickRandomStoreId();

  hideStep1Error();
  setStep1Loading(true);
  try {
    const data = await fetchCreditOffers({
      documentType: mappedDocumentType(),
      documentId: state.documento.numero,
      transactionId: state.transactionId,
      storeId: state.storeId,
      creditValue: state.creditValue,
      source: mappedSource()
    });
    state.offers = data || [];
    goToStep(2);
  } catch (err) {
    showStep1Error(err.message);
  } finally {
    setStep1Loading(false);
  }
}

// ---------- Paso 2: cuotas ----------
function initStep2() {
  document.getElementById('purchaseValue').textContent = formatCurrency(state.creditValue);

  const noOfferCard = document.getElementById('noOfferCard');
  const offerContent = document.getElementById('offerContent');

  if (!state.offers.length) {
    noOfferCard.hidden = false;
    offerContent.hidden = true;
    updateStep2ContinueState();
    return;
  }

  noOfferCard.hidden = true;
  offerContent.hidden = false;

  const select = document.getElementById('frequencySelect');
  select.innerHTML = '';
  state.offers.forEach(offer => {
    const opt = document.createElement('option');
    opt.value = offer.frequencyName;
    opt.textContent = frequencyLabel(offer.frequencyName);
    select.appendChild(opt);
  });

  document.getElementById('frequencyField').hidden = state.offers.length <= 1;

  const monthlyOffer = state.offers.find(o => o.frequencyName.toLowerCase() === 'monthly');
  state.frequency = monthlyOffer ? monthlyOffer.frequencyName : state.offers[0].frequencyName;
  select.value = state.frequency;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;

  updateSelectedOffer();
  renderFeeCards();
  updateStep2ContinueState();
}

function updateSelectedOffer() {
  state.selectedOffer = state.offers.find(o => o.frequencyName === state.frequency) || null;
}

function feeDetailRowsHtml(fee, noInterest) {
  const unitAbbr = fee.interestPeriodAbbreviation || '';
  return `
    <div class="fee-detail-row">
      <span class="fee-detail-label">Interés <span class="info-icon">ⓘ</span></span>
      <span class="fee-detail-value">
        ${noInterest
          ? '<span class="primary-rate">Sin intereses</span>'
          : `<span class="primary-rate">${formatPercent(fee.interestRate)} ${unitAbbr}</span>
             <span class="secondary-rate">${formatPercent(fee.effectiveAnnualRate)} E.A</span>`
        }
      </span>
    </div>
    <div class="fee-detail-row">
      <span class="fee-detail-label">Aval <span class="info-icon">ⓘ</span></span>
      <span class="fee-detail-value">
        <span class="primary-rate">${formatPercent(fee.assurancePercentage, 0)}</span>
      </span>
    </div>
  `;
}

function renderFeeCards() {
  const offer = state.selectedOffer;
  const listEl = document.getElementById('feeListTarjetas');
  listEl.innerHTML = '';
  if (!offer) return;

  const adjective = frequencyUnit(offer.frequencyName);
  const adjectivePlural = adjective + 'es';

  document.getElementById('feesQuestion').textContent =
    `¿En cuántas cuotas ${adjectivePlural} quieres pagar?`;

  offer.fees.forEach(fee => {
    const noInterest = fee.effectiveAnnualRate === 0;
    const isSelected = state.selectedFeeCount === fee.fee;
    const isExpanded = state.expandedFeeCount === fee.fee;

    const card = document.createElement('div');
    card.className = 'fee-card';
    if (noInterest) card.classList.add('no-interest');
    if (isSelected) card.classList.add('selected');
    if (isExpanded) card.classList.add('expanded');

    const label = fee.fee === 1
      ? `1 Cuota ${adjective} de`
      : `${fee.fee} Cuotas ${adjectivePlural} de`;

    card.innerHTML = `
      <div class="fee-card-top">
        <span class="fee-card-label">${label}</span>
        <span class="fee-card-value">${formatCurrency(fee.totalFeeValue)}</span>
      </div>
      ${noInterest ? '<span class="no-interest-badge">Sin intereses</span>' : ''}
    `;

    if (isExpanded) {
      const detail = document.createElement('div');
      detail.className = 'fee-detail';
      detail.innerHTML = feeDetailRowsHtml(fee, noInterest);
      card.appendChild(detail);
    }

    card.addEventListener('click', () => {
      state.selectedFeeCount = fee.fee;
      state.expandedFeeCount = state.expandedFeeCount === fee.fee ? null : fee.fee;
      renderFeeCards();
      updateStep2ContinueState();
    });
    listEl.appendChild(card);
  });
}

function updateStep2ContinueState() {
  document.getElementById('btnStep2Continuar').disabled = state.selectedFeeCount === null;
}

// ---------- Paso 3: OTP ----------
function updateOtpConfirmState() {
  const complete = state.otp.every(d => d !== '');
  document.getElementById('btnConfirmarCredito').disabled = !complete;
}

async function enterStep3() {
  state.otp = ['', '', '', '', '', ''];
  otpBoxes.forEach(b => { b.value = ''; });
  updateOtpConfirmState();
  hideStep3Error();
  await requestNewToken();
  setTimeout(() => otpBoxes[0].focus(), 50);
}

async function requestNewToken() {
  clearInterval(resendInterval);
  hideStep3Error();
  setResendLoading(true);
  try {
    const data = await requestCreditToken({
      creditValue: state.creditValue,
      storeId: state.storeId,
      typeDocument: mappedDocumentType(),
      idDocument: state.documento.numero,
      source: mappedSource(),
      creditOfferId: state.selectedOffer.creditOfferId,
      fees: state.selectedFeeCount,
      transactionId: state.transactionId
    });
    const seconds = (data.token && typeof data.token.remainingSeconds === 'number')
      ? data.token.remainingSeconds
      : (data.totalTime || 36);
    startResendTimer(seconds);
  } catch (err) {
    showStep3Error(err.message);
    startResendTimer(0);
  } finally {
    setResendLoading(false);
  }
}

function startResendTimer(seconds) {
  state.resendSecondsLeft = seconds || 0;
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
    const m = Math.floor(state.resendSecondsLeft / 60);
    const s = String(state.resendSecondsLeft % 60).padStart(2, '0');
    btn.textContent = `Solicitar nuevo código ${m}:${s}`;
    btn.disabled = true;
    btn.classList.remove('enabled');
  } else {
    btn.textContent = 'Solicitar nuevo código';
    btn.disabled = false;
    btn.classList.add('enabled');
  }
}

// ---------- Paso 4: resumen ----------
function renderSummary() {
  const result = state.lastCreateResult;
  if (!result) return;
  document.getElementById('summaryFrequency').textContent = frequencyLabel(state.frequency);
  document.getElementById('summaryFeeCount').textContent = result.fees;
  document.getElementById('summaryFeeValue').textContent = formatCurrency(result.totalFeeValue);
  document.getElementById('summaryTotal').textContent = formatCurrency(result.totalPaymentValue);
  document.getElementById('summaryRef').textContent = result.creditNumber ?? result.creditId;
}

// ---------- reset ----------
function resetWizard() {
  state.documento = { tipo: 'C.C.', numero: '1128276552', fuente: '' };
  state.creditValue = 0;
  state.transactionId = null;
  state.storeId = null;
  state.offers = [];
  state.frequency = null;
  state.selectedOffer = null;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;
  state.otp = ['', '', '', '', '', ''];
  state.lastCreateResult = null;

  document.getElementById('tipoDocumento').value = 'C.C.';
  document.getElementById('numeroDocumento').value = '1128276552';
  document.getElementById('fuenteSelect').value = '';
  document.getElementById('valorCredito').value = '';
  hideStep1Error();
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

document.getElementById('btnStep1Continuar').addEventListener('click', handleStep1Continue);

document.getElementById('frequencySelect').addEventListener('change', (e) => {
  state.frequency = e.target.value;
  state.selectedFeeCount = null;
  state.expandedFeeCount = null;
  updateSelectedOffer();
  renderFeeCards();
  updateStep2ContinueState();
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
  if (state.resendSecondsLeft <= 0) requestNewToken();
});

document.getElementById('btnStep3Volver').addEventListener('click', () => goToStep(2));

document.getElementById('btnConfirmarCredito').addEventListener('click', async function () {
  if (state.otp.some(d => d === '')) return;
  hideStep3Error();
  this.disabled = true;
  this.textContent = 'Confirmando...';
  try {
    const data = await createCredit({
      typeDocument: mappedDocumentType(),
      idDocument: state.documento.numero,
      creditValue: state.creditValue,
      fees: state.selectedFeeCount,
      source: 1,
      token: state.otp.join(''),
      storeId: state.storeId,
      userId: state.documento.numero,
      seller: state.documento.numero,
      userName: state.documento.numero,
      authMethod: 1,
      creditRiskLevel: '1',
      creditOfferId: state.selectedOffer.creditOfferId,
      transactionId: state.transactionId
    });
    state.lastCreateResult = data;
    clearInterval(resendInterval);
    goToStep(4);
  } catch (err) {
    showStep3Error(err.message);
  } finally {
    this.textContent = 'Confirmar crédito';
    updateOtpConfirmState();
  }
});

document.getElementById('btnVolverTiendaFinal').addEventListener('click', resetWizard);

// ---------- init ----------
validateStep1();
goToStep(1);
