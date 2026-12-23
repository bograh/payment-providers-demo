// Paystack Standard (redirect to hosted checkout). Docs: https://paystack.com/docs/payments/accept-payments
const API = 'https://api.paystack.co';

const key = () => process.env.PAYSTACK_SECRET_KEY;
const currency = () => (process.env.PAYSTACK_CURRENCY || 'GHS').toUpperCase();

async function paystack(path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok || !json.status) throw new Error(json.message || `Paystack HTTP ${res.status}`);
  return json.data;
}

module.exports = {
  id: 'paystack',
  name: 'Paystack',
  blurb: 'Hosted checkout · card, MoMo, bank',
  configured: () => Boolean(key()),
  currency,

  async start({ email, amount, ref, baseUrl }) {
    const data = await paystack('/transaction/initialize', {
      email,
      amount: Math.round(amount * 100), // pesewas / kobo
      currency: currency(),
      reference: ref,
      // Paystack appends ?trxref=...&reference=... (merging with our query)
      callback_url: `${baseUrl}/?provider=paystack&ref=${ref}`,
    });
    return { redirectUrl: data.authorization_url, providerRef: data.reference };
  },

  async verify({ ref }) {
    const data = await paystack(`/transaction/verify/${encodeURIComponent(ref)}`);
    const map = { success: 'success', abandoned: 'cancelled', ongoing: 'pending', pending: 'pending' };
    return { status: map[data.status] || 'failed', raw: data };
  },
};
