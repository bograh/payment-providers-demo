const $ = (id) => document.getElementById(id);
// Official marks, downloaded from each provider's site / GitHub org (see public/logos).
const LOGOS = {
  stripe: '/logos/stripe.svg',
  paystack: '/logos/paystack.png',
  flutterwave: '/logos/flutterwave.png',
  moolre: '/logos/moolre.png',
  bachs: '/logos/bachs.svg',
};

const store = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let providers = [];

async function loadProviders() {
  providers = await fetch('/api/providers').then((r) => r.json());
}

function renderProviders(email, amount) {
  $('summary').textContent = `${amount.toFixed(2)} as ${email}`;
  $('providers').replaceChildren(
    ...providers.map((p) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider';
      btn.disabled = !p.configured;
      btn.innerHTML = `
        ${LOGOS[p.id] ? `<img class="badge" src="${LOGOS[p.id]}" alt="" />` : `<span class="badge">${p.name[0]}</span>`}
        <span><span class="name">Pay with ${p.name}</span><br><span class="blurb"></span></span>
        <span class="tag"></span>`;
      btn.querySelector('.blurb').textContent = p.blurb;
      btn.querySelector('.tag').textContent = p.planned ? 'coming soon' : p.configured ? p.currency : 'no keys';
      btn.addEventListener('click', () => pay(p, email, amount, btn));
      li.append(btn);
      return li;
    }),
  );
}

async function pay(p, email, amount, btn) {
  $('error').textContent = '';
  document.querySelectorAll('.provider').forEach((b) => (b.disabled = true));
  btn.classList.add('loading');
  const clickedAt = Date.now();
  try {
    const res = await fetch(`/api/pay/${p.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, amount }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not start payment');
    store.set(`attempt:${data.ref}`, { clickedAt, initMs: data.initMs, email, amount });
    location.href = data.redirectUrl;
  } catch (err) {
    $('error').textContent = `${p.name}: ${err.message}`;
    btn.classList.remove('loading');
    document.querySelectorAll('.provider').forEach((b, i) => (b.disabled = !providers[i].configured));
  }
}

function fmtMs(ms) {
  if (ms == null) return '—';
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

async function handleReturn() {
  const params = new URLSearchParams(location.search);
  const provider = params.get('provider');
  const ref = params.get('ref') || params.get('reference');
  if (!provider || !ref) return;

  const returnedAt = Date.now();
  const local = store.get(`attempt:${ref}`) || {};
  const box = $('result');
  box.hidden = false;
  box.className = 'card';
  box.innerHTML = `<p class="status pending">Checking with ${provider}…</p>`;
  history.replaceState(null, '', '/');

  let data;
  try {
    const res = await fetch(`/api/verify/${provider}?${params}`);
    data = await res.json();
    if (!res.ok) throw new Error(data.error);
  } catch (err) {
    box.innerHTML = `<p class="status error-state">Couldn't verify</p><p></p>`;
    box.querySelector('p:last-child').textContent = err.message;
    return;
  }

  const name = providers.find((p) => p.id === provider)?.name || provider;
  const label = { success: 'Payment succeeded', pending: 'Payment pending', failed: 'Payment failed', cancelled: 'Payment cancelled' }[data.status] || data.status;
  box.innerHTML = `
    <p class="status ${data.status}">${label}</p>
    <dl>
      <dt>Provider</dt><dd>${name}</dd>
      <dt>Reference</dt><dd class="ref"></dd>
      <dt>Amount</dt><dd>${data.attempt ? `${data.attempt.amount.toFixed(2)} ${data.attempt.currency}` : '—'}</dd>
      <dt>API init</dt><dd>${fmtMs(local.initMs)}</dd>
      <dt>Click → back</dt><dd>${fmtMs(local.clickedAt && returnedAt - local.clickedAt)}</dd>
    </dl>
    <details><summary>Raw verify response</summary><pre></pre></details>`;
  box.querySelector('.ref').textContent = ref;
  box.querySelector('pre').textContent = JSON.stringify(data.raw, null, 2);
  if (local.email) $('email').value = local.email;
  if (local.amount) $('amount').value = local.amount;
}

$('details').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  const amount = Number($('amount').value);
  if (!$('email').checkValidity() || !email) return $('email').reportValidity();
  if (!(amount > 0)) return $('amount').reportValidity();
  renderProviders(email, amount);
  $('details').hidden = true;
  $('choose').hidden = false;
});

$('edit').addEventListener('click', () => {
  $('choose').hidden = true;
  $('details').hidden = false;
  $('error').textContent = '';
});

loadProviders().then(handleReturn);
