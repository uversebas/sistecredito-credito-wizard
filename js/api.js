// Llamadas reales a los 3 servicios de crédito (entorno STG).

async function parseApiResponse(res) {
  let body;
  try {
    body = await res.json();
  } catch (e) {
    throw new Error('El servidor no devolvió una respuesta válida.');
  }
  if (!res.ok || body.errorCode) {
    const friendly = API_ERROR_MESSAGES[body.errorCode];
    throw new Error(friendly || body.message || `Error del servicio (código ${body.errorCode ?? res.status}).`);
  }
  return body.data;
}

// POST /api/CreditSimulator/GetCreditOffersSimulation
async function fetchCreditOffers({ documentType, documentId, transactionId, storeId, creditValue, source }) {
  const res = await fetch(API_BASE.simulator, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentType, documentId, transactionId, storeId, creditValue, source })
  });
  return parseApiResponse(res);
}

// GET /api/credit/getCreditToken
async function requestCreditToken({ creditValue, storeId, typeDocument, idDocument, source, creditOfferId, fees, transactionId }) {
  const url = new URL(API_BASE.token, window.location.origin);
  url.searchParams.set('creditValue', creditValue);
  url.searchParams.set('storeId', storeId);
  url.searchParams.set('typeDocument', typeDocument);
  url.searchParams.set('idDocument', idDocument);
  url.searchParams.set('source', source);
  url.searchParams.set('creditOfferId', creditOfferId);
  url.searchParams.set('fees', fees);
  url.searchParams.set('transactionId', transactionId);
  url.searchParams.set('destination', 1);

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      country: 'co',
      SCOrigen: 'Qa',
      SCLocation: '6.1766869,-75.5858772'
    }
  });
  return parseApiResponse(res);
}

// POST /api/credit/create
async function createCredit({
  typeDocument, idDocument, creditValue, fees, source, token, storeId,
  userId, seller, userName, authMethod, creditRiskLevel, creditOfferId, transactionId
}) {
  const res = await fetch(API_BASE.create, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      country: 'co',
      SCOrigen: 'Qa',
      SCLocation: '6.1766869,-75.5858772'
    },
    body: JSON.stringify({
      typeDocument, idDocument, creditValue, fees, source, token, storeId,
      userId, seller, products: null, authMethod, userName, creditRiskLevel,
      creditOfferId, transactionId
    })
  });
  return parseApiResponse(res);
}
