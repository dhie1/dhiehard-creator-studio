# Dhiehard Creator Studio

Official website and studio for Dhiehard Creator Studio, a creator workspace
that helps creators organize original vertical videos and publish
creator-reviewed content to TikTok through Login Kit and the Content Posting
API (Direct Post and inbox draft). The TikTok integration is in sandbox
testing and platform review; public availability begins only after TikTok
approves the required permissions and the Content Posting API audit. Posts
from unaudited clients are restricted to private (`SELF_ONLY`) viewing and
can only be made to private accounts.

## Public URLs

- Website: https://dhie1.github.io/dhiehard-creator-studio/
- Studio: https://dhie1.github.io/dhiehard-creator-studio/studio.html
- Privacy Policy: https://dhie1.github.io/dhiehard-creator-studio/privacy.html
- Terms of Service: https://dhie1.github.io/dhiehard-creator-studio/terms.html
- TikTok OAuth redirect URI: https://dhie1.github.io/dhiehard-creator-studio/callback.html
- Support: dhiehardiana@gmail.com

## TikTok app details prepared

- Organization: `dhiehard`
- App name: `Dhiehard Creator Studio`
- App ID: `7719087212743133236`
- Platform: Web
- Products: Login Kit and Content Posting API
- Direct Post: enabled in the draft form
- Scopes: `user.info.basic`, `video.upload`, `video.publish`
- Suggested category: **Productivity** (choose the closest equivalent if TikTok's live category list uses a different label)
- App icon: `assets/app-icon.png` (1024×1024 PNG)

### App description (113/120 characters)

> Prepare original vertical videos and publish to TikTok with creator-reviewed captions, privacy, and interactions.

### App review explanation draft (864/1000 characters)

> Dhiehard Creator Studio helps creators prepare original vertical videos and publish selected videos to their own TikTok accounts. Login Kit lets the creator authorize access on TikTok and return through our registered callback; user.info.basic identifies the connected account before posting. In the studio posting screen, the creator reviews the video, caption, privacy level, comments, Duet, Stitch, commercial-content disclosure, and AI-generated-content label, then explicitly confirms. With video.publish, Content Posting API Direct Post publishes only after that confirmation; with video.upload, the video is sent to the creator's TikTok inbox as a draft to finish in the TikTok app. The service then checks publication status. It is designed for original stories, licensed media, product demos, and local-business videos, not unauthorized reposting or spam.

## Architecture

- **Frontend** (GitHub Pages): `index.html`, `studio.html` + `studio.js`,
  `callback.html`, `privacy.html`, `terms.html`, `styles.css`, `config.js`.
  `config.js` holds only the backend origin (`window.DCS_API_BASE`), never a
  secret or token.
- **Backend** (Vercel serverless functions, Node, no dependencies): `api/`.
  The TikTok client secret and user tokens exist only here. The browser
  receives an AES-256-GCM encrypted session (key derived from the client
  secret) and never sees raw access/refresh tokens. CORS allows only
  `https://dhie1.github.io`.

### API endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/config` | Backend readiness, public client key, redirect URI, scopes, authorize URL |
| `POST /api/oauth/token` | Exchange authorization code for an encrypted session |
| `POST /api/session/refresh-or-validate` | Validate session, refresh/rotate tokens when near expiry |
| `POST /api/user-info` | Connected account (`user.info.basic`) |
| `POST /api/creator-info` | Creator privacy/interaction options for the posting screen |
| `POST /api/direct-post-init` | Initialize Direct Post (`video.publish`), returns publish ID + upload URL |
| `POST /api/inbox-init` | Initialize inbox draft upload (`video.upload`) |
| `POST /api/post-status` | Poll publication status |
| `POST /api/revoke` | Revoke the access token on disconnect (shape verified from TikTok docs; not yet exercised live) |

The browser uploads the video file in 10 MB chunks directly to the
TikTok-issued upload URL, then polls `/api/post-status`.

## Vercel deployment

1. Import this GitHub repository (`dhie1/dhiehard-creator-studio`) into
   Vercel as a new project. No framework preset or build command is needed;
   Vercel serves the static files and the `api/` functions as-is.
2. In the Vercel project settings, add these environment variables
   (Production, and Preview if desired). Use the **Sandbox** client key and
   secret while testing, then switch to the production app credentials after
   TikTok approval:
   - `TIKTOK_CLIENT_KEY`
   - `TIKTOK_CLIENT_SECRET`
3. Deploy, then set `window.DCS_API_BASE` in `config.js` to the Vercel
   origin (for example `https://dhiehard-creator-studio.vercel.app`),
   commit, and push so GitHub Pages serves the updated config.
4. Verify `GET <vercel-origin>/api/config` returns `configured: true`, then
   open the studio, connect the sandbox target account, and run the demo
   flow below.

Never commit the client secret, tokens, or authorization codes to this
repository, and never paste them into chat or email. Rotate the secret in
the TikTok developer portal if it is ever exposed; existing encrypted
sessions become invalid after rotation and creators simply reconnect.

## Demo flow (app review recording)

1. Open https://dhie1.github.io/dhiehard-creator-studio/ and go to the studio.
2. Choose **Connect TikTok**; authorize on TikTok's page with the sandbox
   target account; return through the registered callback to the studio.
3. Confirm the connected account is shown, choose an original vertical
   video, review caption, privacy (private while unaudited), comments,
   Duet, Stitch, commercial-content and AI-generated labels.
4. Tick the explicit confirmation and publish with Direct Post; show the
   upload progress and the publication status result.
5. Optionally repeat with **Send to TikTok inbox draft** to demonstrate
   `video.upload`.

## Security notes

- This public repository and website must never contain a TikTok client
  secret, access token, refresh token, authorization code, password, or
  other credential.
- `callback.html` verifies the OAuth `state`, removes the code from the
  visible URL, and sends the code only to the Dhiehard Creator Studio
  backend when configured. It loads no analytics. If the backend is not
  configured or the exchange fails, it falls back to showing the code
  locally for the protected Dhiehard helper.
- Backend responses never include raw tokens; sessions are encrypted with
  AES-256-GCM. Upload URLs are returned only to the creator's browser for
  the chunked upload and are never logged.
- The TikTok integration remains subject to TikTok app review and the
  separate Content Posting API audit. This website does not claim that
  either approval has been granted.

## Local files

- `index.html` — official website and posting-flow preview
- `studio.html`, `studio.js` — functional studio (connect, review, publish)
- `config.js` — backend origin configuration (no secrets)
- `callback.html` — TikTok OAuth callback
- `privacy.html` — Privacy Policy
- `terms.html` — Terms of Service
- `styles.css` — site styles
- `api/` — Vercel serverless backend
- `assets/app-icon.png` — 1024×1024 application icon
