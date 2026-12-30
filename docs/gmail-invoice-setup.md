# Gmail apparel invoice delivery
The owner-hosted Google Apps Script uses only `MailApp` to send actual binary attachments to the fixed destination `mrericsouza@gmail.com`. It does not read Gmail, create customer accounts, collect payment, or configure site hosting.

## Owner deployment and maintenance
1. Sign into the receiving Google account at https://script.google.com/ and create a new project named Blackbeard Graphics Invoice Mailer.
2. Paste the project's `tools/google-mail/Code.gs` into the script editor and save.
3. In Deploy → New deployment, select Web app, execute as yourself, allow Anyone (including visitors without Google accounts), and authorize the **send mail only** permission. The endpoint must be public to accept customer requests. Do not grant inbox-reading access.
4. Copy the deployed `https://script.google.com/macros/s/.../exec` URL into `ENDPOINT` in `products/gmail-invoice.js`. The public endpoint is configured in this file; update it only if replacing the deployed Apps Script.
5. Check the deployment preview. Submit a clearly labeled test design with genuine small PNG/JPEG/WebP uploads on both sides; check the original files and both mockups arrive in Gmail. Repeat the test from the production domain after merge. Verify status is shown only after the script returns a matching successful MailApp receipt.

## Email format
The email body is a branded, mobile-friendly order summary with a plain-text alternative: customer contact, garment size and color, quantity, itemized estimate, and request reference. The exact design configuration and artwork-file mapping are attached as `design-specification.json` rather than displayed in the message. Both mockups appear first, followed by byte-identical original uploads and the specification. Reply goes to the customer. The submission receipt continues to count image attachments only.

When updating an existing script, use Deploy → Manage deployments → Edit → New version, preserving the current endpoint. The health response reports `emailFormat: 2` for this template. Verify a real email and every attachment before merging the repository update.

## Safeguards and limitations
The email destination is hardcoded on the server; client-supplied destinations are ignored. The service accepts an itemized estimate and up to 14 image attachments (both garment mockups and up to 12 original files), with a 10 MB aggregate cap before encoding and independent server checks. Image signatures, filenames, product, reply address, size, and a honeypot are validated. Request references limit duplicate sends; the fixed-recipient public endpoint has a 10-per-hour and 40-per-24-hour cap plus Google's mail quota. These controls limit abuse but are not a full CAPTCHA or per-customer authentication system. No uploaded bytes are persisted by the code beyond delivery into Gmail, and the script stores only a bounded history of request references/status to limit duplicate sends. If submission fails or confirmation is uncertain, the browser retains the design and displays a failure message; customers can retry or contact Blackbeard.

The client-generated merchandise subtotal is an estimate to review before creating the actual invoice; there is no automatic payment. Google Mail acceptance is not a guarantee of inbox placement. No change to product prices or designer options.

Official documentation: https://developers.google.com/apps-script/guides/web ; https://developers.google.com/apps-script/reference/mail/mail-app ; https://developers.google.com/apps-script/guides/services/quotas


## Carbon fiber kit quote requests
Deployment version 4 adds a backward-compatible `kind: "kit"` branch to the existing endpoint. The four independently selected component styles and vehicle are validated against the storefront options. The browser composites the front and rear mockups on the aligned vehicle atlas and sends two JPEG attachments. The server attaches a separate design specification, formats an escaped, readable quote email, and supplies the existing fixed recipient and customer Reply-To. Pricing is on request, not a charge; a stored configuration link is reconstructed from validated selections. Existing apparel clients that omit `kind` and all existing rate and duplicate safeguards remain supported. Health now reports `emailFormat: 3` and `kitQuotes: true`. No new permission or hosting setup is needed.
