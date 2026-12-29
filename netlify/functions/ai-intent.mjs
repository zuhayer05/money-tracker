const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MAX_MESSAGE_LENGTH = 500;

export const ALLOWED_INTENTS = new Set([
  'query_summary',
  'add_transaction',
  'delete_transaction',
  'record_repayment',
  'record_borrow_repayment',
  'save_budget_settings',
  'add_monthly_allowance',
  'add_planned_expense',
  'remove_planned_expense',
  'set_rate_mode',
  'set_manual_rate',
  'set_currency_pair',
  'unknown',
]);

export const ALLOWED_QUERY_TOPICS = new Set([
  'today_expenses',
  'month_expenses',
  'month_income',
  'balance',
  'budget',
  'debts',
  'overview',
]);

export const ALLOWED_LANGUAGES = new Set(['bn', 'banglish', 'en', 'zh']);

export const ALLOWED_TX_TYPES = new Set(['expense', 'income', 'loan', 'borrow']);

export const ALLOWED_CURRENCIES = new Set([
  'RMB', 'BDT', 'USD', 'EUR', 'GBP', 'INR', 'JPY', 'KRW', 'AED', 'SAR',
  'MYR', 'SGD', 'PKR', 'NPR', 'LKR', 'THB', 'HKD', 'CAD', 'AUD', 'TRY', 'RUB',
]);

const ALLOWED_RATE_MODES = new Set(['auto', 'manual']);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH_RE = /^\d{4}-\d{2}$/;

function readEnv(env, key) {
  const fromArg = env && typeof env[key] === 'string' ? env[key].trim() : '';
  if (fromArg) return fromArg;
  if (env === process.env && globalThis.Netlify && globalThis.Netlify.env && typeof globalThis.Netlify.env.get === 'function') {
    const fromNetlify = String(globalThis.Netlify.env.get(key) || '').trim();
    if (fromNetlify) return fromNetlify;
  }
  return '';
}

function getCorsHeaders(request, env = process.env) {
  const origin = request.headers.get('origin') || '';
  const allowlist = readEnv(env, 'ALLOWED_ORIGINS')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origin || !allowlist.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    Vary: 'Origin',
  };
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidIsoDate(s) {
  if (typeof s !== 'string' || !ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidIsoMonth(s) {
  if (typeof s !== 'string' || !ISO_MONTH_RE.test(s)) return false;
  const m = Number(s.split('-')[1]);
  return m >= 1 && m <= 12;
}

function cleanString(v, maxLen = 120) {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function parsePositiveNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function parseNonNegativeNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function sanitizeData(intent, rawData) {
  if (!isPlainObject(rawData)) {
    return { ok: false, error: 'invalid_data', message: 'data must be a JSON object.' };
  }
  const out = {};

  const copyCurrency = (key) => {
    if (rawData[key] === undefined || rawData[key] === null || rawData[key] === '') return true;
    const code = String(rawData[key]).trim().toUpperCase();
    const mapped = code === 'CNY' ? 'RMB' : code;
    if (!ALLOWED_CURRENCIES.has(mapped)) return false;
    out[key] = mapped;
    return true;
  };

  if (intent === 'add_transaction') {
    if (rawData.type !== undefined) {
      if (!ALLOWED_TX_TYPES.has(rawData.type)) {
        return { ok: false, error: 'invalid_tx_type', message: 'Unsupported transaction type.' };
      }
      out.type = rawData.type;
    }
    if (rawData.amount !== undefined && rawData.amount !== null) {
      const amt = parsePositiveNumber(rawData.amount);
      if (amt === undefined) return { ok: false, error: 'invalid_amount', message: 'amount must be > 0.' };
      out.amount = amt;
    }
    if (rawData.date !== undefined && rawData.date !== null && rawData.date !== '') {
      if (!isValidIsoDate(rawData.date)) return { ok: false, error: 'invalid_date', message: 'date must be YYYY-MM-DD.' };
      out.date = rawData.date;
    }
    if (!copyCurrency('currency')) return { ok: false, error: 'invalid_currency', message: 'Unsupported currency.' };
    const category = cleanString(rawData.category, 60);
    if (category) out.category = category;
    const note = cleanString(rawData.note, 200);
    if (note) out.note = note;
    const person = cleanString(rawData.person, 80);
    if (person) out.person = person;
    return { ok: true, data: out };
  }

  if (intent === 'delete_transaction') {
    if (rawData.id !== undefined && rawData.id !== null) {
      const id = parsePositiveNumber(rawData.id);
      if (id === undefined) return { ok: false, error: 'invalid_id', message: 'id must be a positive number.' };
      out.id = id;
    }
    return { ok: true, data: out };
  }

  if (intent === 'record_repayment' || intent === 'record_borrow_repayment') {
    const person = cleanString(rawData.person, 80);
    if (person) out.person = person;
    if (rawData.amount !== undefined && rawData.amount !== null) {
      const amt = parsePositiveNumber(rawData.amount);
      if (amt === undefined) return { ok: false, error: 'invalid_amount', message: 'amount must be > 0.' };
      out.amount = amt;
    }
    if (rawData.date !== undefined && rawData.date !== null && rawData.date !== '') {
      if (!isValidIsoDate(rawData.date)) return { ok: false, error: 'invalid_date', message: 'date must be YYYY-MM-DD.' };
      out.date = rawData.date;
    }
    return { ok: true, data: out };
  }

  if (intent === 'save_budget_settings') {
    if (!copyCurrency('currency')) return { ok: false, error: 'invalid_currency', message: 'Unsupported currency.' };
    if (rawData.income !== undefined && rawData.income !== null) {
      const inc = parseNonNegativeNumber(rawData.income);
      if (inc === undefined) return { ok: false, error: 'invalid_income', message: 'income must be >= 0.' };
      out.income = inc;
    }
    if (rawData.goal !== undefined && rawData.goal !== null) {
      const goal = parseNonNegativeNumber(rawData.goal);
      if (goal === undefined) return { ok: false, error: 'invalid_goal', message: 'goal must be >= 0.' };
      out.goal = goal;
    }
    if (rawData.rate !== undefined && rawData.rate !== null) {
      const rate = parsePositiveNumber(rawData.rate);
      if (rate === undefined) return { ok: false, error: 'invalid_rate', message: 'rate must be > 0.' };
      out.rate = rate;
    }
    if (rawData.month !== undefined && rawData.month !== null && rawData.month !== '') {
      if (!isValidIsoMonth(rawData.month)) return { ok: false, error: 'invalid_month', message: 'month must be YYYY-MM.' };
      out.month = rawData.month;
    }
    return { ok: true, data: out };
  }

  if (intent === 'add_monthly_allowance') {
    if (rawData.month !== undefined && rawData.month !== null && rawData.month !== '') {
      if (!isValidIsoMonth(rawData.month)) return { ok: false, error: 'invalid_month', message: 'month must be YYYY-MM.' };
      out.month = rawData.month;
    }
    return { ok: true, data: out };
  }

  if (intent === 'add_planned_expense') {
    const name = cleanString(rawData.name, 60);
    if (name) out.name = name;
    if (rawData.amount !== undefined && rawData.amount !== null) {
      const amt = parsePositiveNumber(rawData.amount);
      if (amt === undefined) return { ok: false, error: 'invalid_amount', message: 'amount must be > 0.' };
      out.amount = amt;
    }
    return { ok: true, data: out };
  }

  if (intent === 'remove_planned_expense') {
    const name = cleanString(rawData.name, 60);
    if (name) out.name = name;
    return { ok: true, data: out };
  }

  if (intent === 'set_rate_mode') {
    if (rawData.mode !== undefined) {
      if (!ALLOWED_RATE_MODES.has(rawData.mode)) {
        return { ok: false, error: 'invalid_mode', message: 'mode must be auto or manual.' };
      }
      out.mode = rawData.mode;
    }
    return { ok: true, data: out };
  }

  if (intent === 'set_manual_rate') {
    if (rawData.rate !== undefined && rawData.rate !== null) {
      const rate = parsePositiveNumber(rawData.rate);
      if (rate === undefined) return { ok: false, error: 'invalid_rate', message: 'rate must be > 0.' };
      out.rate = rate;
    }
    if (!copyCurrency('from') || !copyCurrency('to')) {
      return { ok: false, error: 'invalid_currency', message: 'Unsupported currency.' };
    }
    return { ok: true, data: out };
  }

  if (intent === 'set_currency_pair') {
    if (!copyCurrency('mainCur') || !copyCurrency('secondCur')) {
      return { ok: false, error: 'invalid_currency', message: 'Unsupported currency.' };
    }
    if (out.mainCur && out.secondCur && out.mainCur === out.secondCur) {
      return { ok: false, error: 'same_currency', message: 'mainCur and secondCur must differ.' };
    }
    return { ok: true, data: out };
  }

  if (intent === 'query_summary') {
    const topic = String(rawData.topic || 'overview').trim();
    if (!ALLOWED_QUERY_TOPICS.has(topic)) {
      return { ok: false, error: 'invalid_topic', message: 'Unsupported query topic.' };
    }
    out.topic = topic;
    if (rawData.date !== undefined && rawData.date !== null && rawData.date !== '') {
      if (!isValidIsoDate(rawData.date)) return { ok: false, error: 'invalid_date', message: 'date must be YYYY-MM-DD.' };
      out.date = rawData.date;
    }
    if (rawData.month !== undefined && rawData.month !== null && rawData.month !== '') {
      if (!isValidIsoMonth(rawData.month)) return { ok: false, error: 'invalid_month', message: 'month must be YYYY-MM.' };
      out.month = rawData.month;
    }
    return { ok: true, data: out };
  }

  return { ok: true, data: {} };
}

/**
 * Strictly validate Gemini's JSON output.
 * Never trusts AI-supplied confirmation/execution flags.
 */
export function validateIntentPayload(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'invalid_payload', message: 'Response must be a JSON object.' };
  }
  const intent = String(raw.intent || '').trim();
  if (!ALLOWED_INTENTS.has(intent)) {
    return { ok: false, error: 'unsupported_intent', message: 'Unsupported intent.' };
  }
  const lang = String(raw.detected_language || '').trim().toLowerCase();
  if (!ALLOWED_LANGUAGES.has(lang)) {
    return { ok: false, error: 'invalid_language', message: 'Unsupported detected_language.' };
  }
  if (!Array.isArray(raw.missing_fields) || !raw.missing_fields.every((f) => typeof f === 'string')) {
    return { ok: false, error: 'invalid_missing_fields', message: 'missing_fields must be a string array.' };
  }

  const sanitized = sanitizeData(intent, raw.data);
  if (!sanitized.ok) return sanitized;

  return {
    ok: true,
    value: {
      intent,
      detected_language: lang,
      data: sanitized.data,
      missing_fields: raw.missing_fields.map((f) => f.trim()).filter(Boolean).slice(0, 10),
      // Server-enforced: every mutating intent ALWAYS requires explicit user confirmation.
      // Read-only intents (query_summary, unknown) never mutate data.
      requires_confirmation: intent !== 'unknown' && intent !== 'query_summary',
    },
  };
}

/**
 * Verify the caller's Supabase JWT using the Auth user endpoint.
 * Uses only the publishable/anon key — never service_role.
 */
export async function verifySupabaseJwt(authHeader, fetchImpl = fetch, env = process.env) {
  if (!authHeader || !/^Bearer\s+.+$/i.test(authHeader)) {
    return { ok: false, status: 401, error: 'missing_token', message: 'Authorization Bearer token required.' };
  }
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const supabaseUrl = readEnv(env, 'SUPABASE_URL').replace(/\/+$/, '');
  const publishableKey = readEnv(env, 'SUPABASE_PUBLISHABLE_KEY');
  const anonKey = readEnv(env, 'SUPABASE_ANON_KEY');
  const supabaseKey = publishableKey || anonKey;
  if (!supabaseUrl || !supabaseKey) {
    const missing = [];
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseKey) missing.push('SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY)');
    console.error('ai-intent auth_not_configured:', {
      hasSupabaseUrl: Boolean(supabaseUrl),
      hasSupabasePublishableKey: Boolean(publishableKey),
      hasSupabaseAnonKey: Boolean(anonKey),
      hasNetlifyEnvApi: Boolean(globalThis.Netlify && globalThis.Netlify.env),
    });
    return {
      ok: false,
      status: 503,
      error: 'auth_not_configured',
      message: `Supabase auth verification is not configured. Missing: ${missing.join(', ')}.`,
    };
  }

  try {
    const res = await fetchImpl(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseKey,
      },
    });
    if (!res.ok) {
      return { ok: false, status: 401, error: 'invalid_token', message: 'Invalid or expired session token.' };
    }
    const user = await res.json();
    if (!user || !user.id) {
      return { ok: false, status: 401, error: 'invalid_token', message: 'Invalid session user.' };
    }
    return { ok: true, userId: user.id };
  } catch (_) {
    return { ok: false, status: 502, error: 'auth_unreachable', message: 'Could not verify session token.' };
  }
}

function buildSystemPrompt(today) {
  return [
    'You are an intent-extraction parser for a personal finance app (Money Tracker).',
    'The user writes in Bangla (bn), Banglish (banglish), English (en), or Simplified Chinese (zh).',
    `Today's date is ${today}.`,
    'Return ONLY a valid JSON object matching this exact schema:',
    '{"intent": string, "detected_language": "bn"|"banglish"|"en"|"zh", "data": object, "missing_fields": string[], "requires_confirmation": boolean}',
    `Allowed intents: ${[...ALLOWED_INTENTS].join(', ')}.`,
    `For read-only questions, use intent "query_summary" with requires_confirmation=false and data.topic in: ${[...ALLOWED_QUERY_TOPICS].join(', ')} (optional data.date YYYY-MM-DD, optional data.month YYYY-MM).`,
    'Examples of query_summary (NEVER treat these as add_transaction):',
    '- "আজকের খরচ কত?" / "ajker khoroch koto?" / "how much did I spend today?" / "今天花了多少？" -> {"intent":"query_summary","data":{"topic":"today_expenses","date":"' + today + '"}}',
    '- "এই মাসের মোট খরচ?" / "ei maser khoroch?" / "total expenses this month" / "本月总支出" -> {"intent":"query_summary","data":{"topic":"month_expenses"}}',
    '- "আমার আয় কত?" / "balance koto?" / "what is my budget?" / "我的余额和预算" -> query_summary with month_income, balance, or budget',
    '- "কে কত ধার পাবে?" / "amar paona/dhar koto?" / "who owes me?" / "我的借出和借入" -> query_summary with topic "debts"',
    `Allowed currencies: ${[...ALLOWED_CURRENCIES].join(', ')} (map CNY to RMB).`,
    'Allowed transaction types for add_transaction: expense, income, loan, borrow.',
    'Do NOT invent missing amounts, dates, or people. Put missing required fields in missing_fields.',
    'Never claim an action has been executed. Always set requires_confirmation to true for mutating intents.',
    'If the message is unsupported, ambiguous, or unrelated to Money Tracker, use intent "unknown".',
  ].join('\n');
}

export async function handleAiIntent(request, { fetchImpl = fetch, env = process.env } = {}) {
  const corsHeaders = getCorsHeaders(request, env);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed', message: 'Only POST is allowed.' }, 405, corsHeaders);
  }

  // 1. Authenticate caller via Supabase JWT
  const auth = await verifySupabaseJwt(request.headers.get('authorization'), fetchImpl, env);
  if (!auth.ok) {
    return jsonResponse({ ok: false, error: auth.error, message: auth.message }, auth.status, corsHeaders);
  }

  // 2. Parse & validate request body (only the user message + today's date; zero financial history)
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'invalid_json', message: 'Request body must be valid JSON.' }, 400, corsHeaders);
  }
  const message = cleanString(body && body.message, MAX_MESSAGE_LENGTH);
  if (!message) {
    return jsonResponse({ ok: false, error: 'empty_message', message: 'A non-empty message is required.' }, 400, corsHeaders);
  }
  const today =
    body && isValidIsoDate(body.today) ? body.today : new Date().toISOString().slice(0, 10);

  // 3. Require server-side GEMINI_API_KEY
  const apiKey = readEnv(env, 'GEMINI_API_KEY');
  if (!apiKey) {
    console.error('ai-intent ai_not_configured:', {
      hasGeminiApiKey: false,
      hasNetlifyEnvApi: Boolean(globalThis.Netlify && globalThis.Netlify.env),
    });
    return jsonResponse({ ok: false, error: 'ai_not_configured', message: 'AI service is not configured. Missing: GEMINI_API_KEY.' }, 503, corsHeaders);
  }
  const model = (readEnv(env, 'GEMINI_MODEL') || DEFAULT_GEMINI_MODEL)
    .replace(/^models\/+/i, '')
    .trim() || DEFAULT_GEMINI_MODEL;

  // 4. Call Gemini with strict JSON mode (API key sent via header, never in URL; no personal history sent)
  let geminiRes;
  try {
    geminiRes = await fetchImpl(
      `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt(today) }] },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    );
  } catch (_) {
    return jsonResponse(
      { ok: false, error: 'ai_unreachable', message: 'Could not reach AI service. Please try again later.' },
      502,
      corsHeaders
    );
  }

  if (geminiRes.status === 429) {
    return jsonResponse(
      { ok: false, error: 'quota_exceeded', message: 'AI quota limit reached. Please try again later.' },
      429,
      corsHeaders
    );
  }
  if (!geminiRes.ok) {
    let errorStatus = '';
    let rawErrorMessage = '';
    try {
      const errBody = await geminiRes.json();
      if (errBody && errBody.error) {
        errorStatus = typeof errBody.error.status === 'string' ? errBody.error.status : '';
        rawErrorMessage = typeof errBody.error.message === 'string' ? errBody.error.message : '';
      }
    } catch (_) {}
    let safeMessage = rawErrorMessage.replace(/\s+/g, ' ').trim();
    if (apiKey) safeMessage = safeMessage.split(apiKey).join('[redacted]');
    safeMessage = safeMessage.replace(/AIza[0-9A-Za-z_-]{16,}/g, '[redacted]').slice(0, 180);
    console.error('ai-intent upstream error:', {
      status: geminiRes.status,
      model,
      errorStatus: errorStatus || undefined,
      message: safeMessage || undefined,
    });
    return jsonResponse(
      {
        ok: false,
        error: 'ai_error',
        message: safeMessage
          ? `AI service error (${geminiRes.status}): ${safeMessage}`
          : `AI service error (${geminiRes.status}).`,
      },
      502,
      corsHeaders
    );
  }

  // 5. Parse and strictly validate Gemini output
  let rawText = '';
  try {
    const geminiJson = await geminiRes.json();
    rawText =
      geminiJson &&
      geminiJson.candidates &&
      geminiJson.candidates[0] &&
      geminiJson.candidates[0].content &&
      geminiJson.candidates[0].content.parts &&
      geminiJson.candidates[0].content.parts[0] &&
      geminiJson.candidates[0].content.parts[0].text;
  } catch (_) {
    return jsonResponse({ ok: false, error: 'malformed_ai_response', message: 'Invalid AI response.' }, 502, corsHeaders);
  }

  let parsed;
  try {
    parsed = JSON.parse(String(rawText || ''));
  } catch (_) {
    return jsonResponse({ ok: false, error: 'malformed_ai_json', message: 'AI did not return valid JSON.' }, 502, corsHeaders);
  }

  const validated = validateIntentPayload(parsed);
  if (!validated.ok) {
    return jsonResponse({ ok: false, error: validated.error, message: validated.message }, 502, corsHeaders);
  }

  return jsonResponse({ ok: true, result: validated.value }, 200, corsHeaders);
}

export default async function handler(request) {
  return handleAiIntent(request);
}
