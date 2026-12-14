'use strict';
const { makeHandler, HttpError, ensureSession, tiktokFetch } = require('./_lib');

module.exports = makeHandler('POST', async (body) => {
  const publishId = body && body.publishId;
  if (typeof publishId !== 'string' || !publishId || publishId.length > 128) {
    throw new HttpError(400, 'invalid_publish_id', 'A valid publishId is required.');
  }
  const { data, session } = await ensureSession(body && body.session);
  const result = await tiktokFetch('/v2/post/publish/status/fetch/', {
    accessToken: data.accessToken,
    json: { publish_id: publishId },
  });
  return { status: result.data || {}, session };
});
