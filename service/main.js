// Command Code usage provider for OpenChamber.
// The host hands us the Command Code key OpenCode already stores, then asks
// POST /quota once per Usage refresh. Wire 1: {v,requestId,method,provider,input}.
import http from 'node:http';

const API = 'https://api.commandcode.ai';
const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || '';
const TIMEOUT_MS = 12_000;

const get = async (path, key) => {
  const response = await fetch(API + path, {
    headers: { Authorization: `Bearer ${key}`, 'x-command-code-version': '1.0.0', 'x-cli-environment': 'production' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${path} answered HTTP ${response.status}`);
  return response.json();
};

// Plan ids and their monthly credit pools, as Command Code publishes them.
const PLANS = {
  'individual-go': ['Go', 10],
  'individual-goat': ['GOAT', 70],
  'individual-pro': ['Pro', 30],
  'individual-provider': ['Provider', 15],
  'individual-max': ['Max', 150],
  'individual-ultra': ['Ultra', 300],
  'teams-pro': ['Teams Pro', 40],
};

const windowOf = (entry, windowSeconds) => {
  if (!entry) return null;
  const used = Number(entry.used) || 0;
  const cap = Number(entry.cap) || 0;
  return {
    usedPercent: cap > 0 ? Math.min(100, (used / cap) * 100) : null,
    windowSeconds,
    resetAt: Number.isFinite(Number(entry.resetAt)) ? Number(entry.resetAt) : null,
    valueLabel: `${used.toFixed(2)} / ${cap}`,
  };
};

const read = async (key) => {
  const [credits, summary, subscription] = await Promise.all([
    get('/alpha/billing/credits', key),
    get('/alpha/usage/summary', key),
    get('/alpha/billing/subscriptions', key).catch(() => null),
  ]);
  const windows = {};
  const limits = credits?.windowLimits || {};
  const fiveHour = windowOf(limits.fiveHour, 5 * 3600);
  if (fiveHour) windows['5h'] = fiveHour;
  const weekly = windowOf(limits.weekly, 7 * 86400);
  if (weekly) windows.weekly = weekly;

  const planId = String(subscription?.data?.planId || '');
  const plan = PLANS[planId] || null;
  const remaining = Number(credits?.credits?.monthlyCredits);
  const used = Number(summary?.totalMonthlyCredits);
  if (Number.isFinite(remaining) && Number.isFinite(used)) {
    // The published plan pool is stable; remaining + used drifts with float noise.
    const total = plan ? plan[1] : remaining + used;
    windows.credits_balance = {
      usedPercent: total > 0 ? Math.min(100, (used / total) * 100) : null,
      windowSeconds: null,
      resetAt: null,
      valueLabel: `$${used.toFixed(2)} / $${total.toFixed(2)}`,
      value: { kind: 'spend', spent: used, limit: total },
    };
  }

  return {
    ok: true,
    configured: true,
    planLabel: plan ? plan[0] : planId || null,
    usage: { windows },
  };
};

const answer = (status, body) => ({ status, body: JSON.stringify(body) });

const handle = async (body) => {
  let request;
  try {
    request = JSON.parse(body);
  } catch {
    return answer(400, { ok: false, error: { message: 'Body is not JSON' } });
  }
  if (request?.v !== 1 || request?.method !== 'usage.read') {
    return answer(400, { ok: false, error: { message: 'Unsupported request' } });
  }
  const key = request.input?.credentials?.commandcode?.key;
  if (!key) {
    return answer(200, { ok: true, data: { ok: false, configured: false, error: 'Not configured', usage: null } });
  }
  try {
    return answer(200, { ok: true, data: await read(key) });
  } catch (error) {
    return answer(200, { ok: true, data: { ok: false, configured: true, error: String(error?.message || error), usage: null } });
  }
};

http
  .createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.writeHead(401).end();
      return;
    }
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
      return;
    }
    if (req.method === 'POST' && req.url === '/quota') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', async () => {
        const { status, body: text } = await handle(body);
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(text);
      });
      return;
    }
    res.writeHead(404).end();
  })
  .listen(PORT, '127.0.0.1');
