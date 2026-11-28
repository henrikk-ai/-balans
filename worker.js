/* Balans 6.1 Cloudflare Worker — complete replacement.
 * AI meal photos, Apple subscription lookup, Swedish Food Agency.
 * No user photo persistence in Worker KV/D1.
 * IMPORTANT: Apple JWS is decoded ONLY from Apple's authenticated HTTPS API response;
 * cryptographic JWS chain verification is not implemented. See README.
 */
const MAX_BODY_BYTES = 2_000_000;
const MAX_IMAGE_CHARS = 1_500_000;
const SLV_BASE = 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1';
const PREMIUM_PRODUCT = 'se.kusing.balans.premium.monthly';
const PREMIUM_BUNDLE = 'se.kusing.balans';
let slvListCache = null;
let slvListUntil = 0;

// Native Capacitor iOS uses capacitor://localhost as its Origin.
// Keep the GitHub Pages origin for the existing PWA.
function allowedOrigins(env) {
  const configured = String(env.ALLOWED_ORIGIN || 'https://henrikk-ai.github.io').trim();
  return new Set([configured, 'capacitor://localhost']);
}
function cors(env, origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    // Filled from the browser's preflight request for trusted app origins.
    'Access-Control-Allow-Headers': 'Content-Type, X-Balans-Code, Authorization, Accept',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  };
  if (allowedOrigins(env).has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}
function json(value, status, headers) {
  return new Response(JSON.stringify(value), {
    status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
function validImage(value) {
  return typeof value === 'string' && value.length < MAX_IMAGE_CHARS &&
    /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value);
}
function parseMeal(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  const m = JSON.parse(cleaned);
  return {
    name: String(m.name || '').slice(0, 300),
    calories: Math.max(0, Math.min(10000, Number(m.calories) || 0)),
    protein: Math.max(0, Math.min(500, Number(m.protein) || 0)),
    carbs: Math.max(0, Math.min(1000, Number(m.carbs) || 0)),
    fat: Math.max(0, Math.min(500, Number(m.fat) || 0)),
    caveat: String(m.caveat || 'Uppskattning utifrån foto, kontrollera portionen.').slice(0, 400),
  };
}
function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function encodePart(value) {
  return b64url(new TextEncoder().encode(JSON.stringify(value)));
}
async function appleJwt(env) {
  if (!env.APPLE_ISSUER_ID || !env.APPLE_KEY_ID || !env.APPLE_PRIVATE_KEY) {
    throw new Error('Missing Apple API credentials');
  }
  const pem = String(env.APPLE_PRIVATE_KEY).replace(/\\n/g, '\n');
  const base64 = pem.replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '').replace(/\s/g, '');
  const der = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  console.log('Apple JWT diagnostics', {
  issuer: JSON.stringify(env.APPLE_ISSUER_ID),
  keyId: JSON.stringify(env.APPLE_KEY_ID),
  bundle: PREMIUM_BUNDLE,
  time: new Date().toISOString(),
  expires: new Date((now + 300) * 1000).toISOString()
});
  const unsigned = encodePart({ alg: 'ES256', kid: env.APPLE_KEY_ID, typ: 'JWT' }) + '.' +
    encodePart({ iss: env.APPLE_ISSUER_ID, iat: now, exp: now + 300,
      aud: 'appstoreconnect-v1', bid: PREMIUM_BUNDLE });
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' },
    key, new TextEncoder().encode(unsigned));
  return unsigned + '.' + b64url(new Uint8Array(signature));
}
// Decodes a JWS supplied by the trusted Apple HTTPS endpoint, NOT a client-supplied JWS.
function decodeApplePayload(jws) {
  const parts = String(jws || '').split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), c => c.charCodeAt(0))));
  } catch { return null; }
}
async function appleSubscriptionRequest(host, transactionId, token) {
  const endpoint = host + '/inApps/v1/subscriptions/' + encodeURIComponent(transactionId);
  const response = await fetch(endpoint, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  // Apple may return a 404 with an API error code for sandbox-only transactions.
  if (response.status === 404) return { notFound: true };
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const code = Number(err.errorCode);
    if (code === 4040010 || code === 4040005) return { notFound: true };
    throw new Error('Apple API HTTP ' + response.status);
  }
  return { result: await response.json() };
}
async function verifyPremium(env, transactionId) {
  if (!/^\d{5,30}$/.test(String(transactionId || ''))) return false;
  const token = await appleJwt(env);
  const hosts = [
  'https://api.storekit-sandbox.apple.com',
  'https://api.storekit.apple.com',
];
  for (const host of hosts) {
    const response = await appleSubscriptionRequest(host, String(transactionId), token);
    if (response.notFound) continue;
    const data = response.result;
    for (const group of (Array.isArray(data.data) ? data.data : [])) {
      for (const entry of (Array.isArray(group.lastTransactions) ? group.lastTransactions : [])) {
        // Apple status 1 = active, 4 = billing grace period.
        if (![1, 4].includes(Number(entry.status))) continue;
        const tx = decodeApplePayload(entry.signedTransactionInfo);
        if (!tx || tx.bundleId !== PREMIUM_BUNDLE || tx.productId !== PREMIUM_PRODUCT) continue;
        if (tx.revocationDate || !Number.isFinite(Number(tx.expiresDate)) ||
            Number(tx.expiresDate) <= Date.now()) continue;
        // Verify that the returned subscription belongs to the requested original transaction.
        if (String(tx.originalTransactionId || '') !== String(transactionId) &&
            String(tx.transactionId || '') !== String(transactionId)) continue;
        return true;
      }
    }
    return false;
  }
  return false;
}
async function openai(env, messages, maxTokens) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY,
      'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.OPENAI_MODEL || 'gpt-4.1-mini',
      messages, max_tokens: maxTokens, temperature: 0.3 }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('AI HTTP ' + response.status);
  return data.choices?.[0]?.message?.content || '';
}
async function slvJson(path) {
  const response = await fetch(SLV_BASE + path, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('SLV HTTP ' + response.status);
  return response.json();
}
async function slvList() {
  if (slvListCache && Date.now() < slvListUntil) return slvListCache;
  const all = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const page = await slvJson('/livsmedel?offset=' + offset + '&limit=500&sprak=1');
    const items = Array.isArray(page) ? page :
      (page.livsmedel || page.livsmedelLista || page.items || page.resultat || []);
    if (!Array.isArray(items)) throw new Error('Okänt SLV-listformat');
    all.push(...items);
    if (items.length < 500) break;
  }
  slvListCache = all.map(x => ({
    id: Number(x.nummer ?? x.Nummer), name: String(x.namn ?? x.Namn ?? ''),
  })).filter(x => Number.isInteger(x.id) && x.id > 0 && x.name);
  slvListUntil = Date.now() + 6 * 60 * 60 * 1000;
  return slvListCache;
}
function slvNutrients(rows) {
  if (!Array.isArray(rows)) throw new Error('Okänt näringsformat');
  const code = x => String(x.euroFIRkod ?? x.EuroFIRkod ?? '').toUpperCase();
  const name = x => String(x.namn ?? x.Namn ?? '');
  const unit = x => String(x.enhet ?? x.Enhet ?? x.unit ?? x.Unit ?? '').trim().toLowerCase();
  const number = x => {
    if (!x) return null;
    const raw = x.varde ?? x.Varde;
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(String(raw).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const by = (codes, patterns) => number(
    rows.find(x => codes.includes(code(x))) ||
    rows.find(x => patterns.some(p => p.test(name(x))))
  );
  const isKcal = x => /kcal|kilokalori/i.test(name(x)) || /kcal|kilokalori/i.test(unit(x));
  const isKj = x => /\bkj\b|kilojoule/i.test(name(x)) || /\bkj\b|kilojoule/i.test(unit(x));
  const kcalRow = rows.find(x => /energi/i.test(name(x)) && isKcal(x)) ||
    rows.find(x => code(x) === 'ENERCC' && !isKj(x));
  const kjRow = rows.find(x => /energi/i.test(name(x)) && isKj(x)) ||
    rows.find(x => code(x) === 'ENERC' && !isKcal(x));
  const kcal = number(kcalRow), kj = number(kjRow);
  return {
    calories: kcal !== null ? kcal : kj !== null ? Math.round(kj / 4.184 * 10) / 10 : null,
    protein: by(['PROT'], [/^Protein/i]),
    carbs: by(['CHOAVL'], [/^Kolhydrater/i]),
    fat: by(['FAT'], [/^Fett(,|$| )/i]),
  };
}
async function handleSlv(req, env, headers, url) {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405, headers);
  if (!env.FAMILY_CODE || req.headers.get('X-Balans-Code') !== env.FAMILY_CODE)
    return json({ error: 'Fel åtkomstkod' }, 401, headers);
  try {
    if (url.pathname === '/api/slv/search') {
      const q = String(url.searchParams.get('q') || '').trim().toLocaleLowerCase('sv');
      if (q.length < 2 || q.length > 100)
        return json({ error: 'Ange 2-100 tecken' }, 400, headers);
      const foods = await slvList();
      return json(foods.filter(x => x.name.toLocaleLowerCase('sv').includes(q)).slice(0, 25), 200, headers);
    }
    const match = url.pathname.match(/^\/api\/slv\/nutrients\/(\d{1,7})$/);
    if (match) {
      const id = Number(match[1]);
      const foods = await slvList();
      if (!foods.some(x => x.id === id))
        return json({ error: 'Livsmedlet hittades inte' }, 404, headers);
      const rows = await slvJson('/livsmedel/' + id + '/naringsvarden?sprak=1');
      return json(slvNutrients(rows), 200, headers);
    }
    return json({ error: 'Not found' }, 404, headers);
  } catch {
    return json({ error: 'Livsmedelsverkets tjänst kunde inte nås. Försök igen senare.' }, 502, headers);
  }
}
async function handleAi(req, env, headers) {
 if (!env.OPENAI_API_KEY)
  return json({ error: 'Servern saknar säkra inställningar' }, 503, headers);
  if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY_BYTES)
    return json({ error: 'För stor begäran' }, 413, headers);
  let body;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES)
      return json({ error: 'För stor begäran' }, 413, headers);
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Ogiltig JSON' }, 400, headers);
  }
  try {
    // Legacy coach endpoint retained for compatibility, but should be removed if unused.
    if (body?.type === 'coach') {
      return json({ error: 'AI-coach är inaktiverad' }, 403, headers);
    }

    if (body?.type !== 'photo') return json({ error: 'Okänd begäran' }, 400, headers);
    if (!validImage(body.image))
      return json({ error: 'Välj ett JPEG-, PNG- eller WebP-foto under cirka 1 MB' }, 400, headers);
    let authorized;
    try {
  authorized = await verifyPremium(
    env,
    req.headers.get('X-Balans-Transaction') || body.transactionId
  );
}
    catch (err) {
  console.error('Balans Premium error:', err.name, err.message);
  return json({
    error: 'Premium-kontrollen kunde inte nå Apple. Försök igen.'
  }, 503, headers);
}
    if (!authorized) return json({ error: 'Balans Premium krävs för AI-fotoanalys.' }, 403, headers);
    const answer = await openai(env, [
      { role: 'system', content: 'Analysera matfotot. Svara ENDAST med ett JSON-objekt: {"name":"kort beskrivning på svenska","calories":tal,"protein":tal,"carbs":tal,"fat":tal,"caveat":"kort osäkerhetsnotis"}. Alla näringsvärden är ungefärliga för hela den synliga portionen. Beskriv portionsosäkerhet. Om inte mat: name tom sträng.' },
      { role: 'user', content: [
        { type: 'text', text: 'Uppskatta synlig mat och näringsvärden. Resultatet kommer granskas manuellt.' },
        { type: 'image_url', image_url: { url: body.image, detail: 'low' } },
      ] },
    ], 350);
    const meal = parseMeal(answer);
    if (!meal.name) return json({ error: 'Ingen tydlig mat kunde identifieras' }, 422, headers);
    return json({ meal }, 200, headers);
  } catch {
    return json({ error: 'AI-anropet misslyckades. Kontrollera nyckel, modell och API-kredit.' }, 502, headers);
  }
}
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const originAllowed = allowedOrigins(env).has(origin);
    const headers = cors(env, origin);
    if (req.method === 'OPTIONS') {
      const requestedMethod = req.headers.get('Access-Control-Request-Method') || '';
      const requestedHeaders = req.headers.get('Access-Control-Request-Headers') || '';
      // Only reflect preflight headers to an explicitly trusted app origin.
      // Header names are validated to avoid malformed response headers.
      if (originAllowed && requestedHeaders && requestedHeaders.length <= 1024 &&
          requestedHeaders.split(',').every(h => /^[A-Za-z0-9-]+$/.test(h.trim()))) {
        headers['Access-Control-Allow-Headers'] = requestedHeaders;
      }
      console.log('Balans preflight', JSON.stringify({
        origin, requestedMethod, requestedHeaders,
        allowed: originAllowed,
        responseAllowOrigin: headers['Access-Control-Allow-Origin'] || null,
        responseAllowHeaders: headers['Access-Control-Allow-Headers'],
      }));
      return new Response(null, { status: originAllowed ? 204 : 403, headers });
    }
    console.log('Balans request', req.method, new URL(req.url).pathname, 'origin:', origin);
    const url = new URL(req.url);
    if (url.pathname === '/health' && req.method === 'GET')
      return json({ ok: true, service: 'balans-ai-v6.1-premium' }, 200, headers);
    if (url.pathname !== '/api/ai' && !url.pathname.startsWith('/api/slv/'))
      return json({ error: 'Not found' }, 404, headers);
    if (!originAllowed) return json({ error: 'Otillåtet ursprung' }, 403, headers);
    if (url.pathname.startsWith('/api/slv/')) return handleSlv(req, env, headers, url);
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, headers);
    return handleAi(req, env, headers);
  },
};
