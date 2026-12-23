// Flutterwave Standard (hosted checkout). Docs: https://developer.flutterwave.com/docs/flutterwave-standard-1
const API = 'https://api.flutterwave.com/v3';

const key = () => process.env.FLUTTERWAVE_SECRET_KEY;
const currency = () => (process.env.FLUTTERWAVE_CURRENCY || 'GHS').toUpperCase();

async function flw(path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok || json.status !== 'success') throw new Error(json.message || `Flutterwave HTTP ${res.status}`);
  return json.data;
}

module.exports = {
  id: 'flutterwave',
  name: 'Flutterwave',
  blurb: 'Hosted checkout · card, MoMo, bank',
  configured: () => Boolean(key()),
  currency,

  async start({ email, amount, ref, baseUrl }) {
    const data = await flw('/payments', {
      tx_ref: ref,
      amount: String(amount),
      currency: currency(),
      // Flutterwave appends &status=...&tx_ref=...&transaction_id=...
      redirect_url: `${baseUrl}/?provider=flutterwave&ref=${ref}`,
      customer: { email },
      customizations: { title: 'Payment providers demo' },
    });
    return { redirectUrl: data.link, providerRef: ref };
  },

  async verify({ query }) {
    if (query.status === 'cancelled' || !query.transaction_id) return { status: 'cancelled', raw: query };
    const data = await flw(`/transactions/${encodeURIComponent(query.transaction_id)}/verify`);
    const status = data.status === 'successful' && data.tx_ref === query.ref ? 'success' : data.status === 'pending' ? 'pending' : 'failed';
    return { status, raw: data };
  },
};
