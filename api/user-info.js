'use strict';
const { makeHandler, ensureSession, tiktokFetch } = require('./_lib');

module.exports = makeHandler('POST', async (body) => {
  const { data, session } = await ensureSession(body && body.session);
  const result = await tiktokFetch(
    '/v2/user/info/?fields=open_id,union_id,avatar_url,display_name',
    { method: 'GET', accessToken: data.accessToken }
  );
  return { user: (result.data && result.data.user) || {}, session };
});
