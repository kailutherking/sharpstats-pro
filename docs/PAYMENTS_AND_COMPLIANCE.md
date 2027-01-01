# Operate creator payments

For whoever runs a SharpStats Pro deployment. Read [Creator payments](./LEARN.md#creator-payments) first. This page records engineering safeguards and open questions. It isn't legal advice.

## Before live payments

Don't set [`PAYMENTS_LIVE_APPROVED`](./CONFIGURATION.md#payments_live_approved) until every item is resolved.

| Item | Why it's open |
| --- | --- |
| Written approval from Stripe | Stripe's [restricted businesses list](https://stripe.com/legal/restricted-businesses) prohibits sports forecasting with a monetary or material prize. It doesn't name paid picks either way, and Stripe says [the list isn't exhaustive](https://support.stripe.com/questions/prohibited-and-restricted-businesses-list-faqs). Describe the product to Stripe exactly as it works and keep the answer. |
| Legal review of selling picks | Rules on paid betting advice differ by state and country. No New Jersey rule aimed specifically at paid picks was found, which doesn't show that none applies. |
| Automatic renewal terms | The FTC's click-to-cancel rule was vacated in July 2025, but [federal law on online recurring charges is still enforced](https://gibsondunn.com/ftc-restarts-negative-option-rulemaking-after-eighth-circuit-vacatur-enforcement-under-rosca-continues/), along with state renewal laws. Have counsel review the checkout wording and reminder notices. |
| Terms of service, privacy policy and creator agreement | The app shows disclosures and a refund policy, but these documents haven't been written. |
| Sales tax and creator tax forms | The app doesn't calculate tax. Decide on Stripe Tax and who files forms for creators. |
| Age and location | Registration asks people to confirm they're 21 or older. Nothing verifies age or location. |
| Refund policy and support contact | A default policy is in the admin settings. Confirm it and publish a support address. |

## What the app enforces

- Premium Picks and payments are separate switches, both off by default, and live keys need a third.
- Card details are entered only on Stripe's pages.
- Access comes only from signed Stripe events, each processed once.
- The recurring price and terms are shown and accepted before checkout, and cancelling takes one action.
- Picks, plans and share cards carry a notice that picks are opinions and don't guarantee results, with the 1-800-GAMBLER helpline.
- Real earnings never touch the Research Bankroll, and the app takes no bets.

## Before opening sign-up

1. Verify a sending domain in [Resend](https://resend.com/domains) and create an API key with sending access only.
2. Set [`RESEND_API_KEY`](./CONFIGURATION.md#resend_api_key), [`EMAIL_FROM`](./CONFIGURATION.md#email_from) and [`APP_URL`](./CONFIGURATION.md#app_url) on the API service, never on the frontend. Sign-up opens on the next start.
3. Publish your policies and set [`TERMS_URL`](./CONFIGURATION.md#terms_url), [`PRIVACY_URL`](./CONFIGURATION.md#privacy_url) and [`SUPPORT_EMAIL`](./CONFIGURATION.md#support_email).
4. Create an account with your own address, then reset its password from the emailed link.

## Create the first administrator

Create an account in the app, then run this from the project root with [`DATABASE_URL`](./CONFIGURATION.md#database_url) pointing at that database. In the production container, use `admin:grant:prod`.

```sh
npm run admin:grant --workspace backend -- you@example.com
```

Add `--revoke` to remove the role.

## Try payments in Stripe test mode

1. In a Stripe sandbox, enable Connect.
2. Add a webhook endpoint at `https://<api-host>/api/payments/webhook` for your account with these events: `customer.subscription.*`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded` and `charge.dispute.*`.
3. Add a second endpoint at the same address for connected accounts with `account.updated` and `payout.*`.
4. Set [`PREMIUM_PICKS_ENABLED`](./CONFIGURATION.md#premium_picks_enabled), [`PAYMENTS_ENABLED`](./CONFIGURATION.md#payments_enabled), a test [`STRIPE_SECRET_KEY`](./CONFIGURATION.md#stripe_secret_key), [`STRIPE_WEBHOOK_SECRET`](./CONFIGURATION.md#stripe_webhook_secret) and [`STRIPE_CONNECT_WEBHOOK_SECRET`](./CONFIGURATION.md#stripe_connect_webhook_secret), then restart the API.
5. Approve a test creator, connect their payout account, and subscribe from another account with a [Stripe test card](https://docs.stripe.com/testing).
6. Check that the pick opens, then cancel, refund and fail a payment. Each should show in **Admin**.

The automated tests use a stand-in for Stripe, so do this before relying on the integration.

## Commission, payouts and refunds

Set the commission, price limits, minimum payout, trial limit and refund policy in **Admin** under **Settings**. The default commission is 15%. Stripe takes its processing fee from the platform's side of a [destination charge](https://docs.stripe.com/connect/destination-charges), so check the margin on low prices.

The API sends each creator's available balance once a day when it reaches the minimum. The timer starts with the server, so frequent restarts delay payouts.

## Undo the database changes

The migration only adds tables and columns. [The rollback script](../backend/src/db/rollback/009_creator_marketplace.down.sql) removes them along with accounts, picks details, subscriptions and payment records. Back up the database and cancel live subscriptions in Stripe first.
