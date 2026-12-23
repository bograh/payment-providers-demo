// Moolre payment link (hosted POS page). Docs: https://docs.moolre.com/ai/generate-payment-link.html
const API = process.env.MOOLRE_API_BASE || 'https://api.moolre.com';

const env = () => ({
  user: process.env.MOOLRE_USERNAME,
  pubkey: process.env.MOOLRE_PUBLIC_KEY,
  account: process.env.MOOLRE_ACCOUNT_NUMBER,
  businessEmail: process.env.MOOLRE_BUSINESS_EMAIL,
});
const currency = () => (process.env.MOOLRE_CURRENCY || 'GHS').toUpperCase();

async function moolre(path, body) {
  const { user, pubkey } = env();
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'X-API-USER': user, 'X-API-PUBKEY': pubkey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Moolre HTTP ${res.status}`);
  return json;
}

module.exports = {
  id: 'moolre',
  name: 'Moolre',
  blurb: 'Payment link · Ghana mobile money',
  configured: () => {
    const e = env();
    return Boolean(e.user && e.pubkey && e.account);
  },
  currency,

  async start({ email, amount, ref, baseUrl }) {
    const e = env();
    const json = await moolre('/embed/link', {
      type: 1,
      amount: amount.toFixed(2),
      // Moolre's `email` field is the *business* email, not the payer's.
      email: e.businessEmail || email,
      externalref: ref,
      currency: currency(),
      accountnumber: e.account,
      reusable: '0',
      redirect: `${baseUrl}/?provider=moolre&ref=${ref}`,
      expiration_time: 30,
      metadata: { customer_email: email },
    });
    if (json.status !== 1) throw new Error(`${json.code}: ${json.message}`);
    return { redirectUrl: json.data.authorization_url, providerRef: json.data.reference };
  },

  async verify({ ref }) {
    const json = await moolre('/open/transact/status', {
      type: 1,
      idtype: 1,
      id: ref,
      accountnumber: env().account,
    });
    const tx = json.data?.txstatus;
    const status = json.status === 1 && tx === 1 ? 'success' : tx === 2 ? 'failed' : 'pending';
    return { status, raw: json };
  },
};
