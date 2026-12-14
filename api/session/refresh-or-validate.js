'use strict';
const { makeHandler, ensureSession } = require('../_lib');

module.exports = makeHandler('POST', async (body) => {
  const { data, session } = await ensureSession(body && body.session);
  return {
    session,
    openId: data.openId,
    scope: data.scope,
    expiresIn: Math.max(0, Math.floor((data.accessExpiresAt - Date.now()) / 1000)),
  };
});
