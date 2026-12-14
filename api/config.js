'use strict';
const { makeHandler, env, REDIRECT_URI, SCOPES, AUTHORIZE_URL } = require('./_lib');

module.exports = makeHandler('GET', async () => {
  const { clientKey, clientSecret } = env();
  const configured = Boolean(clientKey && clientSecret);
  return {
    configured,
    // The client key is a public identifier used in the authorize URL.
    clientKey: configured ? clientKey : null,
    redirectUri: REDIRECT_URI,
    scopes: SCOPES,
    authorizeUrl: AUTHORIZE_URL,
  };
});
