const express = require('express');
const crypto = require('node:crypto');

const providers = [
  require('./providers/stripe'),
  require('./providers/paystack'),
  require('./providers/flutterwave'),
  require('./providers/moolre'),
  require('./providers/bachs'),
];
const byId = Object.fromEntries(providers.map((p) => [p.id, p]));

// Providers you've asked about but aren't wired up yet — shown greyed out.
const planned = [];

const PORT = Number(process.env.PORT || 3000);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

// In-memory record of attempts so the return page can show what happened.
const attempts = new Map();

const app = express();
app.use(express.json());
app.use(express.static('public'));

app.get('/api/providers', (_req, res) => {
  res.json([
    ...providers.map((p) => ({
      id: p.id,
      name: p.name,
      blurb: p.blurb,
      configured: p.configured(),
      currency: p.currency(),
    })),
    ...planned.map((p) => ({ ...p, configured: false, planned: true })),
  ]);
});

app.post('/api/pay/:provider', async (req, res) => {
  const p = byId[req.params.provider];
  if (!p) return res.status(404).json({ error: 'Unknown provider' });
  if (!p.configured()) return res.status(400).json({ error: `${p.name} keys are not set in .env` });

  const email = String(req.body.email || '').trim();
  const amount = Number(req.body.amount);
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' });
  if (!(amount > 0)) return res.status(400).json({ error: 'Enter an amount above 0' });

  const ref = `demo_${p.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const t0 = Date.now();
  try {
    const out = await p.start({ email, amount, ref, baseUrl: BASE_URL });
    attempts.set(ref, { provider: p.id, email, amount, currency: p.currency(), startedAt: t0 });
    console.log(`[${p.id}] started ${ref} in ${Date.now() - t0}ms`);
    res.json({ ref, redirectUrl: out.redirectUrl, initMs: Date.now() - t0 });
  } catch (err) {
    console.error(`[${p.id}] start failed:`, err.message);
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/verify/:provider', async (req, res) => {
  const p = byId[req.params.provider];
  if (!p) return res.status(404).json({ error: 'Unknown provider' });
  const ref = String(req.query.ref || '');
  try {
    const out = await p.verify({ ref, query: req.query });
    const attempt = attempts.get(ref);
    console.log(`[${p.id}] verify ${ref}: ${out.status}`);
    res.json({ ...out, attempt });
  } catch (err) {
    console.error(`[${p.id}] verify failed:`, err.message);
    res.status(502).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Payment demo on ${BASE_URL}`);
  for (const p of providers) console.log(`  ${p.configured() ? '✔' : '✘'} ${p.name}`);
});
