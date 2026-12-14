'use strict';
(function () {
  var API_BASE = (window.DCS_API_BASE || '').replace(/\/+$/, '');
  var SESSION_KEY = 'dcs_session';
  var STATE_KEY = 'dcs_oauth_state';
  var CHUNK_SIZE = 10 * 1024 * 1024;
  var PRIVACY_LABELS = {
    PUBLIC_TO_EVERYONE: 'Public — everyone',
    MUTUAL_FOLLOW_FRIENDS: 'Friends — mutual followers',
    FOLLOWER_OF_CREATOR: 'Followers',
    SELF_ONLY: 'Only me — private'
  };

  var els = {};
  ['studio-error', 'studio-message', 'connect-status', 'connect-button',
   'disconnect-button', 'account-box', 'account-avatar', 'account-name',
   'account-meta', 'post-card', 'post-form', 'video-file', 'video-meta',
   'direct-fields', 'caption', 'caption-count', 'privacy',
   'disable-comment', 'disable-duet', 'disable-stitch', 'brand-organic',
   'brand-content', 'is-aigc', 'consent', 'publish-button',
   'upload-progress', 'progress-bar', 'progress-label', 'post-status'
  ].forEach(function (id) { els[id] = document.getElementById(id); });

  var backendConfig = null;
  var creatorInfo = null;

  function showError(message) {
    els['studio-error'].textContent = message;
    els['studio-error'].hidden = !message;
  }
  function showMessage(message) {
    els['studio-message'].textContent = message;
    els['studio-message'].hidden = !message;
  }
  function getSession() {
    try { return window.localStorage.getItem(SESSION_KEY) || ''; } catch (e) { return ''; }
  }
  function setSession(session) {
    try {
      if (session) window.localStorage.setItem(SESSION_KEY, session);
      else window.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* storage unavailable */ }
  }

  function api(path, body) {
    if (!API_BASE) return Promise.reject(new Error('Backend is not configured yet.'));
    var options = { headers: { 'Content-Type': 'application/json' } };
    if (body === undefined) {
      options.method = 'GET';
    } else {
      options.method = 'POST';
      options.body = JSON.stringify(body);
    }
    return fetch(API_BASE + path, options).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var err = (data && data.error) || {};
          throw new Error(err.message || ('Request failed (HTTP ' + response.status + ').'));
        }
        if (data && data.session) setSession(data.session);
        return data;
      });
    });
  }

  function randomState() {
    var bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }

  function connect() {
    showError('');
    if (!backendConfig || !backendConfig.configured) {
      showError('The backend is not configured yet, so TikTok cannot be connected.');
      return;
    }
    var state = randomState();
    try { window.sessionStorage.setItem(STATE_KEY, state); } catch (e) { /* ignore */ }
    var params = new URLSearchParams({
      client_key: backendConfig.clientKey,
      scope: backendConfig.scopes.join(','),
      response_type: 'code',
      redirect_uri: backendConfig.redirectUri,
      state: state
    });
    window.location.href = backendConfig.authorizeUrl + '?' + params.toString();
  }

  function disconnect() {
    showError('');
    var session = getSession();
    var done = function () {
      setSession('');
      creatorInfo = null;
      renderDisconnected('Disconnected. Connect TikTok to publish again.');
    };
    if (!session) return done();
    els['disconnect-button'].disabled = true;
    api('/api/revoke', { session: session }).then(done).catch(function (err) {
      // Even if revoke fails (for example the token already expired),
      // remove the local session so the creator is disconnected here.
      showMessage('Local session removed. TikTok revoke reported: ' + err.message);
      done();
    }).then(function () { els['disconnect-button'].disabled = false; });
  }

  function renderDisconnected(message) {
    els['connect-status'].textContent = message;
    els['account-box'].hidden = true;
    els['post-card'].hidden = true;
    els['disconnect-button'].hidden = true;
    els['connect-button'].hidden = false;
    els['connect-button'].disabled = !(backendConfig && backendConfig.configured);
  }

  function applyCreatorInfo(info) {
    creatorInfo = info || {};
    var options = creatorInfo.privacy_level_options || ['SELF_ONLY'];
    els.privacy.innerHTML = '';
    options.forEach(function (level) {
      var option = document.createElement('option');
      option.value = level;
      option.textContent = PRIVACY_LABELS[level] || level;
      els.privacy.appendChild(option);
    });
    els.privacy.value = options.indexOf('SELF_ONLY') >= 0 ? 'SELF_ONLY' : options[0];

    // Respect the creator's TikTok interaction settings: when TikTok says
    // an interaction is disabled for this creator, lock the checkbox on.
    var locks = [
      ['disable-comment', creatorInfo.comment_disabled],
      ['disable-duet', creatorInfo.duet_disabled],
      ['disable-stitch', creatorInfo.stitch_disabled]
    ];
    locks.forEach(function (pair) {
      var box = els[pair[0]];
      if (pair[1]) {
        box.checked = true;
        box.disabled = true;
        box.title = 'Disabled in your TikTok creator settings.';
      } else {
        box.disabled = false;
        box.title = '';
      }
    });
  }

  function loadAccount() {
    var session = getSession();
    if (!session) {
      renderDisconnected('Not connected yet. Connect the TikTok account you want to publish to.');
      return Promise.resolve();
    }
    els['connect-status'].textContent = 'Loading connected TikTok account…';
    return api('/api/user-info', { session: session }).then(function (data) {
      var user = data.user || {};
      els['account-name'].textContent = user.display_name || 'Connected TikTok account';
      els['account-meta'].textContent = 'Connected through TikTok Login Kit. Review every setting before publishing.';
      if (user.avatar_url) {
        els['account-avatar'].src = user.avatar_url;
        els['account-avatar'].hidden = false;
      }
      els['account-box'].hidden = false;
      els['connect-status'].textContent = 'Connected. Connection alone never publishes a video.';
      els['connect-button'].hidden = true;
      els['disconnect-button'].hidden = false;
      return api('/api/creator-info', { session: getSession() });
    }).then(function (data) {
      if (data) applyCreatorInfo(data.creatorInfo);
      els['post-card'].hidden = false;
    }).catch(function (err) {
      setSession('');
      renderDisconnected('The previous TikTok session is no longer valid. Please reconnect.');
      showError(err.message);
    });
  }

  function sourceInfoFor(file) {
    var chunkSize = Math.min(CHUNK_SIZE, file.size);
    return {
      source: 'FILE_UPLOAD',
      video_size: file.size,
      chunk_size: chunkSize,
      total_chunk_count: Math.ceil(file.size / chunkSize)
    };
  }

  function uploadChunks(file, uploadUrl, sourceInfo) {
    var total = sourceInfo.total_chunk_count;
    var uploaded = 0;
    els['upload-progress'].hidden = false;
    function next(index) {
      if (index >= total) return Promise.resolve();
      var start = index * sourceInfo.chunk_size;
      var end = Math.min(start + sourceInfo.chunk_size, file.size);
      var chunk = file.slice(start, end);
      return fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'video/mp4',
          'Content-Range': 'bytes ' + start + '-' + (end - 1) + '/' + file.size
        },
        body: chunk
      }).then(function (response) {
        if (!response.ok) {
          throw new Error('Video upload failed at chunk ' + (index + 1) + ' of ' + total + ' (HTTP ' + response.status + ').');
        }
        uploaded = end;
        var percent = Math.round((uploaded / file.size) * 100);
        els['progress-bar'].value = percent;
        els['progress-label'].textContent = 'Uploading video to TikTok… ' + percent + '%';
        return next(index + 1);
      });
    }
    return next(0);
  }

  function pollStatus(publishId, mode) {
    var attempts = 0;
    var maxAttempts = 24; // about 2 minutes at 5-second intervals
    function check() {
      attempts += 1;
      return api('/api/post-status', { session: getSession(), publishId: publishId })
        .then(function (data) {
          var status = (data.status && data.status.status) || 'UNKNOWN';
          var failReason = data.status && data.status.fail_reason;
          if (status === 'PUBLISH_COMPLETE') {
            els['post-status'].textContent = mode === 'inbox'
              ? 'Done. TikTok received the draft; open the TikTok app inbox notification to finish posting.'
              : 'Published. TikTok reports PUBLISH_COMPLETE for this post.';
            return;
          }
          if (status === 'SEND_TO_USER_INBOX') {
            els['post-status'].textContent = 'Sent to your TikTok inbox. Open the TikTok app notification to finish posting the draft.';
            return;
          }
          if (status === 'FAILED') {
            throw new Error('TikTok reported FAILED' + (failReason ? ' (' + failReason + ')' : '') + '.');
          }
          els['post-status'].textContent = 'TikTok status: ' + status + ' — checking again…';
          if (attempts >= maxAttempts) {
            els['post-status'].textContent = 'Still processing on TikTok (last status: ' + status + '). Check your TikTok account in a few minutes.';
            return;
          }
          return new Promise(function (resolve) { window.setTimeout(resolve, 5000); }).then(check);
        });
    }
    return check();
  }

  function publish(event) {
    event.preventDefault();
    showError('');
    showMessage('');
    var file = els['video-file'].files && els['video-file'].files[0];
    var mode = document.querySelector('input[name="mode"]:checked').value;
    if (!file) return showError('Choose a video file first.');
    if (!els.consent.checked) {
      return showError('Please review the settings and tick the explicit confirmation before sending the video to TikTok.');
    }
    var sourceInfo = sourceInfoFor(file);
    var session = getSession();
    els['publish-button'].disabled = true;
    els['post-status'].textContent = 'Asking TikTok to initialize the ' + (mode === 'direct' ? 'Direct Post' : 'inbox draft') + '…';

    var initRequest;
    if (mode === 'direct') {
      initRequest = api('/api/direct-post-init', {
        session: session,
        postInfo: {
          title: els.caption.value,
          privacy_level: els.privacy.value,
          disable_comment: els['disable-comment'].checked,
          disable_duet: els['disable-duet'].checked,
          disable_stitch: els['disable-stitch'].checked,
          brand_organic_toggle: els['brand-organic'].checked,
          brand_content_toggle: els['brand-content'].checked,
          is_aigc: els['is-aigc'].checked
        },
        sourceInfo: sourceInfo
      });
    } else {
      initRequest = api('/api/inbox-init', { session: session, sourceInfo: sourceInfo });
    }

    initRequest.then(function (data) {
      if (!data.uploadUrl || !data.publishId) {
        throw new Error('TikTok did not return an upload URL.');
      }
      els['post-status'].textContent = 'Uploading video to TikTok…';
      return uploadChunks(file, data.uploadUrl, sourceInfo).then(function () {
        els['progress-label'].textContent = 'Upload complete. Checking TikTok publication status…';
        return pollStatus(data.publishId, mode);
      });
    }).then(function () {
      showMessage(mode === 'direct'
        ? 'Direct Post finished. Review the result on your TikTok account.'
        : 'Inbox draft sent. Finish posting from the TikTok app.');
    }).catch(function (err) {
      showError(err.message);
      els['post-status'].textContent = '';
    }).then(function () {
      els['publish-button'].disabled = false;
    });
  }

  function updateMode() {
    var mode = document.querySelector('input[name="mode"]:checked').value;
    els['direct-fields'].hidden = mode !== 'direct';
    els['publish-button'].textContent = mode === 'direct'
      ? 'Publish to TikTok'
      : 'Send draft to TikTok inbox';
  }

  els['connect-button'].addEventListener('click', connect);
  els['disconnect-button'].addEventListener('click', disconnect);
  els['post-form'].addEventListener('submit', publish);
  document.querySelectorAll('input[name="mode"]').forEach(function (radio) {
    radio.addEventListener('change', updateMode);
  });
  els.caption.addEventListener('input', function () {
    els['caption-count'].textContent = String(els.caption.value.length);
  });
  els['video-file'].addEventListener('change', function () {
    var file = els['video-file'].files && els['video-file'].files[0];
    els['video-meta'].textContent = file
      ? file.name + ' — ' + (file.size / (1024 * 1024)).toFixed(2) + ' MB'
      : '';
  });
  updateMode();

  if (!API_BASE) {
    els['connect-status'].textContent =
      'The backend is not configured yet. After the Vercel backend is deployed and config.js points to it, Connect TikTok will be enabled here.';
    els['connect-button'].disabled = true;
    return;
  }

  api('/api/config').then(function (config) {
    backendConfig = config;
    if (!config.configured) {
      els['connect-status'].textContent =
        'The backend is deployed but TikTok credentials are not set yet. Connect TikTok will be enabled once they are configured.';
      els['connect-button'].disabled = true;
      return;
    }
    return loadAccount();
  }).catch(function (err) {
    els['connect-status'].textContent = 'Could not reach the backend.';
    showError(err.message);
  });
})();
