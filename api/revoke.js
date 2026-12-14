'use strict';
const { makeHandler, ensureSession, tiktokFetch, requireConfigured } = require('./_lib');

// Revoke shape verified against TikTok developer docs (OAuth for TikTok
// Minis / revoke access): POST /v2/oauth/revoke/ form client_key,
// client_secret, token. Not yet exercised against a live account.
module.exports = makeHandler('POST', async (body) => {
  const { clientKey, clientSecret } = requireConfigured();
  const { data } = await ensureSession(body && body.session);
  await tiktokFetch('/v2/oauth/revoke/', {
    form: {
      client_key: clientKey,
      client_secret: clientSecret,
      token: data.accessToken,
    },
  });
  return { revoked: true };
});
