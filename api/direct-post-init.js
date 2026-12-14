'use strict';
const { makeHandler, ensureSession, tiktokFetch, validatePostInfo, validateSourceInfo } = require('./_lib');

module.exports = makeHandler('POST', async (body) => {
  const postInfo = validatePostInfo(body && body.postInfo);
  const sourceInfo = validateSourceInfo(body && body.sourceInfo);
  const { data, session } = await ensureSession(body && body.session);
  const result = await tiktokFetch('/v2/post/publish/video/init/', {
    accessToken: data.accessToken,
    json: { post_info: postInfo, source_info: sourceInfo },
  });
  const publish = result.data || {};
  // upload_url is returned to the creator's browser for the chunked PUT
  // upload only; it is never logged.
  return { publishId: publish.publish_id || '', uploadUrl: publish.upload_url || '', session };
});
