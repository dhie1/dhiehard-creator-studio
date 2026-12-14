# Dhiehard Creator Studio

Official static website for Dhiehard Creator Studio, a creator workspace being prepared to help creators organize original vertical videos and publish creator-reviewed content to TikTok through Login Kit and the Content Posting API Direct Post flow.

## Public URLs

- Website: https://dhie1.github.io/dhiehard-creator-studio/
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

### App review explanation draft (775/1000 characters)

> Dhiehard Creator Studio helps creators prepare original vertical videos and publish selected videos to their own TikTok accounts. Login Kit lets the creator authorize access on TikTok and return through our registered callback; user.info.basic identifies the connected account before posting. In the posting screen, the creator reviews the video, caption, privacy level, comments, Duet, Stitch, commercial-content disclosure, and AI-generated-content label. Content Posting API video.upload transfers the creator-selected file, and video.publish completes Direct Post only after creator confirmation. The service then checks publication status. It is designed for original stories, licensed media, product demos, and local-business videos, not unauthorized reposting or spam.

## Security notes

- This public repository and website must never contain a TikTok client secret, access token, refresh token, authorization code, password, or other credential.
- `callback.html` reads the authorization result locally in the browser, does not load analytics, and does not send an authorization code to a third-party server.
- Tokens belong only in protected local/server-side credential storage used by the authorized publishing helper.
- The TikTok integration remains subject to TikTok app review and the separate Content Posting API audit. This website does not claim that either approval has been granted.

## Local files

- `index.html` — official website and posting-flow preview
- `privacy.html` — Privacy Policy
- `terms.html` — Terms of Service
- `callback.html` — TikTok OAuth callback
- `styles.css` — site styles
- `assets/app-icon.png` — 1024×1024 application icon
