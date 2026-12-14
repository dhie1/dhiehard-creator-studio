'use strict';
const { makeHandler, ensureSession, tiktokFetch } = require('./_lib');

module.exports = makeHandler('POST', async (body) => {
  const { data, session } = await ensureSession(body && body.session);
  const result = await tiktokFetch('/v2/post/publish/creator_info/query/', {
    accessToken: data.accessToken,
    json: {},
  });
  return { creatorInfo: result.data || {}, session };
});
