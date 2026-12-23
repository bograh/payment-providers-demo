# Checkout playground

A one-page demo for comparing payment providers. Enter an email and amount, pick a provider, go through its hosted checkout, and land back on the page with the server-verified result and timings.

| Provider | Flow | Verification |
|---|---|---|
| Stripe | Checkout Session (hosted) | `GET /v1/checkout/sessions/:id` |
| Paystack | Standard redirect | `GET /transaction/verify/:ref` |
| Flutterwave | Standard redirect | `GET /v3/transactions/:id/verify` |
| Moolre | Payment link (`/embed/link`) | `POST /open/transact/status` |
| Bachs | Checkout Session (hosted) | `GET /v1/checkout-sessions/:id` |

## Run

```sh
npm install
cp .env.example .env   # add TEST keys for whichever providers you want
npm run dev            # http://localhost:3000
```

## Add a provider

Create `providers/<name>.js` exporting `id, name, blurb, configured(), currency(), start(), verify()` (copy an existing one), then add it to the list in `server.js`.
