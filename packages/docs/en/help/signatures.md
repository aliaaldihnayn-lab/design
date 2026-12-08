---
title: Signatures and signing PDFs
description: Draw, type or upload a signature, place it in a document, sign a PDF with a PAdES digital certificate, and send documents for signature through Lawha Cloud.
layout: help
help:
  category: documents
  order: 2
  keywords: [signature, sign, e-signature, digital signature, pades, certificate, p12, pfx, sign pdf, send for signature, signers, audit trail, envelope, docusign]
  related: [document-editor, collaboration]
---

# Signatures and signing PDFs

## Add your signature to a document

1. In the document editor choose **Add signature**.
2. **Draw** it, **Type** your name and pick a **Style**, or **Upload** an image.
3. Choose **Insert signature**.

## Sign a PDF digitally

1. Choose **Sign PDF** and **Choose PDF**.
2. Under **Certificate**, **Create certificate** or **Import .p12 or .pfx** (RSA keys are supported). Your private key stays on this device.
3. Enter your **Full name**, **Email**, **Reason** and **Location**.
4. Choose **Invisible**, or **Visible, where you place it** and click or drag on the page to place it.
5. **Sign and save**. The PDF gets a PAdES signature, so PDF readers show who signed and detect any later change.

A self-signed certificate proves the file was not changed; readers mark the signer as not verified until they trust the certificate.

## Send for signature

1. Connect a Lawha Cloud server in **Settings → Cloud**.
2. Choose **Send for signature**, add **Signers**, a **Subject** and a **Message**, and **Send**.
3. Signers get an email with a link to read and sign (**Agree and sign**) or **Decline**.
4. **Signature requests** lists each request: **Waiting for signatures**, **Completed**, **Declined** or **Cancelled**, with each signer's state and the **Audit trail**. **Download signed PDF** when it is complete.
