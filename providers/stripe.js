// Stripe Checkout (hosted page). Docs: https://docs.stripe.com/api/checkout/sessions
const API = 'https://api.stripe.com/v1';

const key = () => process.env.STRIPE_SECRET_KEY;
const currency = () => (process.env.STRIPE_CURRENCY || 'usd').toLowerCase();

async function stripe(path, { method = 'GET', form } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${key()}`,
      ...(form && { 'Content-Type': 'application/x-www-form-urlencoded' }),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `Stripe HTTP ${res.status}`);
  return json;
}

module.exports = {
  id: 'stripe',
  name: 'Stripe',
  blurb: 'Hosted Checkout page · cards, wallets',
  configured: () => Boolean(key()),
  currency: () => currency().toUpperCase(),

  async start({ email, amount, ref, baseUrl }) {
    const session = await stripe('/checkout/sessions', {
      method: 'POST',
      form: {
        mode: 'payment',
        customer_email: email,
        client_reference_id: ref,
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': currency(),
        'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
        'line_items[0][price_data][product_data][name]': 'Demo payment',
        success_url: `${baseUrl}/?provider=stripe&ref=${ref}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?provider=stripe&ref=${ref}&cancelled=1`,
      },
    });
    return { redirectUrl: session.url, providerRef: session.id };
  },

  async verify({ query }) {
    if (query.cancelled) return { status: 'cancelled', raw: null };
    const s = await stripe(`/checkout/sessions/${encodeURIComponent(query.session_id)}`);
    const status = s.payment_status === 'paid' ? 'success' : s.status === 'open' ? 'pending' : 'failed';
    return { status, raw: s };
  },
};
