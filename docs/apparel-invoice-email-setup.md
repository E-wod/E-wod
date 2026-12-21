# Apparel invoice request email delivery

The product designer submits orders directly to a Netlify Function. It does **not** take payment or generate a final invoice; it sends the owner a quote request to review. The browser retains the customer's original files until they explicitly press Send invoice request. Originals are not resized or recompressed. Front/back mockups (900 px JPEGs) and a JSON design-settings attachment accompany the request.

## Production setup (one time)

1. Create or sign in to [Resend](https://resend.com/). In Domains, add and verify a sending domain or subdomain you own, for example `orders.blackbeardgraphics.com`. Follow Resend's DNS instructions for the precise records it provides; do not replace existing MX or SPF records indiscriminately. You do not need to move your existing Gmail mailbox.
2. Generate a **sending-only** Resend API key restricted to the verified domain if that configuration is available.
3. In the Netlify project **harpoonartco**, go to Project configuration → Environment variables. Add the variables below with Functions scope and Production context. Set the sender to an address on the exact domain verified in Resend. Keep credentials out of GitHub and the browser UI.
   - `RESEND_API_KEY`: the sending-only API key.
   - `INVOICE_FROM_EMAIL`: e.g. `Blackbeard Graphics <invoice@orders.blackbeardgraphics.com>` (only after verifying that sending domain).
   - `INVOICE_TO_EMAIL`: the business inbox where you want requests; e.g. `mrericsouza@gmail.com` (the current site contact address).
   - `INVOICE_TOKEN_SECRET`: a new cryptographically random secret of at least 32 characters. Generate locally with `openssl rand -hex 32` or a password manager, and paste directly into Netlify; never send it in a chat or commit it.
   - Optional `INVOICE_DOWNLOAD_ORIGIN`: `https://www.blackbeardgraphics.com` (canonical site for private original-file links; otherwise the request's site origin).
4. Deploy after saving variables. Submit a **small test order** from the live site using your own test artwork. Confirm the owner inbox receives both mockups, the full original file(s) and design-settings.json, and that Reply addresses the customer.
5. Review Netlify Functions, Blobs and Resend usage limits. Keep the mail provider trial/paid plan appropriate for expected order volume. The rate limits use two code-based Netlify rules, compatible with the documented free-tier rule count. You can add stronger bot protection if submissions increase.

## Limits and privacy

- Up to six PNG/JPEG/WebP images per garment side, with a 20 MB (decimal) per original limit. Data is transmitted only when the customer explicitly submits.
- Original files are split into 3 MiB private upload chunks to stay within the Netlify Functions per-request limit. The server validates the session, count, MIME signature, size, and all chunks before sending.
- The server recomputes pricing using products/pricing.js. The client cannot change the quote total or set the receiving address.
- A conservative 16 MB raw attachment budget leaves room for MIME/Base64 overhead at typical inboxes. Both mockups are always attached. Original files that cannot fit are delivered by signed private download links in the *same email*. All original bytes are preserved.
- Signed file links expire seven days after the request is created. Once the email provider accepts the message, attached-file staging chunks are removed. Remaining chunks and expired/abandoned requests are removed by a scheduled daily cleanup. Avoid forwarding private links; anyone with the link can retrieve that file until expiry. No files are exposed via an open public listing.
- Failed delivery leaves staging intact for retry. The provider idempotency key prevents duplicate mail when retried within the provider's idempotency window. The browser does not report success until the mail provider has accepted the request; inbox delivery itself cannot be guaranteed.
- Deploy previews intentionally reject real email submissions unless preview-specific credentials and `INVOICE_ENABLE_PREVIEW=true` are explicitly configured. Do not use live production credentials in preview builds. Preview test status should say delivery is disabled, not claim anything was sent.
- No card details or payment data are collected.

## Testing
Run `npm run test:invoice` using Node.js 22+ (tests use an in-memory store and fake email API). This verifies original attachments, exact byte fidelity, oversized-file private downloads and expiry, missing/invalid requests, retries, quote calculation and duplicate-send protection. It never sends real email.

References:
- https://docs.netlify.com/build/functions/configuration/
- https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- https://resend.com/docs/api-reference/emails/send-email
- https://resend.com/docs/dashboard/domains/introduction
