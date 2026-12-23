// Bachs Checkout (hosted page). Docs: https://docs.bachs.io/guides/checkout/checkout-sessions
const key = () => process.env.BACHS_SECRET_KEY;
const currency = () => (process.env.BACHS_CURRENCY || 'USD').toUpperCase();
// sk_sandbox_* keys go to the sandbox API, sk_live_* to live.
const api = () =>
  process.env.BACHS_API_BASE ||
  (key()?.startsWith('sk_live_') ? 'https://api.bachs.io' : 'https://sandbox-api.bachs.io');

async function bachs(path, body) {
  const res = await fetch(api() + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || json.message || `Bachs HTTP ${res.status}`);
  return json;
}

const PAID = new Set(['succeeded', 'accepted', 'overpaid']);

module.exports = {
  id: 'bachs',
  name: 'Bachs',
  blurb: 'Hosted checkout · card, MoMo, bank, stablecoin',
  configured: () => Boolean(key()),
  currency,

  async start({ email, amount, ref, baseUrl }) {
    const s = await bachs('/v1/checkout-sessions', {
      pricing: { currency: currency(), amount: amount.toFixed(2) },
      customer: { email },
      reference: ref,
      expires_in_minutes: 30,
      // Bachs appends ?checkout_id=... on success. It refuses localhost URLs,
      // so BASE_URL must be a public tunnel (ngrok / cloudflared) for this one.
      success_url: `${baseUrl}/?provider=bachs&ref=${ref}`,
      cancel_url: `${baseUrl}/?provider=bachs&ref=${ref}&cancelled=1`,
    });
    return { redirectUrl: s.checkout_url, providerRef: s.checkout_id };
  },

  async verify({ query }) {
    if (query.cancelled) return { status: 'cancelled', raw: null };
    const s = await bachs(`/v1/checkout-sessions/${encodeURIComponent(query.checkout_id)}`);
    const status =
      s.status === 'completed' || PAID.has(s.payment_status) || PAID.has(s.charge?.status)
        ? 'success'
        : s.status === 'open'
          ? 'pending'
          : s.status === 'cancelled' || s.status === 'expired'
            ? 'cancelled'
            : 'failed';
    return { status, raw: s };
  },
};
