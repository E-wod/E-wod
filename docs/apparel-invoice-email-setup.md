# Apparel invoice requests
The three apparel designers send their native multipart forms to FormSubmit, which forwards to `mrericsouza@gmail.com`. No Netlify environment variables, server function, paid account or mail-service API key are required by this implementation. The default FormSubmit confirmation/CAPTCHA flow is retained.

## One-time activation before accepting customer requests
1. Submit a small sample quote from the apparel designer with non-sensitive test artwork.
2. Open the FormSubmit verification message in the destination Gmail account and confirm the form. Check spam if needed.
3. Submit a second sample with an original on each garment side. Check Gmail for the itemized quote, both full-garment JPEG mockups and the unmodified original uploads. The first submission before verification does not retain attachments. Confirm delivery before sharing the order link with customers.

## What arrives
- Contact name/email with reply-to, estimate reference, itemized garment/size/quantity/print charges, layout data and estimated subtotal.
- Front and back 900×900 JPEG mockups (even if one side is blank).
- All selected original customer files, deduplicating a copied layer on the other side. Files are renamed with a side/index prefix, but the original bytes are preserved. Layout data maps each layer to its filename.
- The combined size of the original images and both mockups cannot exceed 10 MB. Requests over the limit stop before submission. Artwork is only transferred on explicit submission to FormSubmit, a third-party email service.

The estimate is generated in the browser; verify options and prices before invoicing. No payment or automatically payable invoice is created. A provider confirmation alone is not proof of inbox delivery.

Reference: https://formsubmit.co/documentation and https://formsubmit.co/faq
