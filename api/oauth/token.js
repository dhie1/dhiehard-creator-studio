'use strict';
const { makeHandler, HttpError, REDIRECT_URI, exchangeCode, encryptSession } = require('../_lib');

module.exports = makeHandler('POST', async (body) => {
  const code = body && body.code;
  const redirectUri = body && body.redirectUri;
  if (typeof code !== 'string' || !code || code.length > 512) {
    throw new HttpError(400, 'invalid_code', 'A valid authorization code is required.');
  }
  if (redirectUri !== REDIRECT_URI) {
    throw new HttpError(400, 'redirect_uri_mismatch', 'redirectUri must exactly match the registered callback.');
  }
  const data = await exchangeCode(code, redirectUri);
  return {
    session: encryptSession(data),
    openId: data.openId,
    scope: data.scope,
    expiresIn: Math.max(0, Math.floor((data.accessExpiresAt - Date.now()) / 1000)),
  };
});
