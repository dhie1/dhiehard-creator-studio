'use strict';

const crypto = require('node:crypto');

const ALLOWED_ORIGIN = 'https://dhie1.github.io';
const REDIRECT_URI = 'https://dhie1.github.io/dhiehard-creator-studio/callback.html';
const SCOPES = ['user.info.basic', 'video.upload', 'video.publish'];
const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TIKTOK_API = 'https://open.tiktokapis.com';
const PRIVACY_LEVELS = [
  'PUBLIC_TO_EVERYONE',
  'MUTUAL_FOLLOW_FRIENDS',
  'FOLLOWER_OF_CREATOR',
  'SELF_ONLY',
];
const MAX_BODY_BYTES = 64 * 1024;
const REFRESH_SKEW_MS = 5 * 60 * 1000;

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function env() {
  return {
    clientKey: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
  };
}

function requireConfigured() {
  const { clientKey, clientSecret } = env();
  if (!clientKey || !clientSecret) {
    throw new HttpError(503, 'backend_not_configured', 'The Dhiehard Creator Studio backend is not configured yet.');
  }
  return { clientKey, clientSecret };
}

function applyCors(req, res) {
  const origin = req.headers && req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin === ALLOWED_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  return !origin || origin === ALLOWED_ORIGIN;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'object') return req.body;
    try {
      return JSON.parse(String(req.body));
    } catch {
      throw new HttpError(400, 'invalid_json', 'Request body must be valid JSON.');
    }
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'body_too_large', 'Request body is too large.');
    }
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body must be valid JSON.');
  }
}

// Wraps a handler with CORS, method checking, JSON body parsing and
// uniform error responses. Handler receives (body, req) and returns
// { status?, payload } or a plain payload object.
function makeHandler(method, handler) {
  return async function (req, res) {
    try {
      const corsOk = applyCors(req, res);
      if (req.method === 'OPTIONS') {
        if (!corsOk) return sendJson(res, 403, { error: { code: 'origin_not_allowed', message: 'Origin not allowed.' } });
        res.statusCode = 204;
        res.setHeader('Cache-Control', 'no-store');
        return res.end();
      }
      if (!corsOk) {
        return sendJson(res, 403, { error: { code: 'origin_not_allowed', message: 'Origin not allowed.' } });
      }
      if (req.method !== method) {
        res.setHeader('Allow', method + ', OPTIONS');
        return sendJson(res, 405, { error: { code: 'method_not_allowed', message: 'Method not allowed.' } });
      }
      const body = method === 'POST' ? await readJsonBody(req) : {};
      const result = await handler(body, req);
      const status = result && Number.isInteger(result.status) ? result.status : 200;
      const payload = result && result.payload !== undefined ? result.payload : result;
      return sendJson(res, status, payload);
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, { error: { code: err.code, message: err.message } });
      }
      // Never log request bodies, tokens, secrets or upload URLs.
      console.error('Unhandled backend error:', err && err.name ? err.name : 'Error');
      return sendJson(res, 500, { error: { code: 'internal_error', message: 'Internal server error.' } });
    }
  };
}

// ---- Session encryption (AES-256-GCM, key = SHA-256(client_secret)) ----

function sessionKey() {
  const { clientSecret } = requireConfigured();
  return crypto.createHash('sha256').update(clientSecret, 'utf8').digest();
}

function encryptSession(data) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(data), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.');
}

function decryptSession(session) {
  if (typeof session !== 'string' || !session) {
    throw new HttpError(401, 'session_required', 'A connected TikTok session is required.');
  }
  const parts = session.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new HttpError(401, 'session_invalid', 'The session is invalid. Please reconnect TikTok.');
  }
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', sessionKey(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const data = JSON.parse(plaintext);
    if (!data.accessToken || !data.refreshToken) throw new Error('missing tokens');
    return data;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'session_invalid', 'The session is invalid. Please reconnect TikTok.');
  }
}

function sessionFromTokenResponse(token) {
  const now = Date.now();
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    openId: token.open_id || '',
    scope: token.scope || '',
    accessExpiresAt: now + Number(token.expires_in || 7200) * 1000,
    refreshExpiresAt: now + Number(token.refresh_expires_in || 15552000) * 1000,
  };
}

// ---- TikTok API calls ----

function tiktokError(data, httpStatus) {
  // OAuth errors: { error: 'invalid_grant', error_description: '...' }
  // API errors:   { error: { code: '...', message: '...', log_id: '...' } }
  let code = 'tiktok_error';
  let message = 'TikTok returned an error.';
  if (data && typeof data.error === 'string') {
    code = data.error;
    message = data.error_description || message;
  } else if (data && data.error && typeof data.error === 'object') {
    code = data.error.code || code;
    message = data.error.message || message;
  }
  let status = 502;
  if (code === 'access_token_invalid') status = 401;
  else if (code === 'scope_not_authorized') status = 403;
  else if (code === 'rate_limit_exceeded') status = 429;
  else if (httpStatus >= 400 && httpStatus < 500) status = httpStatus;
  else if (httpStatus === 200) status = 400;
  return new HttpError(status, code, message);
}

async function tiktokFetch(path, { method = 'POST', accessToken, form, json } = {}) {
  const headers = { 'Cache-Control': 'no-cache' };
  let body;
  if (accessToken) headers.Authorization = 'Bearer ' + accessToken;
  if (form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(form).toString();
  } else if (json !== undefined) {
    headers['Content-Type'] = 'application/json; charset=UTF-8';
    body = JSON.stringify(json);
  }
  let response;
  try {
    response = await fetch(TIKTOK_API + path, { method, headers, body });
  } catch {
    throw new HttpError(502, 'tiktok_unreachable', 'Could not reach TikTok. Please try again.');
  }
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new HttpError(502, 'tiktok_bad_response', 'TikTok returned an unreadable response.');
    }
  }
  const oauthError = typeof data.error === 'string' && data.error;
  const apiError = data.error && typeof data.error === 'object' && data.error.code && data.error.code !== 'ok';
  if (!response.ok || oauthError || apiError) {
    throw tiktokError(data, response.status);
  }
  return data;
}

async function exchangeCode(code, redirectUri) {
  const { clientKey, clientSecret } = requireConfigured();
  const token = await tiktokFetch('/v2/oauth/token/', {
    form: {
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    },
  });
  if (!token.access_token || !token.refresh_token) {
    throw new HttpError(502, 'tiktok_bad_response', 'TikTok did not return a complete token response.');
  }
  return sessionFromTokenResponse(token);
}

async function refreshSession(data) {
  const { clientKey, clientSecret } = requireConfigured();
  const token = await tiktokFetch('/v2/oauth/token/', {
    form: {
      client_key: clientKey,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: data.refreshToken,
    },
  });
  if (!token.access_token || !token.refresh_token) {
    throw new HttpError(502, 'tiktok_bad_response', 'TikTok did not return a complete token response.');
  }
  const refreshed = sessionFromTokenResponse(token);
  if (!refreshed.openId) refreshed.openId = data.openId;
  if (!refreshed.scope) refreshed.scope = data.scope;
  return refreshed;
}

// Decrypts the session and refreshes the access token when it is expired
// or close to expiry. Returns { data, session } where session is the
// (possibly rotated) encrypted session the client must store.
async function ensureSession(session) {
  let data = decryptSession(session);
  let current = session;
  if (!data.accessExpiresAt || data.accessExpiresAt - Date.now() < REFRESH_SKEW_MS) {
    if (data.refreshExpiresAt && data.refreshExpiresAt <= Date.now()) {
      throw new HttpError(401, 'session_expired', 'The TikTok session has expired. Please reconnect TikTok.');
    }
    data = await refreshSession(data);
    current = encryptSession(data);
  }
  return { data, session: current };
}

// ---- Validation ----

function validateSourceInfo(sourceInfo) {
  if (!sourceInfo || typeof sourceInfo !== 'object') {
    throw new HttpError(400, 'invalid_source_info', 'sourceInfo is required.');
  }
  if (sourceInfo.source !== 'FILE_UPLOAD') {
    throw new HttpError(400, 'invalid_source_info', 'Only FILE_UPLOAD is supported by this studio.');
  }
  const videoSize = sourceInfo.video_size;
  const chunkSize = sourceInfo.chunk_size;
  const totalChunks = sourceInfo.total_chunk_count;
  const maxVideoSize = 10 * 1024 * 1024 * 1024;
  const maxChunkSize = 64 * 1024 * 1024;
  if (!Number.isInteger(videoSize) || videoSize <= 0 || videoSize > maxVideoSize) {
    throw new HttpError(400, 'invalid_source_info', 'video_size must be a positive integer within the supported limit.');
  }
  if (!Number.isInteger(chunkSize) || chunkSize <= 0 || chunkSize > maxChunkSize) {
    throw new HttpError(400, 'invalid_source_info', 'chunk_size must be a positive integer no larger than 64 MB.');
  }
  if (chunkSize > videoSize) {
    throw new HttpError(400, 'invalid_source_info', 'chunk_size must not exceed video_size.');
  }
  const expectedChunks = Math.ceil(videoSize / chunkSize);
  if (!Number.isInteger(totalChunks) || totalChunks !== expectedChunks) {
    throw new HttpError(400, 'invalid_source_info', 'total_chunk_count does not match video_size and chunk_size.');
  }
  return {
    source: 'FILE_UPLOAD',
    video_size: videoSize,
    chunk_size: chunkSize,
    total_chunk_count: totalChunks,
  };
}

function validatePostInfo(postInfo) {
  if (!postInfo || typeof postInfo !== 'object') {
    throw new HttpError(400, 'invalid_post_info', 'postInfo is required.');
  }
  if (!PRIVACY_LEVELS.includes(postInfo.privacy_level)) {
    throw new HttpError(400, 'invalid_post_info', 'privacy_level must be one of: ' + PRIVACY_LEVELS.join(', ') + '.');
  }
  const title = postInfo.title === undefined ? '' : postInfo.title;
  if (typeof title !== 'string' || title.length > 2200) {
    throw new HttpError(400, 'invalid_post_info', 'title must be a string of at most 2200 characters.');
  }
  const boolFields = [
    'disable_duet',
    'disable_stitch',
    'disable_comment',
    'brand_content_toggle',
    'brand_organic_toggle',
    'is_aigc',
  ];
  const clean = { privacy_level: postInfo.privacy_level, title };
  for (const field of boolFields) {
    const value = postInfo[field] === undefined ? false : postInfo[field];
    if (typeof value !== 'boolean') {
      throw new HttpError(400, 'invalid_post_info', field + ' must be a boolean.');
    }
    clean[field] = value;
  }
  if (postInfo.video_cover_timestamp_ms !== undefined) {
    const ts = postInfo.video_cover_timestamp_ms;
    if (!Number.isInteger(ts) || ts < 0) {
      throw new HttpError(400, 'invalid_post_info', 'video_cover_timestamp_ms must be a non-negative integer.');
    }
    clean.video_cover_timestamp_ms = ts;
  }
  return clean;
}

module.exports = {
  ALLOWED_ORIGIN,
  REDIRECT_URI,
  SCOPES,
  AUTHORIZE_URL,
  PRIVACY_LEVELS,
  HttpError,
  env,
  requireConfigured,
  makeHandler,
  encryptSession,
  decryptSession,
  sessionFromTokenResponse,
  ensureSession,
  exchangeCode,
  tiktokFetch,
  validateSourceInfo,
  validatePostInfo,
};
