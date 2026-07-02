// Etiquetas en español para cada frecuencia de pago.
const FREQUENCY_LABELS = {
  "weekly": "Semanal",
  "Biweekly": "Quincenal",
  "Monthly": "Mensual"
};

// Unidad de tiempo usada en el texto "N Cuota(s) ___ de $X".
const FREQUENCY_UNIT = {
  "weekly": "semanal",
  "Biweekly": "quincenal",
  "Monthly": "mensual"
};

// Periodos por año, usados para anualizar la tasa periódica de ejemplo.
const PERIODS_PER_YEAR = {
  "weekly": 52,
  "Biweekly": 24,
  "Monthly": 12
};

// Tasa periódica de ejemplo (no viene en las matrices, se reutiliza la que
// ya traía el JSON de simulación original) y porcentaje de aval de ejemplo.
const DEMO_PERIOD_RATE = {
  "weekly": 0.005,
  "Biweekly": 0.0105,
  "Monthly": 0.021
};
const DEMO_ASSURANCE_PERCENTAGE = 0.13;

// Matrices de crédito por fuente: rangos de monto -> cuotas máximas,
// cuántas de esas cuotas son sin interés, y frecuencias disponibles.
const CREDIT_MATRIX = {
  sistecredito: [
    { montoDesde: 10000, montoHasta: 299999, maxCuotas: 4, cuotasSinInteres: 0, frecuencias: ['Biweekly', 'Monthly'] },
    { montoDesde: 300000, montoHasta: 499999, maxCuotas: 6, cuotasSinInteres: 0, frecuencias: ['Monthly'] },
    { montoDesde: 500000, montoHasta: 1999999, maxCuotas: 8, cuotasSinInteres: 0, frecuencias: ['Monthly'] },
    { montoDesde: 2000000, montoHasta: null, maxCuotas: 12, cuotasSinInteres: 0, frecuencias: ['Monthly'] }
  ],
  sistetienda: [
    { montoDesde: 10000, montoHasta: 60000, maxCuotas: 2, cuotasSinInteres: 0, frecuencias: ['weekly', 'Biweekly'] },
    { montoDesde: 60001, montoHasta: 150000, maxCuotas: 4, cuotasSinInteres: 0, frecuencias: ['weekly', 'Biweekly', 'Monthly'] },
    { montoDesde: 150001, montoHasta: 300000, maxCuotas: 6, cuotasSinInteres: 0, frecuencias: ['weekly', 'Biweekly', 'Monthly'] },
    { montoDesde: 300001, montoHasta: null, maxCuotas: 8, cuotasSinInteres: 0, frecuencias: ['weekly', 'Biweekly', 'Monthly'] }
  ],
  luegopago: [
    { montoDesde: 10000, montoHasta: 299999, maxCuotas: 4, cuotasSinInteres: 4, frecuencias: ['Biweekly', 'Monthly'] },
    { montoDesde: 300000, montoHasta: 499999, maxCuotas: 6, cuotasSinInteres: 4, frecuencias: ['Monthly'] },
    { montoDesde: 500000, montoHasta: 1999999, maxCuotas: 8, cuotasSinInteres: 4, frecuencias: ['Monthly'] },
    { montoDesde: 2000000, montoHasta: null, maxCuotas: 12, cuotasSinInteres: 4, frecuencias: ['Monthly'] }
  ]
};
