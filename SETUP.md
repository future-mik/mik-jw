
# GJW+MIK — Installation and Deployment

## 1. Repository files

The repository should contain:

- index.html
- manifest.json
- service-worker.js
- firebase-messaging-sw.js
- worker.js
- wrangler.toml
- firestore.rules
- mik+jw.svg

## 2. Firebase setup

Open Firebase Console:
https://console.firebase.google.com/

Select project: mik-jw.

Confirm:
- Authentication → Email/Password is enabled.
- Cloud Firestore is created.
- The two authorised accounts exist.
- The supplied firestore.rules have been published.

Never share either account's private password or PIN.

## 3. Cloudflare R2 setup

Open:
https://dash.cloudflare.com/

Go to R2 Object Storage.

Create a bucket named:

gjw-mik-media

The bucket name must match wrangler.toml.

## 4. Cloudflare Worker setup

Open Workers & Pages.

Create or deploy a Worker named:

gjw-mik-api

Upload worker.js as its entry-point code.

In Worker Settings → Bindings, add:

- Type: R2 bucket
- Variable name: MEDIA
- Bucket: gjw-mik-media

## 5. Add the Firebase service account secret

In Google Cloud Console, select project mik-jw.

Create a service account for the Worker.

Grant only the permissions needed for:
- Firebase Cloud Messaging API
- Firestore document access for the Worker

Enable the Firebase Cloud Messaging API.

Create a JSON key for the service account.

In Cloudflare Worker Settings → Variables and Secrets, add:

Name:
FIREBASE_SERVICE_ACCOUNT

Value:
Paste the complete service-account JSON.

Mark it as a Secret.

NEVER upload this JSON key to GitHub or share it publicly.

## 6. Deploy the Worker

Deploy the Worker.

Its expected address will resemble:

https://gjw-mik-api.YOUR-SUBDOMAIN.workers.dev

Open the Worker URL in a browser.

Expected response:

{"platform":"GJW+MIK","status":"running"}

## 7. Connect the website to the Worker

Open index.html.

Find:

const WORKER_URL="https://REPLACE-WITH-YOUR-WORKER.workers.dev";

Replace the placeholder with your actual Worker URL.

Commit the change.

## 8. Configure Firebase Web Push

In Firebase Console:

Project settings → Cloud Messaging → Web Push certificates.

Generate or retrieve the public VAPID key.

Open index.html.

Find:

const VAPID_PUBLIC_KEY="REPLACE_WITH_FIREBASE_WEB_PUSH_CERTIFICATE_KEY";

Replace the placeholder with the public VAPID key.

Commit the change.

The public VAPID key is not the service-account private key.

## 9. Test the application

Test with both authorised accounts on separate devices.

Check:
- Login.
- Sending and receiving text messages.
- Replies.
- Read receipts.
- Typing indicator.
- Message search.
- Photo upload and viewing.
- Video upload and viewing.
- Voice-note recording and playback.
- 24-hour and 48-hour media expiry.
- Push notifications.
- PWA installation.

## 10. Important security notes

- Only the two authorised Firebase UIDs should access the private room.
- Never publish private PINs or passwords.
- Never expose the Firebase service-account JSON.
- Do not commit secret credentials.
- Test Firestore rules before relying on the application.
- The application does not currently provide end-to-end encryption.
- Test on both devices before treating notifications and media expiry as operational.

## 11. Cost monitoring

Cloudflare Workers and R2 have free usage allowances, but usage beyond those limits may incur charges.

Check current pricing and set billing alerts.

https://developers.cloudflare.com/workers/platform/pricing/

https://developers.cloudflare.com/r2/pricing/
