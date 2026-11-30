# Google sign-in

The button is at the front door (`/enter`). The flow is code-complete and waits on two environment values.

1. console.cloud.google.com → create/pick a project
2. APIs & Services → OAuth consent screen → External; name **Massai**; scopes `openid email profile`
3. APIs & Services → Credentials → Create credentials → OAuth client ID → **Web application**
4. Authorised redirect URI: `https://massai-itu.ca/auth/google/callback`
5. Render → Environment: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` → redeploy

What happens then: `/auth/google` redirects to Google with a signed `state` cookie (10 min, HttpOnly),
`/auth/google/callback` exchanges the code, verifies the email, creates or finds an account
(`massai_accounts.email`, `google_sub`), mints Massai's own `dsh_member` cookie for **one year**, and lands
where the person was going. Google is asked once; after that Massai recognises the device and never asks
again. Scopes are only openid/email/profile; no Drive, no contacts, no mail.

Failure modes (all land back on `/enter` with a sentence):
- `google=missing` — env not set
- `google=cancelled` — person closed Google
- `google=state` — state missing/expired (CSRF guard)
- `google=profile` — Google did not confirm an email
