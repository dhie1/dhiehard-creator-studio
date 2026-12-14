'use strict';
const { makeHandler, ensureSession, tiktokFetch, validateSourceInfo } = require('./_lib');

module.exports = makeHandler('POST', async (body) => {
  const sourceInfo = validateSourceInfo(body && body.sourceInfo);
  const { data, session } = await ensureSession(body && body.session);
  const result = await tiktokFetch('/v2/post/publish/inbox/video/init/', {
    accessToken: data.accessToken,
    json: { source_info: sourceInfo },
  });
  const publish = result.data || {};
  return { publishId: publish.publish_id || '', uploadUrl: publish.upload_url || '', session };
});
