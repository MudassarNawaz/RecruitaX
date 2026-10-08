# Google sign-in setup

1. Open https://console.cloud.google.com/ and select your RecruitaX project.
2. In Google Auth Platform, configure Branding (app name, support email and developer contact), and Audience. If the app is in Testing, add your Google account as a test user.
3. Under Clients, create an OAuth client with application type **Web application**.
4. Add `http://localhost:5173` to **Authorized JavaScript origins**. If you use another frontend origin, add its exact scheme, hostname and port too. This implementation uses the Google button's JavaScript callback; it does not require a redirect URI.
5. Copy the client ID ending in `.apps.googleusercontent.com` into both files:

   - `backend/.env`: `GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com`
   - `frontend/.env`: `VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com`

   Use the same client ID in both. A client secret is not needed for this flow. Never put a client secret in a VITE variable.
6. Restart backend and frontend. Backend startup adds the Google identity column and index automatically.
7. On Create Account, choose Candidate or HR Manager, accept the terms, then Continue with Google. Google supplies the name and verified email; the normal password/phone fields are for email registration only.
8. Existing Candidate/HR accounts with the same Google-authoritative email are linked without changing their password or role. Sign-in with a mismatched role or deactivated account is rejected. Admin uses email/password only; Google cannot create or access an Admin account.
9. Before deploying, add the actual HTTPS frontend origin to the Google client and configure the same environment variables in the hosting services. Rebuild the frontend after changing VITE variables. Configure the Google audience/publishing state for your intended users.

Gmail and managed Google Workspace accounts are supported. Other mailbox addresses used for Google accounts should use RecruitaX's email verification flow. New Google users can set a password later through Forgot Password.

If Google is blocked by the browser/network, use email sign-in. No Google credentials are included in this repository; a disabled button means the frontend client ID is missing or the Google script failed to load.

References: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid and https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
