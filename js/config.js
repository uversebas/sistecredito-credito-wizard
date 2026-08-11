// Configuración del entorno STG para los servicios reales de crédito.
// Las URLs apuntan al proxy local (server.js) en vez de al dominio real,
// para evitar el bloqueo CORS del navegador contra sistecreditocloud.com.
const API_BASE = {
  simulator: '/proxy/simulator/api/CreditSimulator/GetCreditOffersSimulation',
  token: '/proxy/credits/api/credit/getCreditToken',
  create: '/proxy/credits/api/credit/create'
};

// Tiendas de prueba (Performance) disponibles en STG. Se elige una al azar
// al iniciar cada proceso y se reutiliza en las 3 llamadas de esa prueba.
const STORE_IDS = [
  '1E780E0C-D3A4-47D2-99C2-42C9E0D2066B', // Tienda Offer Performace 9906
  '3FF47C26-7759-4868-BF4D-2D93E14D10E0', // Tienda Offer Performace 9912
  '80BB04AC-83D9-457D-BA32-6E46D58B38DE', // Tienda Offer Performace 9907
  '86BED749-D953-49E4-8BF0-3C30F4FC7ED8', // Tienda Offer Performace 9910
  '9242E2D4-12C9-46A8-873B-C7608E7C6122', // Tienda Offer Performace 9908
  '9D1FC99F-2244-48F7-A2A1-74A3EE0B15A3', // Tienda Offer Performace 9911
  'CA7DEDD9-1C39-4B75-A98F-ED1E4EAC646D'  // Tienda Offer Performace 9909
];

function pickRandomStoreId() {
  return STORE_IDS[Math.floor(Math.random() * STORE_IDS.length)];
}

// Valor de "source" esperado por los servicios, según la fuente elegida en el paso 1.
const SOURCE_BY_FUENTE = {
  sistecredito: 1,
  sistetienda: 7,
  luegopago: 6
};

// Mensajes amigables para códigos de error conocidos de los servicios de crédito.
const API_ERROR_MESSAGES = {
  1104: 'No se encontró una oferta para su solicitud.'
};

// El wizard usa "C.C." / "C.E." y el backend espera "CC" / "CE" (sin puntos).
const DOCUMENT_TYPE_MAP = {
  'C.C.': 'CC',
  'C.E.': 'CE',
  'PAS': 'PAS',
  'PPT': 'PPT'
};

// Etiquetas en español para cada frecuencia de pago devuelta por el simulador.
const FREQUENCY_LABELS = {
  Weekly: 'Semanal',
  Biweekly: 'Quincenal',
  Monthly: 'Mensual'
};

// Unidad de tiempo usada en el texto "N Cuota(s) ___ de $X".
const FREQUENCY_UNIT = {
  Weekly: 'semanal',
  Biweekly: 'quincenal',
  Monthly: 'mensual'
};

function normalizeFrequencyKey(frequencyName) {
  return frequencyName ? frequencyName.charAt(0).toUpperCase() + frequencyName.slice(1).toLowerCase() : frequencyName;
}

function frequencyLabel(frequencyName) {
  return FREQUENCY_LABELS[normalizeFrequencyKey(frequencyName)] || frequencyName;
}

function frequencyUnit(frequencyName) {
  return FREQUENCY_UNIT[normalizeFrequencyKey(frequencyName)] || (frequencyName || '').toLowerCase();
}
