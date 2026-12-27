// Ensure HTTPS and canonical domain (polarecords.net)
(function() {
    if (typeof location === 'undefined') return;
    const h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') return;
    if (location.protocol === 'http:' || h.startsWith('www.')) {
        location.replace('https://polarecords.net' + location.pathname + location.search + location.hash);
    }
})();

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function parseDate(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
}

// ─── Shows: dated today or later → #upcoming, the rest → #shows ────────────
function showRow(s) {
    const d = parseDate(s.date);
    return `
        <li class="show-row" data-reveal>
            <span class="show-date">${d ? `<b>${MONTHS[d.getMonth()]} ${d.getDate()}</b> ${d.getFullYear()}` : '<b>Earlier</b>'}</span>
            <span class="show-info">
                <span class="show-title">${esc(s.title)}</span>
                <span class="show-meta">${esc(s.venue)}${s.with ? ` · with ${esc(s.with)}` : ''}</span>
            </span>
        </li>`;
}

function renderShows(shows) {
    if (!shows) return;
    const now   = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const upcoming = shows.filter(s => parseDate(s.date) >= today)
                          .sort((a, b) => parseDate(a.date) - parseDate(b.date));
    const past     = shows.filter(s => !upcoming.includes(s));

    const up = document.getElementById('upcoming');
    if (up) {
        up.innerHTML = upcoming.map(s => showRow(s)).join('');
        up.hidden = !upcoming.length;
        const section = up.closest('[data-hide-if-empty]');
        if (section) section.hidden = !upcoming.length;
    }
    const el = document.getElementById('shows');
    if (el) {
        const limit = Number(el.dataset.limit) || past.length;
        el.innerHTML = past.slice(0, limit).map(s => showRow(s)).join('');
    }
}

// ─── Quotes ──────────────────────────────────────────────────────────────────
function renderQuotes(quotes) {
    const el = document.getElementById('quotes');
    if (!el || !quotes) return;
    el.innerHTML = quotes.map(q => `
        <figure class="quote" data-reveal>
            <blockquote>${esc(q.text)}</blockquote>
            <figcaption>
                <b>${esc(q.by)}</b>${q.role ? `, ${esc(q.role)}` : ''}
                ${q.url ? ` · <a href="${esc(q.url)}" target="_blank" rel="noopener noreferrer">Post</a>` : ''}
            </figcaption>
        </figure>
    `).join('');
    const section = el.closest('[data-hide-if-empty]');
    if (section) section.hidden = !quotes.length;
}

// Segmented-button helpers (M3): one row, equal segments, labels shrink/wrap but never the row.
const PR_TRACK_ICON = { stream: 'stream', room: 'mic', dual: 'layers' };
const PR_FA_ICON = { 'fa-layer-group': 'layers', 'fa-microphone-lines': 'mic', 'fa-tower-broadcast': 'stream', 'fa-headphones': 'audio' };
function prShortLabel(label) { return String(label || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim(); }
function prSegBtnHtml({ cls = '', icon = '', label = '', full = '', pressed = false, attrs = '' }) {
    return `<button type="button" class="pr-seg-btn ${cls}" aria-pressed="${pressed}"${full && full !== label ? ` aria-label="${esc(full)}" title="${esc(full)}"` : ''} ${attrs}>${icon ? `<span class="pr-seg-ic">${prIcon(icon)}</span>` : ''}<span class="pr-seg-tx">${esc(label)}</span></button>`;
}

function videoAudioBarHtml(tracks, opts = {}) {
    if (!tracks || tracks.length < 2) return '';
    return `
        <div class="pr-seg-row video-audio-bar"${opts.hidden ? ' hidden' : ''}>
            <div class="pr-seg" role="group" aria-label="Video audio source" style="--n:${tracks.length}">
            ${tracks.map((tr, i) => prSegBtnHtml({
                cls: `video-audio-pill ${i === 0 ? 'active' : ''}`, icon: PR_TRACK_ICON[tr.id] || 'audio',
                label: prShortLabel(tr.label), full: tr.label, pressed: i === 0,
                attrs: `data-track-id="${esc(tr.id)}" data-audio-src="${esc(tr.src || '')}" data-audio-offset="${tr.offset || 0}"`,
            })).join('')}
            </div>
        </div>`;
}

// One control for a show that has both a clip with alternate audio and a perspective audio card.
function prMergedAudioHtml(it) {
    const tracks = it.clip.audioTracks || [];
    const persps = it.audioItem.perspectives || [];
    const ids = [...tracks.map(t => t.id), ...persps.map(p => p.id).filter(id => !tracks.some(t => t.id === id))];
    const sel = persps[0] ? persps[0].id : ids[0];
    const hasSync = Boolean(it.audioItem.syncVideo);
    return `
        <div class="pr-seg-row pr-audio-switch video-audio-bar" data-merged="1">
            <div class="pr-seg" role="group" aria-label="Audio source for the clip and the recording" style="--n:${ids.length}">
            ${ids.map(id => {
                const tr = tracks.find(t => t.id === id);
                const pe = persps.find(p => p.id === id);
                const label = prShortLabel((pe && pe.label) || (tr && tr.label) || id);
                const full = (tr && tr.label) || (pe && pe.label) || id;
                const attrs = `data-seg-id="${esc(id)}"${tr ? ` data-track-id="${esc(tr.id)}" data-audio-src="${esc(tr.src || '')}" data-audio-offset="${tr.offset || 0}"` : ''}`;
                return prSegBtnHtml({ cls: `${tr ? 'video-audio-pill' : ''}${id === sel ? ' active' : ''}`, icon: PR_TRACK_ICON[id] || (pe && PR_FA_ICON[pe.icon]) || 'audio', label, full, pressed: id === sel, attrs });
            }).join('')}
            </div>
            ${hasSync ? `<button type="button" class="pr-seg-toggle pr-sync-proxy" aria-pressed="false" aria-label="Watch stage sync" title="Watch stage sync">${prIcon('cam')}<span class="pr-seg-tx">Stage sync</span></button>` : ''}
        </div>`;
}

function initSyncedVideoBox(box) {
    if (!box || box.dataset.initSyncVid) return;
    const bar = box.querySelector('.video-audio-bar');
    if (!bar) return;
    box.dataset.initSyncVid = 'true';
    const merged = bar.dataset.merged === '1';

    let extAudio = null;
    const first = bar.querySelector('.video-audio-pill[aria-pressed="true"]');
    let currentSrc = first ? (first.dataset.audioSrc || '') : '';
    let currentOffset = first ? Number(first.dataset.audioOffset || 0) : 0;

    function ensureExtAudio() {
        if (!extAudio) {
            extAudio = document.createElement('audio');
            extAudio.preload = 'auto';
            extAudio.volume = 0.85;
            extAudio.className = 'pr-ext-audio';
            extAudio.setAttribute('controlsList', 'nodownload');
            extAudio.style.display = 'none';
            box.appendChild(extAudio);
        }
        return extAudio;
    }
    const syncTo = (vid, forceSeek = false) => {
        if (!currentSrc || !extAudio) return;
        const target = (vid.currentTime || 0) + currentOffset;
        if (forceSeek || Math.abs((extAudio.currentTime || 0) - target) > 0.12) {
            try { extAudio.currentTime = target; } catch (_) {}
        }
    };
    // Route the chosen source to the video: native track, or a muted video + synced external audio.
    function applySource(vid, play) {
        if (!currentSrc) {
            if (extAudio) extAudio.pause();
            vid.muted = false;
            return;
        }
        const aud = ensureExtAudio();
        vid.muted = true;
        aud.playbackRate = vid.playbackRate || 1;
        const go = () => { syncTo(vid, true); if (play && !vid.paused) aud.play().catch(() => {}); };
        if (!aud.src || !aud.src.endsWith(currentSrc)) {
            aud.src = currentSrc;
            aud.addEventListener('loadedmetadata', go, { once: true });
            aud.load();
        } else go();
    }

    function bindVideoEvents(vid) {
        if (!vid || vid.dataset.boundSyncAudio) return;
        vid.dataset.boundSyncAudio = 'true';
        const onPlay = () => {
            if (activeAudio && activeAudio !== extAudio && !activeAudio.paused) activeAudio.pause();
            applySource(vid, true);
        };
        vid.addEventListener('play', onPlay);
        vid.addEventListener('playing', () => { if (currentSrc) applySource(vid, true); });
        vid.addEventListener('pause', () => { if (extAudio) extAudio.pause(); });
        vid.addEventListener('ended', () => { if (extAudio) extAudio.pause(); });
        vid.addEventListener('waiting', () => { if (extAudio) extAudio.pause(); });
        vid.addEventListener('seeking', () => syncTo(vid, true));
        vid.addEventListener('ratechange', () => { if (extAudio) extAudio.playbackRate = vid.playbackRate; });
        vid.addEventListener('timeupdate', () => syncTo(vid, false));
        if (currentSrc) vid.muted = true;
    }

    const existingVid = box.querySelector('video:not(.audio-sync-video)');
    if (existingVid) bindVideoEvents(existingVid);

    function upgradePoster() {
        let vid = box.querySelector('video:not(.audio-sync-video)');
        if (vid) return vid;
        const mp4Btn = box.querySelector('button.video-thumb[data-src]');
        if (!mp4Btn) return null;
        vid = document.createElement('video');
        vid.src = mp4Btn.dataset.src;
        if (mp4Btn.dataset.poster) vid.poster = mp4Btn.dataset.poster;
        vid.controls = true;
        vid.setAttribute('controlsList', 'nodownload');
        vid.disablePictureInPicture = true;
        vid.volume = 0.8;
        vid.playsInline = true;
        vid.className = 'video-thumb' + (mp4Btn.classList.contains('is-vertical') ? ' is-vertical' : '');
        mp4Btn.replaceWith(vid);
        return vid;
    }

    function selectPill(pill, forcePlay) {
        bar.querySelectorAll('.video-audio-pill').forEach(b => {
            const on = b === pill;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        currentSrc = pill.dataset.audioSrc || '';
        currentOffset = Number(pill.dataset.audioOffset || 0);
        const vid = forcePlay ? upgradePoster() : box.querySelector('video:not(.audio-sync-video)');
        if (!vid) return;
        bindVideoEvents(vid);
        const wasPlaying = !vid.paused;
        if (forcePlay && vid.paused) {
            if (activeAudio && activeAudio !== extAudio) activeAudio.pause();
            vid.play().catch(() => {});
        }
        applySource(vid, wasPlaying || forcePlay);
    }

    bar.addEventListener('click', e => {
        const pill = e.target.closest('.video-audio-pill');
        if (!pill) return;
        selectPill(pill, !merged);
    });
}

// ─── Videos: direct links for YouTube, inline player for local MP4 ─────────
function renderVideos(videos) {
    const el = document.getElementById('videos');
    if (!el || !videos) return;
    const limit = Number(el.dataset.limit) || videos.length;

    el.innerHTML = videos.slice(0, limit).map(v => {
        const d = parseDate(v.date);
        const thumb = v.poster || `https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg`;
        const isVertical = Boolean(v.poster && /live_clip|video_20250701|video_20251103_openmic|video_20251109_voodoo|video_20261206_voodoo|video_20260623_daves/.test(v.poster));
        if (v.src) {
            return `
            <figure class="video" data-reveal>
                <button type="button" class="video-thumb ${isVertical ? 'is-vertical' : ''}" data-src="${esc(v.src)}" data-poster="${esc(v.poster || '')}" aria-label="Play: ${esc(v.title)}">
                    <img src="${esc(thumb)}" alt="${esc(v.title)}" loading="lazy">
                    <span class="play" aria-hidden="true"><i class="fas fa-play"></i></span>
                </button>
                ${videoAudioBarHtml(v.audioTracks)}
                <figcaption>
                    <span>${esc(v.title)}</span>
                    <span class="muted small">${d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : ''}${v.id ? ` · <a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener noreferrer">YouTube</a>` : ''}</span>
                </figcaption>
            </figure>`;
        }
        return `
        <figure class="video" data-reveal>
            <button type="button" class="video-thumb is-youtube" data-video-id="${esc(v.id)}" data-title="${esc(v.title)}" aria-label="Play: ${esc(v.title)}">
                <img src="${esc(thumb)}" alt="${esc(v.title)}" loading="lazy">
                <span class="play" aria-hidden="true"><i class="fas fa-play"></i></span>
            </button>
            <figcaption>
                <span>${esc(v.title)}</span>
                <span class="muted small">${d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : ''} · <a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener noreferrer">YouTube</a></span>
            </figcaption>
        </figure>`;
    }).join('');

    el.querySelectorAll('figure.video').forEach(initSyncedVideoBox);

    el.addEventListener('click', e => {
        const mp4Btn = e.target.closest('button.video-thumb[data-src]');
        if (mp4Btn) {
            const vid = document.createElement('video');
            vid.src = mp4Btn.dataset.src;
            if (mp4Btn.dataset.poster) vid.poster = mp4Btn.dataset.poster;
            vid.controls = true;
            vid.setAttribute('controlsList', 'nodownload');
            vid.disablePictureInPicture = true;
            vid.volume = 0.8;
            vid.autoplay = true;
            vid.playsInline = true;
            vid.className = 'video-thumb' + (mp4Btn.classList.contains('is-vertical') ? ' is-vertical' : '');
            mp4Btn.replaceWith(vid);
            return;
        }
        const ytBtn = e.target.closest('button.video-thumb[data-video-id]');
        if (ytBtn) {
            const iframe = document.createElement('iframe');
            iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytBtn.dataset.videoId)}?autoplay=1&playsinline=1`;
            iframe.title = ytBtn.dataset.title || 'YouTube video';
            iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            iframe.allowFullscreen = true;
            iframe.className = 'video-thumb';
            iframe.style.border = '0';
            iframe.style.width = '100%';
            iframe.style.height = 'auto';
            iframe.style.aspectRatio = '16 / 9';
            ytBtn.replaceWith(iframe);
        }
    });
}

// ─── Themed Audio Player Component ──────────────────────────────────────────
function formatTime(s) {
    if (!s || isNaN(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
}

let activeAudio = null;
let floatingPlayerEl = null;

function ensureFloatingPlayer() {
    if (floatingPlayerEl) return floatingPlayerEl;
    floatingPlayerEl = document.createElement('aside');
    floatingPlayerEl.id = 'floating-mini-player';
    floatingPlayerEl.className = 'floating-mini-player';
    floatingPlayerEl.setAttribute('aria-label', 'Active Audio Controls');
    floatingPlayerEl.innerHTML = `
        <div class="fmp-inner">
            <span class="fmp-disc" aria-hidden="true"><i class="fas fa-compact-disc"></i></span>
            <div class="fmp-info" title="Scroll to player deck">
                <span class="fmp-title">PolaRecords Live Audio</span>
                <span class="fmp-time">0:00 / 0:00</span>
            </div>
            <div class="fmp-actions">
                <button type="button" class="fmp-play-btn" aria-label="Play or Pause">
                    <span class="pr-pp" aria-hidden="true">${prIcon('video', 'pr-pp-play')}${prIcon('pause', 'pr-pp-pause')}</span>
                </button>
                <button type="button" class="fmp-jump-btn" aria-label="Scroll to player deck" title="Scroll to player">
                    <i class="fas fa-chevron-up" aria-hidden="true"></i>
                </button>
            </div>
        </div>
        <div class="fmp-progress-bar"><div class="fmp-progress-fill"></div></div>
    `;
    document.body.appendChild(floatingPlayerEl);

    const playBtn = floatingPlayerEl.querySelector('.fmp-play-btn');
    const jumpBtn = floatingPlayerEl.querySelector('.fmp-jump-btn');
    const info = floatingPlayerEl.querySelector('.fmp-info');

    playBtn.addEventListener('click', () => {
        if (!activeAudio) return;
        if (activeAudio.paused) activeAudio.play(); else activeAudio.pause();
    });

    const scrollToActive = () => {
        if (!activeAudio) return;
        const card = activeAudio.closest('.audio-card');
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };
    jumpBtn.addEventListener('click', scrollToActive);
    info.addEventListener('click', scrollToActive);

    window.addEventListener('scroll', checkFloatingPlayerVisibility, { passive: true });
    return floatingPlayerEl;
}

function checkFloatingPlayerVisibility() {
    if (!floatingPlayerEl || !activeAudio) return;
    const isPlaying = !activeAudio.paused;
    const card = activeAudio.closest('.audio-card');
    if (!card) {
        floatingPlayerEl.classList.remove('is-visible');
        return;
    }
    const rect = card.getBoundingClientRect();
    const inViewport = (rect.bottom > 80 && rect.top < window.innerHeight - 80);

    if (activeAudio.currentTime > 0 && !inViewport) {
        floatingPlayerEl.classList.add('is-visible');
        floatingPlayerEl.classList.toggle('is-playing', isPlaying);
        const playIcon = floatingPlayerEl.querySelector('.fmp-play-btn i');
        if (playIcon) playIcon.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
    } else {
        floatingPlayerEl.classList.remove('is-visible');
    }
}

document.addEventListener('contextmenu', e => {
    if (e.target && e.target.closest('audio, video, .audio-card')) {
        e.preventDefault();
    }
});

function syncFloatingPlayer(audio, card) {
    const fmp = ensureFloatingPlayer();
    const titleEl = fmp.querySelector('.fmp-title');
    const timeEl = fmp.querySelector('.fmp-time');
    const fillEl = fmp.querySelector('.fmp-progress-fill');
    const playIcon = fmp.querySelector('.fmp-play-btn i');

    const cardTitle = card.querySelector('.audio-title-group h3');
    if (cardTitle && titleEl) titleEl.textContent = cardTitle.textContent;

    if ('mediaSession' in navigator && cardTitle) {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: cardTitle.textContent.trim(),
            artist: 'John Polar',
            album: 'PolaRecords Live Audio Vault',
            artwork: [
                { src: 'assets/hat.png', sizes: '96x96', type: 'image/png' },
                { src: 'assets/hat.png', sizes: '128x128', type: 'image/png' },
                { src: 'assets/photo_rebe_20260628.jpg', sizes: '512x512', type: 'image/jpeg' }
            ]
        });
        navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
        try {
            navigator.mediaSession.setActionHandler('play', () => audio.play());
            navigator.mediaSession.setActionHandler('pause', () => audio.pause());
            navigator.mediaSession.setActionHandler('seekbackward', () => { audio.currentTime = Math.max(0, audio.currentTime - 10); });
            navigator.mediaSession.setActionHandler('seekforward', () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); });
        } catch (_) {}
    }

    const cur = audio.currentTime || 0;
    const dur = audio.duration || 1;
    if (timeEl) timeEl.textContent = `${formatTime(cur)} / ${formatTime(audio.duration)}`;
    if (fillEl) fillEl.style.width = `${Math.min(100, (cur / dur) * 100)}%`;
    if (playIcon) playIcon.className = audio.paused ? 'fas fa-play' : 'fas fa-pause';
    fmp.classList.toggle('is-playing', !audio.paused);

    checkFloatingPlayerVisibility();
}

function initAudioCard(card) {
    if (card.dataset.initAudio) return;
    card.dataset.initAudio = 'true';

    const audio = card.querySelector('audio');
    const playBtn = card.querySelector('.themed-play-btn');
    const playIcon = playBtn ? playBtn.querySelector('i') : null;
    const scrubber = card.querySelector('.themed-scrubber');
    const progress = card.querySelector('.themed-progress');
    const buffered = card.querySelector('.themed-buffered');
    const timeCurr = card.querySelector('.themed-time-curr');
    const timeDur = card.querySelector('.themed-time-dur');
    const muteBtn = card.querySelector('.themed-mute-btn');
    const modeBtns = card.querySelectorAll('.audio-mode-toggle button');
    const perspBtns = card.querySelectorAll('.persp-pill[data-persp]');
    const perspDesc = card.querySelector('.audio-persp-desc');
    const syncVidToggle = card.querySelector('.persp-video-toggle');
    const syncVidWrap = card.querySelector('.audio-sync-video-wrap');
    const syncVid = card.querySelector('.audio-sync-video');
    const syncVidStandby = card.querySelector('.sync-video-standby');
    const syncVidJumpBtn = card.querySelector('.sync-video-jump-btn');
    const syncVidBadge = card.querySelector('.sync-video-audio-badge');
    const syncVidOffset = syncVidWrap ? Number(syncVidWrap.dataset.videoOffset || 0) : 0;
    const syncVidDur = syncVidWrap ? Number(syncVidWrap.dataset.videoDur || 0) : 0;
    const markers = card.querySelectorAll('.marker-pill');
    const linerNotes = card.querySelector('.audio-liner-notes');
    const linerText = linerNotes ? linerNotes.querySelector('.liner-notes-text') : null;

    let currentMode = 'set';
    let activePersp = perspBtns.length ? {
        id: perspBtns[0].dataset.persp,
        src: perspBtns[0].dataset.src,
        offset: Number(perspBtns[0].dataset.offset || 0),
        dur: Number(perspBtns[0].dataset.dur || 0)
    } : {
        id: 'default',
        src: card.dataset.set,
        offset: 0,
        dur: 0
    };

    audio.volume = 0.8;
    if (!audio.src) audio.src = activePersp.src;

    function seekAndMaybePlay(targetTime, shouldPlay) {
        const apply = () => {
            if (isFinite(audio.duration) && audio.duration > 0) {
                audio.currentTime = Math.max(0, Math.min(targetTime, audio.duration - 0.1));
            } else {
                audio.currentTime = Math.max(0, targetTime);
            }
            if (shouldPlay) audio.play().catch(() => {});
        };
        if (audio.readyState >= 1) {
            apply();
        } else {
            // Trigger play() synchronously inside user gesture on mobile browsers so autoplay isn't blocked
            audio.addEventListener('loadedmetadata', apply, { once: true });
            audio.load();
            if (shouldPlay) audio.play().catch(() => {});
        }
    }

    function setMode(mode) {
        currentMode = mode;
        modeBtns.forEach(b => { b.classList.toggle('active', b.dataset.mode === mode); b.setAttribute('aria-pressed', String(b.dataset.mode === mode)); });
        const wasPlaying = !audio.paused;
        const targetSrc = mode === 'preview' ? card.dataset.preview : activePersp.src;
        if (!audio.src.endsWith(targetSrc)) {
            audio.src = targetSrc;
            if (wasPlaying) audio.play().catch(() => {});
        }
        if (progress) progress.style.width = '0%';
        if (timeCurr) timeCurr.textContent = '0:00';
        if (timeDur) {
            if (mode === 'preview') timeDur.textContent = '0:45';
            else if (activePersp.dur) timeDur.textContent = formatTime(activePersp.dur);
        }
    }

    function switchPerspective(btn, explicitGlobalTime = null, forcePlay = null) {
        const newSrc = btn.dataset.src;
        const newOffset = Number(btn.dataset.offset || 0);
        const newDur = Number(btn.dataset.dur || 0);
        const wasPlaying = forcePlay !== null ? forcePlay : !audio.paused;

        const prevGlobal = explicitGlobalTime !== null
            ? explicitGlobalTime
            : (currentMode === 'preview' ? newOffset : (audio.currentTime || 0) + (activePersp.offset || 0));

        activePersp = { id: btn.dataset.persp, src: newSrc, offset: newOffset, dur: newDur };
        currentMode = 'set';
        modeBtns.forEach(b => { b.classList.toggle('active', b.dataset.mode === 'set'); b.setAttribute('aria-pressed', String(b.dataset.mode === 'set')); });
        perspBtns.forEach(b => {
            const on = b === btn;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        if (perspDesc && btn.dataset.desc) perspDesc.textContent = btn.dataset.desc;
        if (syncVidBadge) syncVidBadge.textContent = `AUDIO: ${(btn.getAttribute('aria-label') || btn.textContent).trim().toUpperCase()}`;
        if (timeDur && newDur) timeDur.textContent = formatTime(newDur);

        let targetLocal = prevGlobal - newOffset;
        if (targetLocal < 0 || (newDur && targetLocal >= newDur - 0.5)) {
            targetLocal = 0;
        }

        if (activeAudio && activeAudio !== audio && wasPlaying) activeAudio.pause();
        if (!audio.src.endsWith(newSrc)) {
            audio.src = newSrc;
            seekAndMaybePlay(targetLocal, wasPlaying);
        } else {
            seekAndMaybePlay(targetLocal, wasPlaying);
        }
    }

    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });

    perspBtns.forEach(btn => {
        btn.addEventListener('click', () => switchPerspective(btn));
    });

    function syncVideoToAudio(forceSeek = false) {
        if (!syncVid || !syncVidWrap || syncVidWrap.hidden) return;
        const gTime = currentMode === 'preview'
            ? (syncVidOffset + (audio.currentTime || 0))
            : ((audio.currentTime || 0) + (activePersp.offset || 0));
        const vidTime = gTime - syncVidOffset;
        const inRange = vidTime >= 0 && (!syncVidDur || vidTime <= syncVidDur);

        if (syncVidStandby) syncVidStandby.hidden = inRange;
        if (!inRange) {
            if (!syncVid.paused) syncVid.pause();
            return;
        }
        if (forceSeek || Math.abs((syncVid.currentTime || 0) - vidTime) > 0.14) {
            try { syncVid.currentTime = Math.max(0, vidTime); } catch (_) {}
        }
        if (!audio.paused && syncVid.paused) {
            syncVid.play().catch(() => {});
        } else if (audio.paused && !syncVid.paused) {
            syncVid.pause();
        }
    }

    if (syncVidToggle && syncVidWrap && syncVid) {
        syncVidToggle.addEventListener('click', () => {
            const show = syncVidWrap.hidden;
            syncVidWrap.hidden = !show;
            syncVidToggle.classList.toggle('active', show);
            syncVidToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
            if (show) {
                if (!syncVid.src && syncVid.dataset.src) {
                    syncVid.src = syncVid.dataset.src;
                    syncVid.addEventListener('loadedmetadata', () => syncVideoToAudio(true), { once: true });
                    syncVid.load();
                } else {
                    syncVideoToAudio(true);
                }
            } else if (!syncVid.paused) {
                syncVid.pause();
            }
        });
    }

    if (syncVidJumpBtn && syncVidWrap) {
        syncVidJumpBtn.addEventListener('click', () => {
            if (activeAudio && activeAudio !== audio) activeAudio.pause();
            if (currentMode !== 'set') setMode('set');
            const localTarget = Math.max(0, syncVidOffset - (activePersp.offset || 0));
            if (syncVidStandby) syncVidStandby.hidden = true;
            if (syncVid && !syncVid.src && syncVid.dataset.src) {
                syncVid.src = syncVid.dataset.src;
                syncVid.load();
            }
            seekAndMaybePlay(localTarget, true);
            if (syncVid) {
                try { syncVid.currentTime = 0; } catch (_) {}
                syncVid.play().catch(() => {});
            }
        });
    }

    if (playBtn) {
        playBtn.addEventListener('click', () => {
            if (audio.paused) {
                if (activeAudio && activeAudio !== audio) {
                    activeAudio.pause();
                }
                audio.play();
            } else {
                audio.pause();
            }
        });
    }

    if (muteBtn) {
        muteBtn.addEventListener('click', () => {
            audio.muted = !audio.muted;
            muteBtn.classList.toggle('is-muted', audio.muted);
            muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
        });
    }

    audio.addEventListener('play', () => {
        activeAudio = audio;
        card.classList.add('is-playing');
        if (playIcon) playIcon.className = 'fas fa-pause';
        syncFloatingPlayer(audio, card);
        syncVideoToAudio(true);
    });

    audio.addEventListener('pause', () => {
        card.classList.remove('is-playing');
        if (playIcon) playIcon.className = 'fas fa-play';
        syncFloatingPlayer(audio, card);
        if (syncVid && !syncVid.paused) syncVid.pause();
    });

    audio.addEventListener('ended', () => {
        card.classList.remove('is-playing');
        if (playIcon) playIcon.className = 'fas fa-play';
        if (progress) progress.style.width = '0%';
        if (timeCurr) timeCurr.textContent = '0:00';
        markers.forEach(m => m.classList.remove('active'));
        syncFloatingPlayer(audio, card);
        if (syncVid && !syncVid.paused) syncVid.pause();
    });

    audio.addEventListener('seeked', () => syncVideoToAudio(true));

    audio.addEventListener('timeupdate', () => {
        const cur = audio.currentTime;
        const dur = audio.duration || 1;
        const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
        if (progress) progress.style.width = `${pct}%`;
        if (timeCurr) timeCurr.textContent = formatTime(cur);
        if (timeDur && audio.duration) timeDur.textContent = formatTime(audio.duration);

        if (activeAudio === audio && floatingPlayerEl && floatingPlayerEl.classList.contains('is-visible')) {
            const timeEl = floatingPlayerEl.querySelector('.fmp-time');
            const fillEl = floatingPlayerEl.querySelector('.fmp-progress-fill');
            if (timeEl) timeEl.textContent = `${formatTime(cur)} / ${formatTime(audio.duration || dur)}`;
            if (fillEl) fillEl.style.width = `${pct}%`;
        }

        const curGlobal = currentMode === 'preview' ? -1 : (cur + (activePersp.offset || 0));
        syncVideoToAudio(false);
        const sortedMarkers = Array.from(markers).sort((a, b) => Number(a.dataset.time) - Number(b.dataset.time));
        let activeIdx = -1;
        for (let i = 0; i < sortedMarkers.length; i++) {
            if (curGlobal >= Number(sortedMarkers[i].dataset.time)) {
                activeIdx = i;
            } else {
                break;
            }
        }
        sortedMarkers.forEach((m, idx) => {
            const isActive = idx === activeIdx;
            if (m.classList.contains('active') !== isActive) {
                m.classList.toggle('active', isActive);
                if (isActive && typeof m.scrollIntoView === 'function') {
                    m.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }
            }
        });
        if (linerNotes && linerText) {
            const currentMarker = activeIdx >= 0 ? sortedMarkers[activeIdx] : null;
            if (currentMarker && currentMarker.dataset.note) {
                linerText.textContent = currentMarker.dataset.note;
                linerNotes.style.display = 'flex';
            } else {
                linerNotes.style.display = 'none';
            }
        }
    });

    audio.addEventListener('progress', () => {
        if (audio.buffered.length > 0 && audio.duration) {
            const bufEnd = audio.buffered.end(audio.buffered.length - 1);
            const pct = Math.min(100, (bufEnd / audio.duration) * 100);
            if (buffered) buffered.style.width = `${pct}%`;
        }
    });

    if (scrubber) {
        let isDragging = false;
        const tooltip = scrubber.querySelector('.themed-scrubber-tooltip');
        const updateScrub = (clientX, commit) => {
            const rect = scrubber.getBoundingClientRect();
            if (!rect.width) return;
            const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            const dur = audio.duration || 1;
            if (progress) progress.style.width = `${pos * 100}%`;
            if (timeCurr) timeCurr.textContent = formatTime(pos * dur);
            if (tooltip) {
                tooltip.textContent = formatTime(pos * dur);
                tooltip.style.left = `${pos * 100}%`;
            }
            scrubber.setAttribute('aria-valuenow', Math.round(pos * 100));
            if (commit && audio.duration) {
                audio.currentTime = pos * audio.duration;
            }
        };

        scrubber.addEventListener('pointerdown', e => {
            isDragging = true;
            scrubber.classList.add('is-dragging');
            try { scrubber.setPointerCapture(e.pointerId); } catch (_) {}
            updateScrub(e.clientX, false);
        });

        scrubber.addEventListener('pointermove', e => {
            if (isDragging) {
                updateScrub(e.clientX, false);
            } else if (tooltip && audio.duration) {
                const rect = scrubber.getBoundingClientRect();
                if (rect.width) {
                    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    tooltip.textContent = formatTime(pos * audio.duration);
                    tooltip.style.left = `${pos * 100}%`;
                }
            }
        });

        const endDrag = e => {
            if (!isDragging) return;
            isDragging = false;
            scrubber.classList.remove('is-dragging');
            try { scrubber.releasePointerCapture(e.pointerId); } catch (_) {}
            updateScrub(e.clientX, true);
        };

        scrubber.addEventListener('pointerup', endDrag);
        scrubber.addEventListener('pointercancel', endDrag);

        scrubber.addEventListener('keydown', e => {
            if (!audio.duration) return;
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                audio.currentTime = Math.max(0, audio.currentTime - 5);
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
            } else if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (audio.paused) audio.play(); else audio.pause();
            }
        });
    }

    markers.forEach(m => {
        m.addEventListener('click', () => {
            const globalTime = Number(m.dataset.time);
            if (activeAudio && activeAudio !== audio) activeAudio.pause();
            if (perspBtns.length && activePersp.offset > globalTime) {
                switchPerspective(perspBtns[0], globalTime, true);
            } else {
                if (currentMode !== 'set') setMode('set');
                const localTime = Math.max(0, globalTime - (activePersp.offset || 0));
                seekAndMaybePlay(localTime, true);
            }
            markers.forEach(pill => pill.classList.toggle('active', pill === m));
            if (linerNotes && linerText) {
                if (m.dataset.note) {
                    linerText.textContent = m.dataset.note;
                    linerNotes.style.display = 'flex';
                } else {
                    linerNotes.style.display = 'none';
                }
            }
        });
    });
}

function getTrackCategory(t) {
    if (!t) return 'vault';
    if (t.id && t.id.startsWith('bandstand_2026')) return 'bandstand';
    if (/duo|voodoo|negril/i.test(t.id || '') || /duo|jam/i.test(t.title || '')) return 'duo-road';
    return 'vault';
}

function getTrackTag(t) {
    if (!t) return 'LIVE CUT';
    if (/blues/i.test(t.title || '')) return 'BLUES JAM';
    if (/duo/i.test(t.title || '')) return 'DUO SET';
    if (/first gig/i.test(t.title || '')) return 'FIRST GIG';
    if (/genesis|sketch/i.test(t.title || '')) return 'VAULT CUT';
    return 'LIVE CUT';
}

function perspectivesBarHtml(t, opts = {}) {
    if (!t || (!t.perspectives || t.perspectives.length < 2) && !t.syncVideo) return '';
    const sv = t.syncVideo;
    return `
        <div class="audio-perspectives" role="group" aria-label="Audio perspective">
            <div class="audio-persp-row pr-seg-row"${opts.merged ? ' hidden' : ''}>
                ${(t.perspectives || []).length > 1 ? `<div class="pr-seg audio-persp-pills" role="group" aria-label="Recording perspective" style="--n:${t.perspectives.length}">
                    ${t.perspectives.map((p, idx) => prSegBtnHtml({
                        cls: `persp-pill ${idx === 0 ? 'active' : ''}`, icon: PR_FA_ICON[p.icon] || 'audio', label: prShortLabel(p.label), full: p.label, pressed: idx === 0,
                        attrs: `data-persp="${esc(p.id)}" data-src="${esc(p.src)}" data-offset="${p.offset || 0}" data-dur="${p.duration || t.duration}" data-desc="${esc(p.desc || '')}"`,
                    })).join('')}
                </div>` : ''}
                ${sv ? `<button type="button" class="pr-seg-toggle persp-video-toggle" aria-pressed="false" aria-label="Watch stage sync" title="Watch stage sync">${prIcon('cam')}<span class="pr-seg-tx">Stage sync</span></button>` : ''}
            </div>
            <span class="audio-persp-desc">${esc((t.perspectives && t.perspectives[0]?.desc) || '')}</span>
            ${sv ? `
                <div class="audio-sync-video-wrap" hidden data-video-offset="${sv.offset || 0}" data-video-dur="${sv.duration || 0}">
                    <video class="audio-sync-video" data-src="${esc(sv.src)}" poster="${esc(sv.poster || '')}" muted playsinline preload="none" controlsList="nodownload" disablePictureInPicture></video>
                    <span class="sync-video-audio-badge">AUDIO: ${esc((t.perspectives && t.perspectives[0]?.label || 'LIVE').toUpperCase())}</span>
                    <div class="sync-video-standby">
                        <span class="sync-standby-text">${prIcon('mic')} Room Mic · Stage stream joins at ${formatTime(Math.round(sv.offset || 0))}</span>
                        <button type="button" class="sync-video-jump-btn">${prIcon('next')} Jump to ${formatTime(Math.round(sv.offset || 0))} Video</button>
                    </div>
                </div>` : ''}
        </div>`;
}

function audioCardHtml(t, isDeck = false) {
    const markersHtml = (t.markers || []).map(m => `
        <button type="button" class="marker-pill" data-time="${m.time}" ${m.note ? `data-note="${esc(m.note)}"` : ''} aria-label="Jump to ${esc(m.label)} at ${formatTime(m.time)}">
            <span class="marker-time">${formatTime(m.time)}</span>
            <span class="marker-label">${esc(m.label)}</span>
            <span class="marker-eq" aria-hidden="true"><i></i><i></i><i></i></span>
        </button>
    `).join('');

    const tag = getTrackTag(t);

    return `
        <article class="audio-card ${isDeck ? 'stage-deck' : ''}" data-id="${esc(t.id)}" data-set="${esc(t.setSrc)}" data-preview="${esc(t.previewSrc)}" data-reveal>
            <div class="audio-card-head">
                <div class="audio-title-group">
                    <div class="audio-title-row">
                        <span class="audio-live-badge"><span class="eq"><i></i><i></i><i></i><i></i></span> ${esc(tag)}</span>
                        ${isDeck ? '<span class="stage-deck-badge"><i class="fas fa-headphones" aria-hidden="true"></i> STAGE DECK</span>' : ''}
                        <h3>${esc(t.title)}</h3>
                    </div>
                    <span class="audio-meta">${esc(t.venue)} · ${t.date}</span>
                </div>
                <div class="audio-mode-toggle pr-seg" role="group" aria-label="Playback mode" style="--n:2">
                    <button type="button" class="pr-seg-btn active" data-mode="set" aria-pressed="true"><span class="pr-seg-ic">${prIcon('audio')}</span><span class="pr-seg-tx">Full set <small>${formatTime(t.duration)}</small></span></button>
                    <button type="button" class="pr-seg-btn" data-mode="preview" aria-pressed="false"><span class="pr-seg-ic">${prIcon('spark')}</span><span class="pr-seg-tx">Preview <small>${t.previewDuration}s</small></span></button>
                </div>
            </div>

            <div class="themed-player">
                <button type="button" class="themed-play-btn" aria-label="Play / Pause ${esc(t.title)}">
                    <span class="pr-pp" aria-hidden="true">${prIcon('video', 'pr-pp-play')}${prIcon('pause', 'pr-pp-pause')}</span>
                </button>
                <div class="themed-track-wrap">
                    <div class="themed-scrubber" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0" aria-label="Seek track">
                        <div class="themed-buffered" style="width: 0%;"></div>
                        <div class="themed-progress" style="width: 0%;"></div>
                        <div class="themed-scrubber-tooltip" aria-hidden="true">0:00</div>
                    </div>
                    <div class="themed-time-row">
                        <span class="themed-time-curr">0:00</span>
                        <span class="themed-time-dur">${formatTime(t.duration)}</span>
                    </div>
                </div>
                <span class="vinyl-disc" aria-hidden="true"><i class="fas fa-compact-disc"></i></span>
                <button type="button" class="themed-mute-btn" aria-label="Mute / Unmute">
                    <span class="pr-mute-ic" aria-hidden="true">${prIcon('volume', 'pr-vol-on')}${prIcon('mute', 'pr-vol-off')}</span>
                </button>
            </div>

            ${perspectivesBarHtml(t)}

            ${markersHtml ? `
                <div class="audio-markers" role="group" aria-label="Track cues and markers">
                    <span class="audio-markers-label">${prIcon('bookmark')} Cues</span>
                    ${markersHtml}
                </div>
                <div class="audio-liner-notes" aria-live="polite" style="display:none;">
                    ${prIcon('note')}
                    <span class="liner-notes-text"></span>
                </div>` : ''}

            <audio class="audio-player-element" preload="none" controlsList="nodownload" style="display:none;"></audio>
        </article>`;
}

function setlistRowHtml(t, idx, isActive = false) {
    const tag = getTrackTag(t);
    const cat = getTrackCategory(t);
    return `
        <li class="setlist-row ${isActive ? 'is-active' : ''}" data-id="${esc(t.id)}" data-cat="${cat}">
            <button type="button" class="setlist-play-btn" aria-label="Play ${esc(t.title)}">
                <span class="setlist-index">${idx + 1}</span>
                <span class="eq"><i></i><i></i><i></i><i></i></span>
            </button>
            <div class="setlist-meta-col">
                <div class="setlist-title-line">
                    <span class="setlist-title">${esc(t.title)}</span>
                    <span class="setlist-tag">${esc(tag)}</span>
                </div>
                <span class="setlist-sub">${esc(t.venue)} · ${t.date}</span>
            </div>
            <div class="setlist-right">
                <span class="setlist-dur">${formatTime(t.duration)}</span>
            </div>
        </li>
    `;
}

function renderAudio(tracks) {
    if (!tracks || !tracks.length) return;

    // 1. On john.html (#audio-tracks):
    const el = document.getElementById('audio-tracks');
    if (el) {
        let currentTrackIndex = 0;

        const counts = {
            all: tracks.length,
            bandstand: tracks.filter(t => getTrackCategory(t) === 'bandstand').length,
            'duo-road': tracks.filter(t => getTrackCategory(t) === 'duo-road').length,
            vault: tracks.filter(t => getTrackCategory(t) === 'vault').length,
        };

        el.innerHTML = `
            <div class="stage-deck-wrap">
                ${audioCardHtml(tracks[0], true)}
            </div>
            <div class="stage-setlist" data-reveal>
                <div class="setlist-header">
                    <div class="setlist-heading-group">
                        <h3>Stage Setlist &amp; Catalog</h3>
                        <span class="setlist-count-badge">${tracks.length} LIVE SETS</span>
                    </div>
                    <div class="setlist-filters" role="group" aria-label="Filter sets by category">
                        <button type="button" class="setlist-filter-btn active" data-filter="all">All (${counts.all})</button>
                        <button type="button" class="setlist-filter-btn" data-filter="bandstand">2026 Bandstand (${counts.bandstand})</button>
                        <button type="button" class="setlist-filter-btn" data-filter="duo-road">Duos &amp; Road (${counts['duo-road']})</button>
                        <button type="button" class="setlist-filter-btn" data-filter="vault">The Vault (${counts.vault})</button>
                    </div>
                </div>
                <ul class="setlist-tracks">
                    ${tracks.map((t, i) => setlistRowHtml(t, i, i === 0)).join('')}
                </ul>
            </div>
        `;

        const deckWrap = el.querySelector('.stage-deck-wrap');
        const setlistUl = el.querySelector('.setlist-tracks');
        const filterBtns = el.querySelectorAll('.setlist-filter-btn');

        const initDeck = () => {
            const card = deckWrap.querySelector('.audio-card');
            if (card) initAudioCard(card);
        };
        initDeck();

        const loadTrack = (idx, autoPlay = true) => {
            if (idx < 0 || idx >= tracks.length) return;
            currentTrackIndex = idx;
            const t = tracks[idx];

            if (activeAudio) {
                activeAudio.pause();
            }

            deckWrap.innerHTML = audioCardHtml(t, true);
            initDeck();

            setlistUl.querySelectorAll('.setlist-row').forEach((row, i) => {
                row.classList.toggle('is-active', i === idx);
            });

            if (autoPlay) {
                const card = deckWrap.querySelector('.audio-card');
                const audio = card ? card.querySelector('audio') : null;
                if (audio) {
                    audio.play().catch(() => {});
                }
            }

            if (window.innerWidth <= 768) {
                deckWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        };

        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const cat = btn.dataset.filter;
                setlistUl.querySelectorAll('.setlist-row').forEach(row => {
                    const rowCat = row.dataset.cat;
                    const match = cat === 'all' || rowCat === cat;
                    row.classList.toggle('is-filtered-out', !match);
                });
            });
        });

        setlistUl.addEventListener('click', e => {
            const row = e.target.closest('.setlist-row');
            if (!row) return;
            const targetId = row.dataset.id;
            const idx = tracks.findIndex(t => t.id === targetId);
            if (idx === -1) return;

            if (idx === currentTrackIndex) {
                const card = deckWrap.querySelector('.audio-card');
                const audio = card ? card.querySelector('audio') : null;
                if (audio) {
                    if (audio.paused) audio.play(); else audio.pause();
                }
            } else {
                loadTrack(idx, true);
            }
        });
    }

    // 2. On index.html (#home-featured-track):
    const homeAudio = document.getElementById('home-featured-track');
    if (homeAudio) {
        let firstShort = tracks[0].title.split('(')[0].trim();
        if (firstShort.length > 22) firstShort = firstShort.slice(0, 20).trim() + '…';
        homeAudio.innerHTML = `
            ${audioCardHtml(tracks[0], true)}
            <div class="home-quick-setlist" data-reveal>
                <div class="home-quick-info">
                    <span class="audio-live-badge"><span class="eq"><i></i><i></i><i></i><i></i></span> VAULT</span>
                    <span>${tracks.length} stage sets recorded · Quick preview:</span>
                </div>
                <div class="home-quick-pills">
                    <button type="button" class="home-quick-pill active" data-id="${tracks[0].id}">${esc(firstShort)}</button>
                    ${tracks.slice(1, 4).map(t => {
                        let short = t.title.split('(')[0].trim();
                        if (short.length > 22) short = short.slice(0, 20).trim() + '…';
                        return `<button type="button" class="home-quick-pill" data-id="${t.id}">${esc(short)}</button>`;
                    }).join('')}
                    <a href="john.html#live-archives" style="display:inline-flex;align-items:center;padding:6px 12px;font:500 12px/1 var(--mono);color:var(--amber);text-decoration:none;white-space:nowrap;">All ${tracks.length} &rarr;</a>
                </div>
            </div>
        `;
        const card = homeAudio.querySelector('.audio-card');
        if (card) initAudioCard(card);

        const pills = homeAudio.querySelectorAll('.home-quick-pill');
        pills.forEach(pill => {
            pill.addEventListener('click', () => {
                const id = pill.dataset.id;
                const t = tracks.find(x => x.id === id);
                if (!t) return;
                pills.forEach(p => p.classList.toggle('active', p === pill));

                if (activeAudio) activeAudio.pause();
                const cardWrap = homeAudio.querySelector('.audio-card');
                const newCardHtml = audioCardHtml(t, true);
                cardWrap.outerHTML = newCardHtml;
                const newCard = homeAudio.querySelector('.audio-card');
                if (newCard) {
                    initAudioCard(newCard);
                    const aud = newCard.querySelector('audio');
                    if (aud) aud.play().catch(() => {});
                }
            });
        });
    }
}

// ─── Shared Lightbox with Gallery Navigation & Touch Swipe ─────────────────
let activeGallery = [];
let activeGalleryIndex = 0;

function updateLightboxContent() {
    const box = document.getElementById('lightbox');
    if (!box || !activeGallery.length) return;
    const item = activeGallery[activeGalleryIndex];
    if (!item) return;

    const boxImg = box.querySelector('img');
    const boxCap = box.querySelector('figcaption');
    const counter = box.querySelector('.lightbox-counter');
    const prevBtn = box.querySelector('.lightbox-prev');
    const nextBtn = box.querySelector('.lightbox-next');

    if (boxImg) {
        boxImg.src = item.src;
        boxImg.alt = item.alt || '';
    }
    if (boxCap) {
        const creditHtml = item.credit ? ` <span class="muted">· photo ${item.creditUrl ? `<a href="${esc(item.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(item.credit)}</a>` : esc(item.credit)}</span>` : '';
        boxCap.innerHTML = `${esc(item.caption || '')}${creditHtml}`;
    }
    if (counter) {
        counter.textContent = activeGallery.length > 1 ? `${activeGalleryIndex + 1} / ${activeGallery.length}` : '';
        counter.hidden = activeGallery.length <= 1;
    }
    if (prevBtn) prevBtn.hidden = activeGallery.length <= 1;
    if (nextBtn) nextBtn.hidden = activeGallery.length <= 1;
}

function openLightboxGallery(items, index = 0) {
    const box = document.getElementById('lightbox');
    if (!box || !items || !items.length) return;
    activeGallery = items;
    activeGalleryIndex = Math.max(0, Math.min(items.length - 1, index));
    updateLightboxContent();
    const fig = box.querySelector('figure');
    if (fig) {
        fig.style.transition = '';
        fig.style.transform = '';
        fig.style.opacity = '';
    }
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    if (typeof showGestureHint === 'function') showGestureHint();
}

function openLightbox(src, alt = '', caption = '') {
    openLightboxGallery([{ src, alt, caption }], 0);
}

let showGestureHint = null;

function setupLightbox() {
    const box = document.getElementById('lightbox');
    if (!box || box.dataset.ready) return;
    box.dataset.ready = 'true';

    let hintTimer = null;
    showGestureHint = () => {
        if (!('ontouchstart' in window || navigator.maxTouchPoints > 0)) return;
        let hint = box.querySelector('.lightbox-gesture-hint');
        if (!hint) {
            hint = document.createElement('div');
            hint.className = 'lightbox-gesture-hint';
            hint.innerHTML = '<i class="fas fa-arrows-up-down-left-right" aria-hidden="true"></i> Swipe to browse · Pull down to close';
            box.appendChild(hint);
        }
        hint.classList.add('visible');
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => {
            hint.classList.remove('visible');
        }, 2500);
    };

    const close = () => {
        box.hidden = true;
        document.body.style.overflow = '';
        box.style.backgroundColor = '';
        const fig = box.querySelector('figure');
        if (fig) {
            fig.style.transition = '';
            fig.style.transform = '';
            fig.style.opacity = '';
        }
        const img = box.querySelector('img');
        if (img) img.src = '';
        activeGallery = [];
    };

    const prev = () => {
        if (activeGallery.length <= 1) return;
        activeGalleryIndex = (activeGalleryIndex - 1 + activeGallery.length) % activeGallery.length;
        updateLightboxContent();
    };

    const next = () => {
        if (activeGallery.length <= 1) return;
        activeGalleryIndex = (activeGalleryIndex + 1) % activeGallery.length;
        updateLightboxContent();
    };

    box.addEventListener('click', e => {
        if (e.target.closest('.lightbox-close')) {
            close();
            return;
        }
        if (e.target.closest('.lightbox-prev')) {
            e.stopPropagation();
            prev();
            return;
        }
        if (e.target.closest('.lightbox-next')) {
            e.stopPropagation();
            next();
            return;
        }
        if (!e.target.closest('figure')) {
            close();
        }
    });

    document.addEventListener('keydown', e => {
        if (box.hidden) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowLeft') prev();
        else if (e.key === 'ArrowRight') next();
    });

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let activeGesture = null;

    box.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        const fig = box.querySelector('figure');
        if (fig) fig.style.transition = 'none';
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
        activeGesture = null;
    }, { passive: true });

    box.addEventListener('touchmove', e => {
        if (!touchStartTime || e.touches.length !== 1) return;
        const fig = box.querySelector('figure');
        if (!fig) return;
        const dx = e.touches[0].clientX - touchStartX;
        const dy = e.touches[0].clientY - touchStartY;

        if (!activeGesture) {
            if (dy > 12 && dy > Math.abs(dx) * 1.2) {
                activeGesture = 'pull-down';
            } else if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                activeGesture = 'swipe-x';
            }
        }

        if (activeGesture === 'pull-down') {
            const dampenedDy = Math.max(0, dy);
            const scale = Math.max(0.82, 1 - (dampenedDy / 1100));
            fig.style.transform = `translate3d(0, ${dampenedDy}px, 0) scale(${scale})`;
            const alpha = Math.max(0.25, 0.94 - (dampenedDy / 500));
            box.style.backgroundColor = `rgba(12, 10, 8, ${alpha})`;
        } else if (activeGesture === 'swipe-x') {
            fig.style.transform = `translate3d(${dx}px, 0, 0)`;
            fig.style.opacity = Math.max(0.65, 1 - (Math.abs(dx) / 600));
        }
    }, { passive: true });

    box.addEventListener('touchend', e => {
        if (!touchStartTime || e.changedTouches.length !== 1) return;
        const fig = box.querySelector('figure');
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        const dt = Date.now() - touchStartTime;
        touchStartTime = 0;
        box.style.backgroundColor = '';

        if (!fig) {
            activeGesture = null;
            return;
        }

        if (activeGesture === 'pull-down') {
            if (dy > 80 || (dy > 40 && dt < 280)) {
                fig.style.transition = 'transform .22s cubic-bezier(.2, .8, .2, 1), opacity .22s ease-out';
                fig.style.transform = 'translate3d(0, 100%, 0) scale(0.85)';
                fig.style.opacity = '0';
                setTimeout(() => {
                    close();
                    fig.style.transition = '';
                    fig.style.transform = '';
                    fig.style.opacity = '';
                }, 220);
            } else {
                fig.style.transition = 'transform .25s cubic-bezier(.2, .8, .2, 1), opacity .25s ease-out';
                fig.style.transform = 'translate3d(0, 0, 0) scale(1)';
                fig.style.opacity = '';
                setTimeout(() => { fig.style.transition = ''; }, 260);
            }
        } else if (activeGesture === 'swipe-x') {
            if (Math.abs(dx) > 50 || (Math.abs(dx) > 25 && dt < 280)) {
                const dir = dx < 0 ? -1 : 1;
                fig.style.transition = 'transform .18s cubic-bezier(.2, .8, .2, 1), opacity .18s ease-out';
                fig.style.transform = `translate3d(${dir * 100}px, 0, 0)`;
                fig.style.opacity = '0';
                setTimeout(() => {
                    if (dir === -1) next(); else prev();
                    fig.style.transition = 'none';
                    fig.style.transform = `translate3d(${-dir * 60}px, 0, 0)`;
                    requestAnimationFrame(() => {
                        fig.style.transition = 'transform .24s cubic-bezier(.2, .8, .2, 1), opacity .24s ease-out';
                        fig.style.transform = 'translate3d(0, 0, 0)';
                        fig.style.opacity = '1';
                        setTimeout(() => { fig.style.transition = ''; }, 250);
                    });
                }, 180);
            } else {
                fig.style.transition = 'transform .25s cubic-bezier(.2, .8, .2, 1), opacity .25s ease-out';
                fig.style.transform = 'translate3d(0, 0, 0)';
                fig.style.opacity = '1';
                setTimeout(() => { fig.style.transition = ''; }, 260);
            }
        } else {
            fig.style.transition = '';
            fig.style.transform = '';
            fig.style.opacity = '';
        }
        activeGesture = null;
    }, { passive: true });
}

function getMediaCategory(src) {
    if (!src) return 'stage';
    if (/woods|outdoor|portrait/i.test(src)) return 'portrait';
    if (/flyer|marquee|20260623|20260607/i.test(src)) return 'flyer';
    return 'stage';
}

// ─── Media grid + lightbox ───────────────────────────────────────────────────
function mediaFigureHtml(m, i) {
    const cat = getMediaCategory(m.src);
    const isLandscape = /negril|landscape/i.test(m.src);
    return `
    <figure class="media-item is-${cat}${isLandscape ? ' is-landscape' : ''}" data-type="${cat}" data-reveal>
        <button type="button" data-index="${i}" aria-label="Open: ${esc(m.caption)}">
            <img src="${esc(m.thumb || m.src)}" alt="${esc(m.alt)}" loading="lazy">
        </button>
        <figcaption>${esc(m.caption)}${m.credit ? ` <span class="muted">· photo ${m.creditUrl ? `<a href="${esc(m.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.credit)}</a>` : esc(m.credit)}</span>` : ''}</figcaption>
    </figure>`;
}

function renderMedia(media) {
    if (!media) return;
    setupLightbox();

    const homeGrid = document.getElementById('home-media-grid');
    if (homeGrid) {
        // "Stage Dispatches" on homepage strictly features live stage performance photography
        const stageMedia = media.filter(m => getMediaCategory(m.src) === 'stage');
        const homeMedia = stageMedia.slice(0, 4);
        homeGrid.innerHTML = homeMedia.map(mediaFigureHtml).join('');
        homeGrid.addEventListener('click', e => {
            const btn = e.target.closest('button[data-index]');
            if (!btn) return;
            const idx = Number(btn.dataset.index);
            const galleryItems = homeMedia.map(m => ({
                src: m.src,
                alt: m.alt,
                caption: m.caption,
                credit: m.credit,
                creditUrl: m.creditUrl
            }));
            openLightboxGallery(galleryItems, idx);
        });
    }

    const grid = document.getElementById('media-grid');
    if (!grid) return;
    const limit = Number(grid.dataset.limit) || media.length;
    const visibleMedia = media.slice(0, limit);
    const catLabel = { stage: 'Live Stage', portrait: 'Outdoors & Portraits', flyer: 'Flyers & Marquees' };

    grid.classList.add('pr-masonry');
    grid.setAttribute('role', 'list');
    grid.innerHTML = visibleMedia.map((m, i) => {
        const cat = getMediaCategory(m.src);
        const thumb = m.thumb || m.src;
        const d = parseDate(m.date);
        return prTileHtml({
            idx: i, kind: 'photo', title: m.caption, dateShort: d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '',
            img: thumb, aspect: prGuessAspect(thumb), credit: m.credit || '', showCaption: false,
            extraData: ` data-type="${cat}" role="listitem"`, ariaLabel: `Open photo: ${m.caption}`,
        }).replace('pr-k-photo', `pr-k-photo is-${cat}`);
    }).join('');
    prInitMasonry(grid);

    // Filter chips
    const filterBar = document.querySelector('.media-filters');
    let activeType = 'all';
    if (filterBar) {
        const counts = { all: visibleMedia.length };
        visibleMedia.forEach(m => { const c = getMediaCategory(m.src); counts[c] = (counts[c] || 0) + 1; });
        const chips = [['all', 'All', 'all'], ['stage', 'Live Stage', 'show'], ['portrait', 'Portraits', 'photo'], ['flyer', 'Flyers', 'stack']];
        filterBar.className = 'pr-filterbar media-filters';
        filterBar.innerHTML = `<div class="pr-chip-row" role="group" aria-label="Filter media by type">${chips.filter(([k]) => counts[k]).map(([k, label, icon]) => prChipHtml(k, label, counts[k], k === 'all', icon)).join('')}</div>`;
        filterBar.addEventListener('click', e => {
            const btn = e.target.closest('.pr-chip');
            if (!btn) return;
            activeType = btn.dataset.filter;
            filterBar.querySelectorAll('.pr-chip').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
            prCenterChip(btn);
            const swap = () => {
                grid.querySelectorAll('.pr-tile').forEach(it => { it.hidden = !(activeType === 'all' || it.dataset.type === activeType); });
                prLayoutMasonry(grid);
            };
            if (document.startViewTransition && !prReducedMotion()) document.startViewTransition(swap); else swap();
        });
    }

    // Tap a photo: it grows into a full-screen viewer you can swipe through.
    grid.addEventListener('click', e => {
        const btn = e.target.closest('.pr-tile-btn');
        if (!btn) return;
        const tile = btn.closest('.pr-tile');
        const tiles = Array.from(grid.querySelectorAll('.pr-tile:not([hidden])'));
        const list = tiles.map(t => visibleMedia[Number(t.dataset.idx)]);
        const start = Math.max(0, tiles.indexOf(tile));
        const infoFor = i => {
            const m = list[i];
            const d = parseDate(m.date);
            const cat = getMediaCategory(m.src);
            const credit = m.credit ? (m.creditUrl ? `<a href="${esc(m.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.credit)}</a>` : esc(m.credit)) : '';
            return `
                <p class="pr-d-over"><span class="pr-d-kind pr-badge-photo">${prIcon('photo')} ${esc(catLabel[cat] || 'Photo')}</span>${d ? `<time datetime="${esc(m.date)}">${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}</time>` : ''}<span class="pr-d-counter">${i + 1} / ${list.length}</span></p>
                <h2 class="pr-d-title is-caption" id="pr-d-title">${esc(m.caption)}</h2>
                ${credit ? `<p class="tl-credit small muted">${prIcon('credit')} Photo: ${credit}</p>` : ''}
                ${m.alt && m.alt !== m.caption ? `<p class="pr-d-note">${esc(m.alt)}</p>` : ''}`;
        };
        const aspects = tiles.map(t => Number(t.dataset.ar) || prGuessAspect(visibleMedia[Number(t.dataset.idx)].thumb || ''));
        let current = start;
        prOpenDetail(tile, {
            media: prCarouselHtml(list, 'Photos'),
            ar: Math.max(0.56, Math.min(...aspects)),
            backdrop: list[start].thumb || list[start].src,
            info: infoFor(start),
            label: `Photo: ${list[start].caption}`,
        }, {
            startIndex: start,
            getTile: () => tiles[current],
            onSlide: i => {
                if (i === current) return;
                current = i;
                const el = prDetail.el;
                el.querySelector('.pr-d-info-inner').innerHTML = infoFor(i);
                el.querySelector('.pr-d-backdrop').style.backgroundImage = `url("${list[i].thumb || list[i].src}")`;
            },
        });
    });
}

// ─── Instagram posts ─────────────────────────────────────────────────────────
// Instagram's embed script tracks visitors, so nothing loads until someone taps.
function igButton(url, label = 'Show post') {
    return `<button type="button" class="ig-load" data-url="${esc(url)}"><i class="fab fa-instagram" aria-hidden="true"></i> ${esc(label)}</button>`;
}

function loadInstagramEmbed(btn) {
    const url = btn.dataset.url;
    const box = document.createElement('div');
    box.className = 'ig-embed';
    box.innerHTML = `<blockquote class="instagram-media" data-instgrm-permalink="${esc(url)}" data-instgrm-version="14">
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">View this post on Instagram</a></blockquote>`;
    btn.replaceWith(box);
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    if (!document.getElementById('ig-embed-js')) {
        const sc = document.createElement('script');
        sc.id = 'ig-embed-js';
        sc.async = true;
        sc.src = 'https://www.instagram.com/embed.js';
        document.body.appendChild(sc);
    }
}

document.addEventListener('click', e => {
    const btn = e.target.closest('.ig-load');
    if (btn) loadInstagramEmbed(btn);
});

// ─── Archive timeline ────────────────────────────────────────────────────────
// Everything with a date, grouped by year. Flyers/photos from a show's date are
// attached to that show instead of getting their own row.
const KIND = {
    show:   { label: 'Show',         icon: 'fa-microphone' },
    video:  { label: 'Video',        icon: 'fa-play' },
    audio:  { label: 'Audio',        icon: 'fa-headphones' },
    photo:  { label: 'Photo',        icon: 'fa-image' },
    sketch: { label: 'Vault Sketch', icon: 'fa-tape' },
};

function timelineItems(data) {
    const media = data.media || [];
    const used = new Set();
    const usedClips = new Set();
    const items = [];

    const audioById = new Map((data.audio || []).map(a => [a.id, a]));
    const usedAudio = new Set();
    (data.shows || []).forEach(s => {
        const pics = media.filter(m => m.date && m.date === s.date);
        pics.forEach(m => used.add(m));
        if (s.clip?.src) usedClips.add(s.clip.src);
        const audioItem = s.audio ? audioById.get(s.audio) : null;
        if (audioItem) usedAudio.add(audioItem.id);
        items.push({ kind: 'show', date: s.date, title: s.title,
            meta: `${s.venue}${s.with ? ` · with ${s.with}` : ''}`, note: s.note, pics,
            link: s.link, linkText: s.linkText, gallery: s.gallery, galleryText: s.galleryText,
            video: s.video, videoCredit: s.videoCredit, clip: s.clip, credit: s.credit, audioItem });
    });
    (data.videos || []).forEach(v => {
        if (v.src && usedClips.has(v.src)) return;
        items.push({ kind: 'video', date: v.date, title: v.title,
            video: v.id, poster: v.poster, clip: v.src ? { src: v.src, poster: v.poster } : null });
    });
    (data.audio || []).forEach(a => {
        if (usedAudio.has(a.id)) return;
        items.push({ kind: 'audio', date: a.date, title: a.title,
            meta: `${a.venue} · Bandstand Live Cut`, audioItem: a });
    });
    media.filter(m => m.date && !used.has(m)).forEach(m => items.push({ kind: 'photo', date: m.date, title: m.caption, pics: [m] }));
    (data.vault_sketches || []).forEach(v => {
        items.push({
            kind: 'sketch',
            date: v.date,
            title: v.title,
            meta: `${v.era} · ${v.origin}`,
            note: v.note,
            status: v.status
        });
    });
    return items;
}

// Portrait phone clips get a 9:16 frame; everything else is 16:9.
const VERTICAL_CLIP_RE = /live_clip|video_20250701|video_20251103_openmic|video_20251109_voodoo|video_20261206_voodoo|video_20260623_daves/;

// Photos for a post: a swipeable, snap-scrolling stack with a count badge.
function tlGalleryHtml(picsArr, title) {
    if (!picsArr.length) return '';
    const n = picsArr.length;
    const slides = picsArr.map((m, i) => {
        const cat = getMediaCategory(m.src);
        const isLandscape = /negril|landscape/i.test(m.src);
        return `
            <button type="button" class="tl-pic is-${cat}${isLandscape ? ' is-landscape' : ''}" data-type="${cat}" data-src="${esc(m.src)}" data-caption="${esc(m.caption + (m.credit ? ` · photo ${m.credit}` : ''))}" aria-label="Open photo ${i + 1} of ${n}: ${esc(m.caption)}">
                <img src="${esc(m.thumb || m.src)}" alt="${esc(m.alt)}" loading="lazy" decoding="async">
            </button>`;
    }).join('');
    return `
        <div class="tl-gallery ${n > 1 ? 'is-stack' : 'is-single'}" data-count="${n}">
            <div class="tl-pics" role="group" aria-label="${esc(title)} · ${n} ${n === 1 ? 'photo' : 'photos'}" tabindex="0">${slides}</div>
            ${n > 1 ? `<span class="tl-count-badge" aria-hidden="true"><i class="fas fa-images"></i> <b class="tl-count-now">1</b>/${n}</span>
            <div class="tl-dots" aria-hidden="true">${picsArr.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}
        </div>`;
}

function tlAudioHtml(a, opts = {}) {
    if (!a) return '';
    return `
        <div class="audio-card tl-audio" data-id="${esc(a.id)}" data-set="${esc(a.setSrc)}" data-preview="${esc(a.previewSrc)}">
            <div class="themed-player">
                <button type="button" class="themed-play-btn" aria-label="Play ${esc(a.title)}">
                    <span class="pr-pp" aria-hidden="true">${prIcon('video', 'pr-pp-play')}${prIcon('pause', 'pr-pp-pause')}</span>
                </button>
                <div class="themed-track-wrap">
                    <div class="themed-scrubber" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0" aria-label="Seek track">
                        <div class="themed-buffered" style="width:0%;"></div>
                        <div class="themed-progress" style="width:0%;"></div>
                        <div class="themed-scrubber-tooltip" aria-hidden="true">0:00</div>
                    </div>
                    <div class="themed-time-row">
                        <span class="themed-time-curr">0:00</span>
                        <span class="themed-time-dur">${formatTime(a.duration)}</span>
                    </div>
                </div>
            </div>
            ${perspectivesBarHtml(a, opts)}
            ${(a.markers || []).length ? `
                <div class="audio-markers" role="group" aria-label="Track cues and markers">
                    <span class="audio-markers-label">${prIcon('bookmark')} Cues</span>
                    ${a.markers.map(m => `
                        <button type="button" class="marker-pill" data-time="${m.time}" ${m.note ? `data-note="${esc(m.note)}"` : ''} aria-label="Jump to ${esc(m.label)} at ${formatTime(m.time)}">
                            <span class="marker-time">${formatTime(m.time)}</span>
                            <span class="marker-label">${esc(m.label)}</span>
                            <span class="marker-eq" aria-hidden="true"><i></i><i></i><i></i></span>
                        </button>
                    `).join('')}
                </div>
                <div class="audio-liner-notes" aria-live="polite" style="display:none;">
                    ${prIcon('note')}
                    <span class="liner-notes-text"></span>
                </div>` : ''}
            <audio class="audio-player-element" preload="none" controlsList="nodownload" style="display:none;"></audio>
        </div>`;
}

function timelineEntry(it) {
    const d = parseDate(it.date);
    const k = KIND[it.kind] || { label: 'Item', icon: 'fa-circle' };
    const hasVideo = Boolean(it.kind === 'video' || it.video || it.clip);
    const picsArr = it.pics || [];
    const hasPhoto = Boolean(it.kind === 'photo' || picsArr.length);
    const dateShort = d ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : 'Undated';
    const dateLong = d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : 'Undated';
    const thumb = it.poster || (it.video ? `https://i.ytimg.com/vi/${esc(it.video)}/hqdefault.jpg` : '');

    // Media-first: the clip, else the YouTube poster, else the photo stack.
    let lead = '';
    let photosInLead = false;
    if (it.clip) {
        const vertical = Boolean(it.clip.poster && VERTICAL_CLIP_RE.test(it.clip.poster));
        lead = `
            <div class="tl-clip-box ${vertical ? 'is-vertical' : 'is-landscape'}"${it.clip.poster ? ` style="--poster:url('${esc(it.clip.poster)}')"` : ''}>
                <div class="tl-frame">
                    <video class="tl-clip ${vertical ? 'is-vertical' : 'is-landscape'}" src="${esc(it.clip.src)}" poster="${esc(it.clip.poster || '')}" controls controlsList="nodownload" disablePictureInPicture playsinline preload="none"></video>
                </div>
                ${videoAudioBarHtml(it.clip.audioTracks)}
                ${it.clip.caption ? `<p class="caption">${esc(it.clip.caption)}</p>` : ''}
            </div>`;
    } else if (it.video) {
        lead = `
            <button type="button" class="tl-video is-youtube" data-video-id="${esc(it.video)}" data-title="${esc(it.title)}" aria-label="Play video: ${esc(it.title)}">
                <img src="${esc(thumb)}" alt="${esc(it.title)}" loading="lazy" decoding="async">
                <span class="play" aria-hidden="true"><i class="fas fa-play"></i></span>
                <span class="tl-yt-badge" aria-hidden="true"><i class="fab fa-youtube"></i> YouTube</span>
            </button>`;
    } else if (picsArr.length) {
        lead = tlGalleryHtml(picsArr, it.title);
        photosInLead = true;
    }

    const fullVideo = it.video && it.clip ? `
        <p class="tl-full-video"><a href="https://www.youtube.com/watch?v=${esc(it.video)}" target="_blank" rel="noopener noreferrer"><i class="fab fa-youtube" aria-hidden="true"></i> Full video on YouTube${it.videoCredit ? ` · ${esc(it.videoCredit)}` : ''}</a></p>` : '';
    const kindPill = `<span class="tl-kind-pill tl-kind-${it.kind}"><i class="fas ${k.icon}" aria-hidden="true"></i> ${esc(k.label)}</span>`;
    const extraPhotos = !photosInLead && picsArr.length ? tlGalleryHtml(picsArr, it.title) : '';
    const links = [
        it.link && /instagram\.com\/p\//.test(it.link) ? igButton(it.link)
            : it.link ? `<a class="tl-action" href="${esc(it.link)}"${/^https?:/.test(it.link) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(it.linkText || 'Open')} <i class="fas fa-arrow-right" aria-hidden="true"></i></a>` : '',
        it.gallery ? `<a class="tl-action tl-action-tonal" href="${esc(it.gallery)}" target="_blank" rel="noopener noreferrer"><i class="fas fa-images" aria-hidden="true"></i> ${esc(it.galleryText || 'Photo gallery · ReBe Loves')}</a>` : ''
    ].filter(Boolean).join('');

    return `
        <li class="tl-entry tl-k-${it.kind}${['video', 'audio'].includes(it.kind) ? '' : ` tl-${it.kind}`}${lead ? ' has-lead' : ' no-lead'}" data-kind="${it.kind}" data-has-video="${hasVideo}" data-has-photo="${hasPhoto}" data-reveal>
            <span class="tl-dot" aria-hidden="true"><i class="fas ${k.icon}"></i></span>
            <div class="tl-when">
                <span class="tl-date-text">${dateShort}</span>
                ${kindPill}
            </div>
            <article class="tl-body tl-card">
                ${lead ? `<div class="tl-lead">${lead}</div>` : ''}
                <div class="tl-text">
                    <p class="tl-overline">${kindPill}<time${it.date ? ` datetime="${esc(it.date)}"` : ''}>${dateLong}</time></p>
                    <h3>${esc(it.title)}</h3>
                    ${it.meta ? `<p class="tl-meta muted">${esc(it.meta)}</p>` : ''}
                    ${it.note ? `<p class="tl-note">${esc(it.note)}</p>` : ''}
                    ${it.status ? `<div class="tl-status"><span class="vault-tape-badge"><i class="fas fa-tape" aria-hidden="true"></i> ${esc(it.status)}</span></div>` : ''}
                    ${fullVideo}
                    ${it.credit ? `<p class="tl-credit small muted">${esc(it.credit)}</p>` : ''}
                    ${links ? `<div class="tl-actions">${links}</div>` : ''}
                </div>
                ${tlAudioHtml(it.audioItem)}
                ${extraPhotos ? `<div class="tl-extra">${extraPhotos}</div>` : ''}
            </article>
        </li>`;
}

// Keep each photo stack's count badge and dots in step with the swipe.
function initTimelineGalleries(root) {
    root.querySelectorAll('.tl-gallery.is-stack:not([data-init])').forEach(g => {
        g.dataset.init = '1';
        const track = g.querySelector('.tl-pics');
        const now = g.querySelector('.tl-count-now');
        const dots = g.querySelectorAll('.tl-dots i');
        const slides = track.querySelectorAll('.tl-pic');
        let raf = 0;
        const update = () => {
            raf = 0;
            const mid = track.scrollLeft + track.clientWidth / 2;
            let idx = 0, best = Infinity;
            slides.forEach((s, i) => {
                const c = s.offsetLeft + s.offsetWidth / 2;
                const dist = Math.abs(c - mid);
                if (dist < best) { best = dist; idx = i; }
            });
            if (now) now.textContent = String(idx + 1);
            dots.forEach((dt, i) => dt.classList.toggle('on', i === idx));
        };
        track.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    });
}

function renderTimeline(data) {
    const el = document.getElementById('timeline');
    if (!el) return;
    let newestFirst = true;
    const items = timelineItems(data);
    let sorted = [];
    let view = 'grid';
    try { if (localStorage.getItem('pr-archive-view') === 'timeline') view = 'timeline'; } catch (_) {}

    function draw() {
        sorted = [...items].sort((a, b) => {
            if (!a.date) return 1;
            if (!b.date) return -1;
            return newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
        });
        const years = [];
        sorted.forEach((it, i) => {
            const y = it.date ? it.date.slice(0, 4) : 'Undated';
            if (!years.length || years.at(-1).year !== y) years.push({ year: y, items: [] });
            years.at(-1).items.push({ it, i });
        });
        el.dataset.view = view;
        if (view === 'timeline') {
            el.innerHTML = prTimelineViewHtml(years);
            prInitRail(el);
            prRevealTimeline(el);
            applyFilter();
            return;
        }
        let landscapeSeen = 0;
        el.innerHTML = years.map(g => `
            <section class="pr-year is-open" data-year="${esc(g.year)}">
                <button type="button" class="pr-year-head" aria-expanded="true">
                    <h2 class="pr-year-label">${esc(g.year)}</h2>
                    <span class="pr-year-count">${g.items.length}</span>
                    <span class="pr-year-chev" aria-hidden="true">${prIcon('chev')}</span>
                </button>
                <ol class="pr-masonry">${g.items.map(({ it, i }) => {
                    const isLand = Boolean(it.video && !it.clip) || Boolean(it.clip && it.clip.poster && !VERTICAL_CLIP_RE.test(it.clip.poster));
                    let wide = false;
                    if (isLand) { wide = landscapeSeen % 3 === 0; landscapeSeen++; }
                    return archiveTileHtml(it, i, wide);
                }).join('')}</ol>
            </section>`).join('');
        el.querySelectorAll('.pr-masonry').forEach(prInitMasonry);
        applyFilter();
    }

    el.addEventListener('click', e => {
        const head = e.target.closest('.pr-year-head');
        if (head) {
            const sec = head.closest('.pr-year');
            const open = !sec.classList.contains('is-open');
            sec.classList.toggle('is-open', open);
            head.setAttribute('aria-expanded', String(open));
            if (open) prQueueLayout(sec.querySelector('.pr-masonry'));
            return;
        }
        const btn = e.target.closest('.pr-tile-btn');
        if (!btn) return;
        const tile = btn.closest('.pr-tile');
        const it = sorted[Number(tile.dataset.idx)];
        if (!it) return;
        const content = archiveDetail(it);
        // Use the real shape of the poster we already loaded on the tile.
        if (it.pics && it.pics.length && !it.clip && !it.video && tile.dataset.ar && it.pics.length === 1) content.ar = Number(tile.dataset.ar);
        prOpenDetail(tile, content);
    });

    // Filters
    const counts = {
        show: items.filter(it => it.kind === 'show').length,
        video: items.filter(it => it.kind === 'video' || it.video || it.clip).length,
        audio: items.filter(it => it.kind === 'audio').length,
        photo: items.filter(it => it.kind === 'photo' || (it.pics && it.pics.length)).length,
        sketch: items.filter(it => it.kind === 'sketch').length,
    };
    const bar = document.getElementById('timeline-filters');
    let active = 'all';
    function applyFilter() {
        el.querySelectorAll('.pr-tile').forEach(t => {
            const match = active === 'all'
                || t.dataset.kind === active
                || (active === 'video' && t.dataset.hasVideo === 'true')
                || (active === 'photo' && t.dataset.hasPhoto === 'true');
            t.hidden = !match;
        });
        el.querySelectorAll('.pr-year').forEach(y => {
            const n = y.querySelectorAll('.pr-tile:not([hidden])').length;
            y.hidden = !n;
            const c = y.querySelector('.pr-year-count');
            if (c) c.textContent = String(n);
            if (active !== 'all' && n) {
                y.classList.add('is-open');
                y.querySelector('.pr-year-head')?.setAttribute('aria-expanded', 'true');
            }
            const m = y.querySelector('.pr-masonry');
            if (m) prLayoutMasonry(m);
            let month = null, seen = 0;
            y.querySelectorAll('.pr-tlv-list > li').forEach(li => {
                if (li.classList.contains('pr-tlv-month')) { if (month) month.hidden = !seen; month = li; seen = 0; }
                else if (!li.hidden) seen++;
            });
            if (month) month.hidden = !seen;
        });
        el.querySelectorAll('.pr-tlv-yr').forEach(b => {
            const sec = el.querySelector(`.pr-tlv-year[data-year="${b.dataset.year}"]`);
            b.hidden = !sec || sec.hidden;
        });
        if (el._prRailSync) el._prRailSync();
    }
    if (bar) {
        const chipLabel = { show: 'Shows', video: 'Video', audio: 'Audio', photo: 'Photos', sketch: 'Sketches' };
        bar.className = 'pr-filterbar';
        bar.innerHTML = `<div class="pr-chip-row" role="group" aria-label="Filter by type">`
            + [['all', 'All', items.length], ...Object.keys(KIND).filter(k => counts[k]).map(k => [k, chipLabel[k] || KIND[k].label, counts[k]])]
                .map(([k, label, n]) => prChipHtml(k, label, n, k === 'all', k)).join('')
            + `</div><div class="pr-tools">`
            + `<div class="pr-seg pr-view-seg" role="group" aria-label="Layout" style="--n:2">`
            + `<button type="button" class="pr-seg-btn" data-view="grid" aria-pressed="${view === 'grid'}" aria-label="Grid view" title="Grid view"><span class="pr-seg-ic">${prIcon('grid')}</span></button>`
            + `<button type="button" class="pr-seg-btn" data-view="timeline" aria-pressed="${view === 'timeline'}" aria-label="Timeline view" title="Timeline view"><span class="pr-seg-ic">${prIcon('timeline')}</span></button>`
            + `</div>`
            + `<button type="button" class="pr-tool pr-sort" aria-label="Newest first. Tap for oldest first" title="Change order">${prIcon('down')}<span class="pr-tool-label">Newest</span></button>`
            + `<button type="button" class="pr-tool pr-toggle-all" aria-label="Collapse or expand all years" title="Collapse or expand all years">${prIcon('unfold')}</button>`
            + `</div>`;
        bar.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.view) {
                if (b.dataset.view === view) return;
                const next = b.dataset.view;
                const barTop = bar.getBoundingClientRect().top;
                const go = () => {
                    view = next;
                    try { localStorage.setItem('pr-archive-view', view); } catch (_) {}
                    bar.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.view === view)));
                    bar.classList.toggle('is-timeline', view === 'timeline');
                    draw();
                    // Keep the bar where it was if we were scrolled into the gallery.
                    const wrapTop = el.getBoundingClientRect().top;
                    if (wrapTop < barTop) window.scrollTo({ top: scrollY + wrapTop - (bar.offsetHeight + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0)) - 4, behavior: 'auto' });
                };
                if (document.startViewTransition && !prReducedMotion()) {
                    document.documentElement.classList.add('pr-vt-view');
                    const t = document.startViewTransition(go);
                    t.finished.finally(() => document.documentElement.classList.remove('pr-vt-view'));
                } else {
                    go();
                    if (!prReducedMotion() && el.animate) el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: PR_EASE_OUT });
                }
                return;
            }
            if (b.classList.contains('pr-toggle-all')) {
                const anyOpen = el.querySelector('.pr-year.is-open:not([hidden])');
                el.querySelectorAll('.pr-year:not([hidden])').forEach(y => {
                    y.classList.toggle('is-open', !anyOpen);
                    y.querySelector('.pr-year-head')?.setAttribute('aria-expanded', String(!anyOpen));
                    if (!anyOpen) prQueueLayout(y.querySelector('.pr-masonry'));
                });
                return;
            }
            if (b.classList.contains('pr-sort')) {
                newestFirst = !newestFirst;
                b.innerHTML = `${prIcon(newestFirst ? 'down' : 'up')}<span class="pr-tool-label">${newestFirst ? 'Newest' : 'Oldest'}</span>`;
                b.setAttribute('aria-label', newestFirst ? 'Newest first. Tap for oldest first' : 'Oldest first. Tap for newest first');
                draw();
                return;
            }
            if (!b.dataset.filter) return;
            active = b.dataset.filter;
            bar.querySelectorAll('.pr-chip').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
            prCenterChip(b);
            if (document.startViewTransition && !prReducedMotion()) document.startViewTransition(applyFilter);
            else applyFilter();
        });
    }

    if (bar) bar.classList.toggle('is-timeline', view === 'timeline');
    draw();
}

// ─── Timeline view: vertical spine, month markers, sticky year rail ─────────
const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function prTlvItemHtml(it, idx) {
    const d = parseDate(it.date);
    const k = KIND[it.kind] || { label: 'Item' };
    const pics = it.pics || [];
    const hasVideo = Boolean(it.kind === 'video' || it.video || it.clip);
    const hasPhoto = Boolean(it.kind === 'photo' || pics.length);
    let img = prItemImage(it);
    if (it.clip && it.clip.poster && /^assets\/photo_/.test(it.clip.poster)) {
        const t = it.clip.poster.replace('assets/', 'assets/thumbs/');
        if (pics.find(m => m.thumb === t)) img = t;
    }
    const dateShort = d ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : 'Undated';
    const extras = [hasVideo && it.kind !== 'video' ? 'Video' : '', it.audioItem && it.kind !== 'audio' ? 'Audio' : '', pics.length > 1 ? `${pics.length} photos` : ''].filter(Boolean).join(' · ');
    return `
        <li class="pr-tile pr-tlv-item pr-k-${it.kind}" data-idx="${idx}" data-kind="${it.kind}" data-has-video="${hasVideo}" data-has-photo="${hasPhoto}">
            <span class="pr-tlv-node pr-badge-${it.kind}" aria-hidden="true">${prIcon(it.kind)}</span>
            <button type="button" class="pr-tile-btn pr-tlv-btn" aria-label="${esc(`Open ${k.label}: ${it.title}, ${dateShort}`)}">
                ${img ? `<span class="pr-tile-media pr-tlv-media"><img src="${esc(img)}" alt="" loading="lazy" decoding="async" onerror="this.classList.add('pr-img-failed')">${hasVideo ? `<span class="pr-tlv-play" aria-hidden="true">${prIcon('video')}</span>` : ''}</span>`
                    : `<span class="pr-tlv-media is-icon pr-badge-${it.kind}" aria-hidden="true">${prIcon(it.kind)}</span>`}
                <span class="pr-tlv-text">
                    <span class="pr-tlv-date"><b>${esc(dateShort)}</b> · ${esc(k.label)}${extras ? ` · ${esc(extras)}` : ''}</span>
                    <span class="pr-tlv-title">${esc(it.title)}</span>
                    ${it.meta ? `<span class="pr-tlv-meta">${esc(it.meta)}</span>` : ''}
                </span>
            </button>
        </li>`;
}
function prTimelineViewHtml(years) {
    const yl = y => (/^\d{4}$/.test(y) ? `’${y.slice(2)}` : '—');
    return `
        <div class="pr-tlv">
            <div class="pr-tlv-main">${years.map(g => {
                let lastM = null;
                const rows = g.items.map(({ it, i }) => {
                    const m = it.date ? Number(it.date.slice(5, 7)) - 1 : -1;
                    let head = '';
                    if (m !== lastM) { lastM = m; head = `<li class="pr-tlv-month" aria-hidden="true"><span>${m >= 0 ? MONTHS_LONG[m] : 'Undated'}</span></li>`; }
                    return head + prTlvItemHtml(it, i);
                }).join('');
                return `
                <section class="pr-year pr-tlv-year is-open" data-year="${esc(g.year)}" aria-label="${esc(g.year)}">
                    <h2 class="pr-tlv-yhead"><span class="pr-year-label">${esc(g.year)}</span><span class="pr-year-count">${g.items.length}</span></h2>
                    <ol class="pr-tlv-list">${rows}</ol>
                </section>`;
            }).join('')}</div>
            <nav class="pr-tlv-rail" aria-label="Jump to year">
                <div class="pr-tlv-rail-in">
                    <span class="pr-tlv-thumb" aria-hidden="true"></span>
                    ${years.map(g => `<button type="button" class="pr-tlv-yr" data-year="${esc(g.year)}" aria-label="Jump to ${esc(g.year)}">${yl(g.year)}</button>`).join('')}
                </div>
            </nav>
        </div>`;
}
function prStickyOffset() {
    const hh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0;
    const bar = document.querySelector('.pr-filterbar');
    return hh + (bar ? bar.offsetHeight : 0) + 6;
}
function prInitRail(root) {
    const rail = root.querySelector('.pr-tlv-rail');
    if (!rail) return;
    const btns = [...rail.querySelectorAll('.pr-tlv-yr')];
    const thumb = rail.querySelector('.pr-tlv-thumb');
    let activeYear = null;
    const setActive = y => {
        if (!y || y === activeYear) return;
        activeYear = y;
        btns.forEach(b => {
            const on = b.dataset.year === y;
            b.classList.toggle('is-active', on);
            if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        });
        const b = btns.find(x => x.dataset.year === y);
        if (b && thumb) { thumb.style.transform = `translateY(${b.offsetTop}px)`; thumb.style.height = `${b.offsetHeight}px`; thumb.style.opacity = '1'; }
    };
    const jump = (year, smooth) => {
        const sec = root.querySelector(`.pr-tlv-year[data-year="${year}"]`);
        if (!sec) return;
        window.scrollTo({ top: sec.getBoundingClientRect().top + scrollY - prStickyOffset() + 2, behavior: smooth && !prReducedMotion() ? 'smooth' : 'auto' });
        setActive(year);
    };
    let drag = null, suppressClick = false;
    rail.addEventListener('pointerdown', e => { drag = { id: e.pointerId, y: e.clientY, moved: false }; });
    rail.addEventListener('pointermove', e => {
        if (!drag) return;
        if (!drag.moved && Math.abs(e.clientY - drag.y) < 6) return;
        if (!drag.moved) { drag.moved = true; try { rail.setPointerCapture(drag.id); } catch (_) {} rail.classList.add('is-dragging'); }
        const vis = btns.filter(b => !b.hidden);
        let best = null, bd = Infinity;
        vis.forEach(b => { const r = b.getBoundingClientRect(); const dd = Math.abs(e.clientY - (r.top + r.height / 2)); if (dd < bd) { bd = dd; best = b; } });
        if (best && best.dataset.year !== activeYear) { jump(best.dataset.year, false); try { navigator.vibrate && navigator.vibrate(3); } catch (_) {} }
    });
    const end = () => { if (!drag) return; if (drag.moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 60); } drag = null; rail.classList.remove('is-dragging'); };
    rail.addEventListener('pointerup', end);
    rail.addEventListener('pointercancel', end);
    rail.addEventListener('click', e => {
        const b = e.target.closest('.pr-tlv-yr');
        if (!b || suppressClick) return;
        jump(b.dataset.year, true);
    });
    const sync = () => {
        if (!rail.isConnected) return;
        const off = prStickyOffset() + 30;
        let cur = null;
        root.querySelectorAll('.pr-tlv-year:not([hidden])').forEach(sec => { if (sec.getBoundingClientRect().top <= off || !cur) cur = sec.dataset.year; });
        setActive(cur);
    };
    root._prRailSync = () => { activeYear = null; sync(); };
    root._prRailLight = sync;
    if (!root._prRailScroll) {
        root._prRailScroll = true;
        let raf = 0;
        window.addEventListener('scroll', () => {
            if (raf) return;
            raf = requestAnimationFrame(() => { raf = 0; if (root.dataset.view === 'timeline' && root._prRailLight) root._prRailLight(); });
        }, { passive: true });
    }
    requestAnimationFrame(sync);
}
let prTlvIO = null;
function prRevealTimeline(root) {
    const els = root.querySelectorAll('.pr-tlv-item, .pr-tlv-month');
    if (prReducedMotion() || !('IntersectionObserver' in window)) { els.forEach(x => x.classList.add('in')); return; }
    if (prTlvIO) prTlvIO.disconnect();
    prTlvIO = new IntersectionObserver(entries => {
        let k = 0;
        entries.forEach(en => {
            if (!en.isIntersecting) return;
            en.target.style.setProperty('--d', `${Math.min(k++, 8) * 55}ms`);
            en.target.classList.add('in');
            prTlvIO.unobserve(en.target);
        });
    }, { rootMargin: '0px 0px -4% 0px' });
    els.forEach(x => prTlvIO.observe(x));
}

// ─── Masonry gallery + tile → detail shared-element view (archive & media) ──
// Inline SVG icons so nothing depends on the icon font having loaded.
const PR_ICON_PATHS = {
    show: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z',
    video: 'M8 5v14l11-7z',
    audio: 'M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z',
    photo: 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5l3.5-4.5z',
    sketch: 'M20 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM7.5 14.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm9 0a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
    all: 'M12 2 2 7l10 5 10-5-10-5zm0 13-7.8-3.9L2 12.2l10 5 10-5-2.2-1.1L12 15zm0 4-7.8-3.9L2 16.2l10 5 10-5-2.2-1.1L12 19z',
    down: 'M11 4h2v12l5.5-5.5 1.42 1.42L12 19.84l-7.92-7.92L5.5 10.5 11 16z',
    up: 'M13 20h-2V8l-5.5 5.5-1.42-1.42L12 4.16l7.92 7.92-1.42 1.42L13 8z',
    unfold: 'M12 5.83 15.17 9l1.41-1.41L12 3 7.41 7.59 8.83 9 12 5.83zm0 12.34L8.83 15l-1.41 1.41L12 21l4.59-4.59L15.17 15 12 18.17z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    prev: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
    next: 'M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z',
    chev: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z',
    credit: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9z',
    stack: 'M22 16V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2zm-11-4 2.03 2.71L16 11l4 5H8l3-4zM2 6v14a2 2 0 0 0 2 2h14v-2H4V6H2z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    stream: 'M7.76 16.24A5.98 5.98 0 0 1 6 12c0-1.66.67-3.16 1.76-4.24l1.42 1.42A3.98 3.98 0 0 0 8 12c0 1.1.45 2.1 1.17 2.83l-1.41 1.41zm8.48 0A5.98 5.98 0 0 0 18 12c0-1.66-.67-3.16-1.76-4.24l-1.42 1.42A3.98 3.98 0 0 1 16 12c0 1.1-.45 2.1-1.17 2.83l1.41 1.41zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm8 2c0 2.21-.9 4.21-2.35 5.65l1.42 1.42A9.95 9.95 0 0 0 22 12c0-2.76-1.12-5.26-2.93-7.07l-1.42 1.42A7.96 7.96 0 0 1 20 12zM6.35 6.35 4.93 4.93A9.95 9.95 0 0 0 2 12c0 2.76 1.12 5.26 2.93 7.07l1.42-1.42A7.96 7.96 0 0 1 4 12c0-2.21.9-4.21 2.35-5.65z',
    mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z',
    layers: 'M11.99 18.54 4.62 12.81 3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z',
    cam: 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z',
    pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    volume: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
    mute: 'M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z',
    grid: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
    timeline: 'M6 3h2v4.17a3 3 0 0 1 0 5.66V21H6v-8.17a3 3 0 0 1 0-5.66V3zm5 3h10v2H11V6zm0 4h7v2h-7v-2zm0 6h10v2H11v-2z',
    bookmark: 'M17 3H7a2 2 0 0 0-2 2v16l7-3 7 3V5a2 2 0 0 0-2-2z',
    note: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
    event: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z',
    mail: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
    spark: 'M12 2.5l2.35 6.9H21.6l-5.86 4.26 2.24 6.94L12 16.33 6.02 20.6l2.24-6.94L2.4 9.4h7.25z',
    youtube: 'M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z',
};
function prIcon(name, cls = '') {
    return `<svg class="pr-ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"><path fill="currentColor" d="${PR_ICON_PATHS[name] || PR_ICON_PATHS.all}"/></svg>`;
}

const prReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const PR_SPRING = (window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)'))
    ? 'linear(0, 0.06, 0.2, 0.38, 0.56, 0.71, 0.83, 0.92, 0.98, 1.015, 1.03, 1.032, 1.028, 1.02, 1.012, 1.006, 1.002, 1, 0.999, 1)'
    : 'cubic-bezier(.2, .9, .25, 1.04)';
const PR_EASE_OUT = 'cubic-bezier(.3, 0, .1, 1)';

// Best guess of a picture's shape before it loads; corrected on load.
function prGuessAspect(src) {
    if (!src) return 1;
    if (/negril|landscape|20250602_(guitar|stage)|video_20261022|video_20261212/i.test(src)) return 16 / 10;
    if (/flyer_20250930|photo_20260623|video_|live_clip/i.test(src)) return 9 / 16;
    if (/flyer/i.test(src)) return 0.78;
    if (/rebe_2025|rebe_202605/i.test(src)) return 2 / 3;
    return 3 / 4;
}

// ─── Masonry: CSS grid with 1px rows; each tile spans its own height ──────
const prMasonryQueue = new Set();
let prMasonryRaf = 0;
function prLayoutMasonry(grid) {
    if (!grid || !grid.isConnected) return;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 5;
    const tiles = Array.from(grid.children).filter(t => t.classList.contains('pr-tile') && !t.hidden);
    const heights = tiles.map(t => (t.firstElementChild ? t.firstElementChild.getBoundingClientRect().height : 0));
    tiles.forEach((t, i) => {
        if (!heights[i]) return;
        t.style.gridRowEnd = `span ${Math.max(1, Math.ceil(heights[i] + gap))}`;
    });
}
function prQueueLayout(grid) {
    if (!grid) return;
    prMasonryQueue.add(grid);
    if (prMasonryRaf) return;
    prMasonryRaf = requestAnimationFrame(() => {
        prMasonryRaf = 0;
        const grids = Array.from(prMasonryQueue);
        prMasonryQueue.clear();
        grids.forEach(prLayoutMasonry);
    });
}
const prGridObserver = 'ResizeObserver' in window ? new ResizeObserver(entries => {
    entries.forEach(en => {
        const w = Math.round(en.contentRect.width);
        if (en.target._prW !== w) { en.target._prW = w; prQueueLayout(en.target); }
    });
}) : null;
function prInitMasonry(grid) {
    if (!grid) return;
    grid.querySelectorAll('img[data-pr-fit]').forEach(img => {
        const fix = () => {
            if (!img.naturalWidth) return;
            const box = img.closest('.pr-tile-media');
            if (box && img.dataset.prFit === 'natural') box.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
            const tile = img.closest('.pr-tile');
            if (tile) tile.dataset.ar = (img.naturalWidth / img.naturalHeight).toFixed(3);
            prQueueLayout(grid);
        };
        if (img.complete) fix(); else img.addEventListener('load', fix, { once: true });
    });
    if (prGridObserver) prGridObserver.observe(grid);
    else window.addEventListener('resize', () => prQueueLayout(grid), { passive: true });
    prQueueLayout(grid);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => prQueueLayout(grid));
}

// Common tile chrome
function prTileHtml({ idx, kind, title, dateShort, img, fit = 'natural', aspect, wide = false, video = false, count = 0, credit = '', text = '', meta = '', extraData = '', ariaLabel = '', showCaption = true }) {
    const k = KIND[kind] || { label: 'Item' };
    const creditMark = credit ? `<span class="pr-tile-credit" title="${esc(credit)}">${prIcon('credit')}<span class="sr-only">Credit: ${esc(credit)}</span></span>` : '';
    if (img) {
        const land = aspect > 1.25;
        return `
        <li class="pr-tile has-media pr-k-${kind}${wide ? ' is-wide' : ''}${land ? ' is-land' : ''}" data-idx="${idx}" data-kind="${kind}"${extraData}>
            <button type="button" class="pr-tile-btn" aria-label="${esc(ariaLabel || `Open ${k.label}: ${title}${dateShort ? `, ${dateShort}` : ''}`)}">
                <span class="pr-tile-media" style="aspect-ratio:${aspect.toFixed(4)}">
                    <img src="${esc(img)}" alt="" loading="lazy" decoding="async" data-pr-fit="${fit}" onerror="this.classList.add('pr-img-failed')">
                </span>
                <span class="pr-tile-badge pr-badge-${kind}" aria-hidden="true">${prIcon(kind)}</span>
                ${video ? `<span class="pr-tile-play" aria-hidden="true">${prIcon('video')}</span>` : ''}
                ${count > 1 ? `<span class="pr-tile-count" aria-hidden="true">${prIcon('stack')}${count}</span>` : ''}
                ${showCaption ? `<span class="pr-tile-cap"><span class="pr-tile-date">${esc(dateShort)}${creditMark}</span><span class="pr-tile-title">${esc(title)}</span></span>` : (creditMark ? `<span class="pr-tile-cap is-bare">${creditMark}</span>` : '')}
            </button>
        </li>`;
    }
    return `
        <li class="pr-tile is-text pr-k-${kind}" data-idx="${idx}" data-kind="${kind}"${extraData}>
            <button type="button" class="pr-tile-btn" aria-label="${esc(ariaLabel || `Open ${k.label}: ${title}${dateShort ? `, ${dateShort}` : ''}`)}">
                <span class="pr-text-top"><span class="pr-tile-badge pr-badge-${kind}" aria-hidden="true">${prIcon(kind)}</span><span class="pr-tile-date">${esc(dateShort)}</span>${creditMark}</span>
                <span class="pr-tile-title">${esc(title)}</span>
                ${meta ? `<span class="pr-tile-meta">${esc(meta)}</span>` : ''}
                ${kind === 'audio' || text === 'wave' ? '<span class="pr-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' : ''}
            </button>
        </li>`;
}

// ─── Archive tiles ──────────────────────────────────────────────────────────
function prItemCredit(it) {
    const picCredit = (it.pics || []).map(m => m.credit).find(Boolean);
    return it.credit || it.videoCredit || picCredit || '';
}
function archiveTileHtml(it, idx, wideFlag) {
    const d = parseDate(it.date);
    const dateShort = d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : 'Undated';
    const pics = it.pics || [];
    const hasVideo = Boolean(it.kind === 'video' || it.video || it.clip);
    const hasPhoto = Boolean(it.kind === 'photo' || pics.length);
    const extraData = ` data-has-video="${hasVideo}" data-has-photo="${hasPhoto}"`;
    let img = '', aspect = 1, fit = 'natural', video = false;
    if (it.clip && it.clip.poster) {
        const vertical = VERTICAL_CLIP_RE.test(it.clip.poster);
        img = it.clip.poster; aspect = vertical ? 9 / 16 : 16 / 9; fit = 'natural'; video = true;
        if (/^assets\/photo_/.test(it.clip.poster) && !/thumbs/.test(it.clip.poster)) {
            const p = it.clip.poster.replace('assets/', 'assets/thumbs/');
            img = pics.find(m => m.thumb === p) ? p : it.clip.poster;
        }
    } else if (it.video) {
        img = it.poster || `https://i.ytimg.com/vi/${encodeURIComponent(it.video)}/hqdefault.jpg`;
        aspect = 16 / 9; fit = 'fixed'; video = true;
    } else if (pics.length) {
        img = pics[0].thumb || pics[0].src; aspect = prGuessAspect(img);
    }
    const wide = Boolean(img && aspect > 1.25 && wideFlag);
    return prTileHtml({
        idx, kind: it.kind, title: it.title, dateShort, img, fit, aspect, wide, video,
        count: pics.length, credit: prItemCredit(it), meta: it.meta || (it.kind === 'sketch' ? it.status : ''), extraData,
    });
}

// Detail content for an archive item
function prCarouselHtml(pics, label) {
    if (!pics.length) return '';
    return `
        <div class="pr-car" data-count="${pics.length}">
            <div class="pr-car-track" tabindex="0" role="group" aria-label="${esc(label)}">
                ${pics.map((m, i) => `
                <figure class="pr-car-slide" data-i="${i}">
                    <img src="${esc(m.src)}" alt="${esc(m.alt || m.caption || '')}" ${i > 1 ? 'loading="lazy"' : ''} decoding="async">
                </figure>`).join('')}
            </div>
            ${pics.length > 1 ? `
            <button type="button" class="pr-car-nav pr-car-prev" aria-label="Previous photo">${prIcon('prev')}</button>
            <button type="button" class="pr-car-nav pr-car-next" aria-label="Next photo">${prIcon('next')}</button>
            <span class="pr-car-count" aria-live="polite"><b>1</b>/${pics.length}</span>` : ''}
        </div>`;
}

function archiveDetail(it) {
    const d = parseDate(it.date);
    const k = KIND[it.kind] || { label: 'Item' };
    const dateLong = d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : 'Undated';
    const pics = it.pics || [];
    let media = '', ar = 0, backdrop = '', photosInMedia = false;
    if (it.clip) {
        const vertical = Boolean(it.clip.poster && VERTICAL_CLIP_RE.test(it.clip.poster));
        ar = vertical ? 9 / 16 : 16 / 9;
        backdrop = it.clip.poster || '';
        media = `<video class="pr-d-video" src="${esc(it.clip.src)}" poster="${esc(it.clip.poster || '')}" controls controlsList="nodownload" disablePictureInPicture playsinline preload="metadata"></video>`;
    } else if (it.video) {
        ar = 16 / 9;
        backdrop = it.poster || `https://i.ytimg.com/vi/${encodeURIComponent(it.video)}/hqdefault.jpg`;
        media = `<button type="button" class="pr-d-yt" data-video-id="${esc(it.video)}" data-title="${esc(it.title)}" aria-label="Play video: ${esc(it.title)}">
                <img src="${esc(backdrop)}" alt="" decoding="async" onerror="this.classList.add('pr-img-failed')">
                <span class="pr-d-yt-play" aria-hidden="true">${prIcon('video')}</span>
                <span class="pr-d-yt-badge">${prIcon('youtube')} YouTube</span>
            </button>`;
    } else if (pics.length) {
        ar = Math.min(...pics.map(m => prGuessAspect(m.thumb || m.src)));
        backdrop = pics[0].thumb || pics[0].src;
        media = prCarouselHtml(pics, `${it.title} · ${pics.length} ${pics.length === 1 ? 'photo' : 'photos'}`);
        photosInMedia = true;
    }
    const fullVideo = it.video && it.clip ? `
        <p class="tl-full-video"><a href="https://www.youtube.com/watch?v=${esc(it.video)}" target="_blank" rel="noopener noreferrer">${prIcon('youtube')} Full video on YouTube${it.videoCredit ? ` · ${esc(it.videoCredit)}` : ''}</a></p>` : '';
    const links = [
        it.link && /instagram\.com\/p\//.test(it.link) ? igButton(it.link)
            : it.link ? `<a class="tl-action" href="${esc(it.link)}"${/^https?:/.test(it.link) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(it.linkText || 'Open')} ${prIcon('next')}</a>` : '',
        it.gallery ? `<a class="tl-action tl-action-tonal" href="${esc(it.gallery)}" target="_blank" rel="noopener noreferrer">${prIcon('stack')} ${esc(it.galleryText || 'Photo gallery · ReBe Loves')}</a>` : ''
    ].filter(Boolean).join('');
    const picCredits = [...new Set(pics.map(m => m.credit).filter(Boolean))];
    const merged = Boolean(it.clip && (it.clip.audioTracks || []).length > 1 && it.audioItem && (it.audioItem.perspectives || []).length > 1);
    const info = `
        <p class="pr-d-over"><span class="pr-d-kind pr-badge-${it.kind}">${prIcon(it.kind)} ${esc(k.label)}</span><time${it.date ? ` datetime="${esc(it.date)}"` : ''}>${dateLong}</time></p>
        <h2 class="pr-d-title" id="pr-d-title">${esc(it.title)}</h2>
        ${it.meta ? `<p class="pr-d-meta">${esc(it.meta)}</p>` : ''}
        ${it.clip && it.clip.caption ? `<p class="pr-d-caption">${esc(it.clip.caption)}</p>` : ''}
        ${merged ? prMergedAudioHtml(it) : (it.clip ? videoAudioBarHtml(it.clip.audioTracks) : '')}
        ${it.note ? `<p class="pr-d-note">${esc(it.note)}</p>` : ''}
        ${it.status ? `<div class="tl-status"><span class="vault-tape-badge">${prIcon('sketch')} ${esc(it.status)}</span></div>` : ''}
        ${fullVideo}
        ${it.credit ? `<p class="tl-credit small muted">${prIcon('credit')} ${esc(it.credit)}</p>` : ''}
        ${picCredits.length ? `<p class="tl-credit small muted">${prIcon('credit')} Photos: ${picCredits.map(esc).join(', ')}</p>` : ''}
        ${links ? `<div class="tl-actions">${links}</div>` : ''}
        ${tlAudioHtml(it.audioItem, { merged })}
        ${!photosInMedia && pics.length ? `<div class="pr-d-extra"><p class="pr-d-sub">${prIcon('photo')} Photos from this night</p>${prCarouselHtml(pics, `${it.title} photos`)}</div>` : ''}`;
    return { media, ar, backdrop, info, label: `${k.label}: ${it.title}` };
}

// ─── Detail overlay (shared by archive and media pages) ─────────────────────
const prDetail = { el: null, open: false, tile: null, pushed: false, onSlide: null, getTile: null };

function prEnsureDetail() {
    if (prDetail.el) return prDetail.el;
    const el = document.createElement('div');
    el.className = 'pr-detail';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `
        <div class="pr-d-scrim"></div>
        <div class="pr-d-sheet">
            <button type="button" class="pr-d-close" aria-label="Close">${prIcon('close')}</button>
            <div class="pr-d-body">
                <div class="pr-d-media"><div class="pr-d-backdrop" aria-hidden="true"></div><div class="pr-d-stage"></div></div>
                <div class="pr-d-info"><span class="pr-d-grab" aria-hidden="true"></span><div class="pr-d-info-inner"></div></div>
            </div>
        </div>`;
    document.body.appendChild(el);
    prDetail.el = el;

    el.querySelector('.pr-d-close').addEventListener('click', () => prRequestClose());
    el.querySelector('.pr-d-scrim').addEventListener('click', () => prRequestClose());
    el.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); prRequestClose(); }
        if (e.key === 'Tab') {
            const f = Array.from(el.querySelectorAll('button, a[href], video[controls], iframe, [tabindex="0"]')).filter(x => x.offsetParent !== null);
            if (!f.length) return;
            if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
            else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
        }
    });
    el.addEventListener('click', e => {
        const yt = e.target.closest('.pr-d-yt');
        if (yt) {
            const iframe = document.createElement('iframe');
            iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.dataset.videoId)}?autoplay=1&playsinline=1`;
            iframe.title = yt.dataset.title || 'YouTube video';
            iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            iframe.allowFullscreen = true;
            iframe.className = 'pr-d-iframe';
            yt.replaceWith(iframe);
            return;
        }
        const nav = e.target.closest('.pr-car-nav');
        if (nav) {
            const track = nav.closest('.pr-car').querySelector('.pr-car-track');
            const dir = nav.classList.contains('pr-car-prev') ? -1 : 1;
            track.scrollBy({ left: dir * track.clientWidth, behavior: prReducedMotion() ? 'auto' : 'smooth' });
        }
    });
    el.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (e.target.closest('input, video, .themed-scrubber')) return;
        const track = el.querySelector('.pr-d-media .pr-car-track');
        if (!track) return;
        e.preventDefault();
        track.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * track.clientWidth, behavior: prReducedMotion() ? 'auto' : 'smooth' });
    });
    prInitSwipeClose(el);
    window.addEventListener('popstate', () => {
        if (prDetail.open) { prDetail.pushed = false; prCloseDetail(); }
    });
    window.addEventListener('resize', () => { if (prDetail.open) prFitMedia(); }, { passive: true });
    return el;
}

function prInitCarousels(root) {
    root.querySelectorAll('.pr-car:not([data-init])').forEach(car => {
        car.dataset.init = '1';
        const track = car.querySelector('.pr-car-track');
        const now = car.querySelector('.pr-car-count b');
        const prev = car.querySelector('.pr-car-prev');
        const next = car.querySelector('.pr-car-next');
        const n = Number(car.dataset.count) || 1;
        let raf = 0, last = -1;
        const update = () => {
            raf = 0;
            const i = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
            if (now) now.textContent = String(i + 1);
            if (prev) prev.disabled = i === 0;
            if (next) next.disabled = i === n - 1;
            if (i !== last) {
                last = i;
                if (car.closest('.pr-d-media') && typeof prDetail.onSlide === 'function') prDetail.onSlide(i);
            }
        };
        track.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
        car._prUpdate = update;
        update();
    });
}

// Media pane takes the media's true shape, capped so it always fits on screen.
function prFitMedia() {
    const el = prDetail.el;
    if (!el) return;
    const pane = el.querySelector('.pr-d-media');
    const ar = Number(pane.dataset.ar) || 0;
    pane.style.setProperty('--ar', ar ? String(ar) : '1.7778');
}

function prPauseAll(root) {
    root.querySelectorAll('video, audio').forEach(m => { try { m.pause(); } catch (_) {} });
    root.querySelectorAll('iframe').forEach(f => { f.src = 'about:blank'; });
}

function prSetInert(on) {
    document.querySelectorAll('body > header, body > main, body > footer, body > .strip').forEach(n => {
        if (on) n.setAttribute('inert', ''); else n.removeAttribute('inert');
    });
}

function prTileRect(tile) {
    if (!tile || !tile.isConnected) return null;
    const r = (tile.querySelector('.pr-tile-media') || tile).getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
    return r;
}

function prInsetFor(r, radius = 14) {
    const vw = document.documentElement.clientWidth || innerWidth;
    const vh = innerHeight;
    return `inset(${r.top.toFixed(1)}px ${(vw - r.right).toFixed(1)}px ${(vh - r.bottom).toFixed(1)}px ${r.left.toFixed(1)}px round ${radius}px)`;
}

// content: { media, ar, backdrop, info, label }
function prOpenDetail(tile, content, opts = {}) {
    const el = prEnsureDetail();
    if (prDetail.open) return;
    prDetail.open = true;
    prDetail.tile = tile;
    prDetail.onSlide = opts.onSlide || null;
    prDetail.getTile = opts.getTile || null;
    const sheet = el.querySelector('.pr-d-sheet');
    const pane = el.querySelector('.pr-d-media');
    const stage = el.querySelector('.pr-d-stage');
    const infoInner = el.querySelector('.pr-d-info-inner');
    const body = el.querySelector('.pr-d-body');
    el.setAttribute('aria-label', content.label || 'Details');
    stage.innerHTML = content.media || '';
    infoInner.innerHTML = content.info || '';
    el.classList.toggle('no-media', !content.media);
    pane.hidden = !content.media;
    pane.dataset.ar = content.ar || '';
    el.querySelector('.pr-d-backdrop').style.backgroundImage = content.backdrop ? `url("${content.backdrop.replace(/"/g, '%22')}")` : 'none';
    prFitMedia();
    body.scrollTop = 0;
    el.querySelector('.pr-d-info').scrollTop = 0;

    const vid = stage.querySelector('video');
    if (vid) vid.addEventListener('loadedmetadata', () => {
        if (vid.videoWidth && vid.videoHeight) { pane.dataset.ar = String(vid.videoWidth / vid.videoHeight); prFitMedia(); }
    }, { once: true });

    el.hidden = false;
    document.documentElement.classList.add('pr-detail-open');
    prSetInert(true);
    prInitCarousels(el);
    if (typeof opts.startIndex === 'number' && opts.startIndex > 0) {
        const track = stage.querySelector('.pr-car-track');
        if (track) { track.scrollLeft = track.clientWidth * opts.startIndex; const car = track.closest('.pr-car'); if (car && car._prUpdate) car._prUpdate(); }
    }
    infoInner.querySelectorAll('.audio-card').forEach(initAudioCard);
    delete body.dataset.initSyncVid;
    body.querySelectorAll('audio.pr-ext-audio').forEach(a => { try { a.pause(); } catch (_) {} a.remove(); });
    if (content.media) initSyncedVideoBox(body);
    prBindMergedAudio(el);
    prClampNotes(infoInner);
    if (typeof opts.after === 'function') opts.after(el);

    if (!prDetail.pushed) {
        try { history.pushState({ prDetail: true }, ''); prDetail.pushed = true; } catch (_) {}
    }
    const closeBtn = el.querySelector('.pr-d-close');
    setTimeout(() => closeBtn.focus({ preventScroll: true }), 30);

    // Shared-element open: the sheet grows out of the tile.
    const scrim = el.querySelector('.pr-d-scrim');
    const info = el.querySelector('.pr-d-info');
    const r = prTileRect(tile);
    if (prReducedMotion() || !sheet.animate) {
        sheet.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
        return;
    }
    scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    if (r) {
        sheet.animate([{ clipPath: prInsetFor(r, 16) }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: 560, easing: PR_SPRING });
        if (content.media) {
            const m = pane.getBoundingClientRect();
            if (m.width && m.height) {
                const s = Math.max(r.width / m.width, r.height / m.height);
                const dx = (r.left + r.width / 2) - (m.left + m.width / 2);
                const dy = (r.top + r.height / 2) - (m.top + m.height / 2);
                pane.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: 'none' }], { duration: 560, easing: PR_SPRING });
            }
        }
        info.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 90, easing: PR_EASE_OUT, fill: 'backwards' });
    } else {
        sheet.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: PR_SPRING });
    }
}

function prRequestClose() {
    if (!prDetail.open) return;
    if (prDetail.pushed) { history.back(); return; }  // popstate closes it
    prCloseDetail();
}

function prCloseDetail(fromDragY = 0) {
    const el = prDetail.el;
    if (!el || !prDetail.open || el.dataset.closing) return;
    el.dataset.closing = '1';
    const sheet = el.querySelector('.pr-d-sheet');
    const scrim = el.querySelector('.pr-d-scrim');
    const pane = el.querySelector('.pr-d-media');
    const info = el.querySelector('.pr-d-info');
    prPauseAll(el);
    const tile = (typeof prDetail.getTile === 'function' && prDetail.getTile()) || prDetail.tile;
    if (tile && !prTileRect(tile) && tile.isConnected && !prReducedMotion()) {
        tile.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    const r = prTileRect(tile);
    const finish = () => {
        el.hidden = true;
        delete el.dataset.closing;
        sheet.style.transform = '';
        scrim.style.opacity = '';
        sheet.getAnimations().forEach(a => a.cancel());
        pane.getAnimations().forEach(a => a.cancel());
        info.getAnimations().forEach(a => a.cancel());
        scrim.getAnimations().forEach(a => a.cancel());
        el.querySelector('.pr-d-stage').innerHTML = '';
        el.querySelector('.pr-d-info-inner').innerHTML = '';
        document.documentElement.classList.remove('pr-detail-open');
        prSetInert(false);
        prDetail.open = false;
        prDetail.onSlide = null;
        const btn = tile && (tile.matches('button') ? tile : tile.querySelector('.pr-tile-btn'));
        if (btn) btn.focus({ preventScroll: true });
    };
    if (prReducedMotion() || !sheet.animate) {
        const a = sheet.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
        if (a) a.onfinish = finish; else finish();
        return;
    }
    const startT = fromDragY ? `translateY(${fromDragY}px)` : 'none';
    scrim.animate([{ opacity: getComputedStyle(scrim).opacity }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' });
    let anim;
    if (r) {
        info.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
        if (!pane.hidden) {
            const m = pane.getBoundingClientRect();
            const s = Math.max(r.width / m.width, r.height / m.height);
            const dx = (r.left + r.width / 2) - (m.left + m.width / 2);
            const dy = (r.top + r.height / 2) - (m.top + m.height / 2 - fromDragY);
            pane.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: 420, easing: PR_SPRING, fill: 'forwards' });
        }
        anim = sheet.animate([
            { transform: startT, clipPath: `inset(0px 0px 0px 0px round ${fromDragY ? 24 : 0}px)` },
            { transform: 'none', clipPath: prInsetFor(r, 14) }
        ], { duration: 420, easing: PR_SPRING, fill: 'forwards' });
    } else {
        anim = sheet.animate([{ transform: startT, opacity: 1 }, { transform: `${fromDragY ? `translateY(${fromDragY + 80}px)` : 'scale(.92)'}`, opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    }
    anim.onfinish = finish;
    anim.oncancel = finish;
}

// Swipe down to close (from the top of the sheet, or anywhere on the media pane).
function prInitSwipeClose(el) {
    const sheet = el.querySelector('.pr-d-sheet');
    const body = el.querySelector('.pr-d-body');
    const info = el.querySelector('.pr-d-info');
    const scrim = el.querySelector('.pr-d-scrim');
    let g = null;
    sheet.addEventListener('touchstart', e => {
        if (!prDetail.open || e.touches.length !== 1) return;
        const t = e.touches[0];
        const target = e.target;
        if (target.closest('.themed-scrubber, input, .audio-markers, .persp-pills, .video-audio-bar')) return;
        const v = target.closest('video');
        if (v) { const vr = v.getBoundingClientRect(); if (t.clientY > vr.bottom - 64) return; }
        const inMedia = Boolean(target.closest('.pr-d-media'));
        const sideBySide = getComputedStyle(body).overflowY !== 'auto';
        const atTop = sideBySide ? (inMedia || info.scrollTop <= 0) : body.scrollTop <= 0;
        if (!atTop) return;
        g = { x: t.clientX, y: t.clientY, t: performance.now(), on: false, dy: 0 };
    }, { passive: true });
    sheet.addEventListener('touchmove', e => {
        if (!g) return;
        const t = e.touches[0];
        const dx = t.clientX - g.x, dy = t.clientY - g.y;
        if (!g.on) {
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { g = null; return; }
            if (dy > 10 && dy > Math.abs(dx) * 1.2) g.on = true;
            else if (dy < -6) { g = null; return; }
            else return;
        }
        e.preventDefault();
        g.dy = Math.max(0, dy);
        sheet.style.transform = `translateY(${g.dy}px)`;
        sheet.style.borderRadius = `${Math.min(28, g.dy / 4)}px`;
        scrim.style.opacity = String(Math.max(0.15, 1 - g.dy / 500));
    }, { passive: false });
    const end = () => {
        if (!g) return;
        const st = g; g = null;
        if (!st.on) return;
        const vel = st.dy / Math.max(1, performance.now() - st.t);
        if (st.dy > 110 || vel > 0.6) {
            sheet.style.borderRadius = '';
            if (prDetail.pushed) {
                prDetail.pushed = false;
                prCloseDetail(st.dy);
                history.back();
            } else prCloseDetail(st.dy);
        } else {
            const from = sheet.style.transform;
            sheet.style.transform = '';
            sheet.style.borderRadius = '';
            scrim.style.opacity = '';
            if (sheet.animate) sheet.animate([{ transform: from }, { transform: 'none' }], { duration: 380, easing: PR_SPRING });
        }
    };
    sheet.addEventListener('touchend', end, { passive: true });
    sheet.addEventListener('touchcancel', end, { passive: true });
}


// Café Negril-style shows: one segmented control drives both the clip and the recording.
function prBindMergedAudio(root) {
    const sw = root.querySelector('.pr-audio-switch');
    if (!sw) return;
    const card = root.querySelector('.pr-d-info .audio-card');
    const stageVid = root.querySelector('.pr-d-stage video');
    sw.addEventListener('click', e => {
        const seg = e.target.closest('.pr-seg-btn');
        if (seg) {
            sw.querySelectorAll('.pr-seg-btn').forEach(b => { const on = b === seg; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
            const pb = card && card.querySelector(`.persp-pill[data-persp="${(window.CSS && CSS.escape) ? CSS.escape(seg.dataset.segId) : seg.dataset.segId}"]`);
            if (pb && pb.getAttribute('aria-pressed') !== 'true') pb.click();
            return;
        }
        const tg = e.target.closest('.pr-sync-proxy');
        if (tg && card) {
            const real = card.querySelector('.persp-video-toggle');
            if (!real) return;
            real.click();
            tg.setAttribute('aria-pressed', real.getAttribute('aria-pressed') || 'false');
            const wrap = card.querySelector('.audio-sync-video-wrap');
            if (wrap && !wrap.hidden) wrap.scrollIntoView({ block: 'nearest', behavior: prReducedMotion() ? 'auto' : 'smooth' });
        }
    });
    // If the player switches perspective on its own (e.g. a cue before the stream joins), follow it.
    if (card && 'MutationObserver' in window) {
        new MutationObserver(() => {
            const on = card.querySelector('.persp-pill[aria-pressed="true"]');
            const seg = on && sw.querySelector(`.pr-seg-btn[data-seg-id="${on.dataset.persp}"]`);
            if (seg && seg.getAttribute('aria-pressed') !== 'true') seg.click();
        }).observe(card, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    }
    // Playing the recording pauses the clip (and vice versa via initSyncedVideoBox).
    const aud = card && card.querySelector('audio.audio-player-element');
    if (aud && stageVid) aud.addEventListener('play', () => { if (!stageVid.paused) stageVid.pause(); });
}

// Long notes collapse to three lines with a More toggle.
function prClampNotes(root) {
    root.querySelectorAll('.pr-d-note, .tl-note, .pr-clampable').forEach(n => {
        if (n.dataset.clamp || (n.textContent || '').trim().length < 170) return;
        n.dataset.clamp = '1';
        n.classList.add('pr-clamp');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pr-more';
        b.setAttribute('aria-expanded', 'false');
        b.innerHTML = `<span>More</span>${prIcon('chev')}`;
        b.addEventListener('click', () => {
            const open = !n.classList.contains('is-open');
            n.classList.toggle('is-open', open);
            b.setAttribute('aria-expanded', String(open));
            b.querySelector('span').textContent = open ? 'Less' : 'More';
        });
        n.after(b);
    });
}

// ─── Latest from John Polar (home + archive) ────────────────────────────────
function prItemImage(it) {
    if (it.clip && it.clip.poster) return it.clip.poster;
    if (it.video) return it.poster || `https://i.ytimg.com/vi/${encodeURIComponent(it.video)}/hqdefault.jpg`;
    if (it.pics && it.pics.length) return it.pics[0].thumb || it.pics[0].src;
    return '';
}
function prDateShort(iso, withYear = false) {
    const d = parseDate(iso);
    return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}${withYear ? `, ${d.getFullYear()}` : ''}` : '';
}
function renderLatest(data) {
    const host = document.getElementById('pr-latest');
    if (!host) return;
    const compact = host.dataset.variant === 'compact';
    const items = timelineItems(data).filter(it => it.date).sort((a, b) => b.date.localeCompare(a.date));
    const cands = [
        [items.find(it => it.kind === 'video' || it.video || it.clip), 'Latest video'],
        [items.find(it => it.kind === 'show'), 'Latest show'],
        [items.find(it => it.audioItem), 'Latest recording'],
    ].filter(x => x[0]).sort((a, b) => b[0].date.localeCompare(a[0].date));
    const picks = [];
    cands.forEach(([it, label]) => { if (!picks.some(p => p.it === it)) picks.push({ it, label }); });
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const next = (data.shows || []).filter(s => s.date && parseDate(s.date) >= today).sort((a, b) => a.date.localeCompare(b.date))[0];

    const card = ({ it, label }, i) => {
        const img = prItemImage(it);
        const hasVideo = Boolean(it.video || it.clip);
        const lead = i === 0 && !compact;
        return `
        <button type="button" class="pr-lt-card pr-k-${it.kind}${lead ? ' is-lead' : ''}" data-lt="${i}" aria-label="${esc(`${label}: ${it.title}, ${prDateShort(it.date, true)}`)}">
            <span class="pr-lt-media${img ? '' : ' is-wave'}">${img
                ? `<img src="${esc(img)}" alt="" ${lead ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.classList.add('pr-img-failed')">`
                : '<span class="pr-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>'}
                ${hasVideo ? `<span class="pr-lt-play" aria-hidden="true">${prIcon('video')}</span>` : (it.audioItem ? `<span class="pr-lt-play is-audio" aria-hidden="true">${prIcon('audio')}</span>` : '')}
            </span>
            <span class="pr-lt-text">
                <span class="pr-lt-kicker">${esc(compact ? label.replace(/^Latest /, '') : label)} · ${esc(prDateShort(it.date))}</span>
                <span class="pr-lt-title">${esc(it.title)}</span>
                ${it.meta ? `<span class="pr-lt-meta">${esc(it.meta)}</span>` : ''}
            </span>
        </button>`;
    };
    host.innerHTML = `
        <div class="pr-latest${compact ? ' is-compact' : ''}" data-reveal>
            <div class="pr-lt-head">
                <h2 class="pr-lt-eyebrow">${prIcon('spark')} Latest from John Polar</h2>
                ${compact ? '' : '<a class="pr-lt-all" href="archive.html">Archive ' + prIcon('next') + '</a>'}
            </div>
            <div class="pr-lt-grid">${picks.map(card).join('')}</div>
            ${next ? `<a class="pr-lt-next" href="${esc(next.link || 'index.html#catch-us-live')}">
                <span class="pr-lt-next-ic">${prIcon('event')}</span>
                <span class="pr-lt-next-tx"><b>Next show · ${esc(prDateShort(next.date, true))}</b><span>${esc(next.title)} · ${esc(next.venue || '')}</span></span>
            </a>` : ''}
            <div class="pr-lt-actions">
                <a class="pr-btn pr-btn-filled" href="john.html#live-archives">${prIcon('audio')}<span>Listen</span></a>
                <a class="pr-btn pr-btn-tonal" href="https://youtube.com/@thejohnpolar" target="_blank" rel="noopener noreferrer">${prIcon('youtube')}<span>Watch</span></a>
                <a class="pr-btn pr-btn-tonal" href="epk.html" aria-label="Booking and press kit">${prIcon('mail')}<span>Book</span></a>
            </div>
        </div>`;
    host.addEventListener('click', e => {
        const c = e.target.closest('.pr-lt-card');
        if (!c) return;
        const pick = picks[Number(c.dataset.lt)];
        if (pick) prOpenDetail(c, archiveDetail(pick.it));
    });
}

// ─── Ripple + press feedback on every button in the system ──────────────────
document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.pr-seg-btn, .pr-seg-toggle, .pr-btn, .tl-action, .ig-load, .pr-tool, .pr-chip, .marker-pill, .pr-lt-card, .pr-more, .tl-full-video a, .setlist-filter-btn, .pr-tlv-yr');
    if (!b || prReducedMotion() || !b.animate) return;
    const r = b.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const wrap = document.createElement('span');
    wrap.className = 'pr-ripple-wrap';
    const dot = document.createElement('span');
    dot.className = 'pr-ripple';
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    wrap.appendChild(dot);
    b.appendChild(wrap);
    dot.animate([{ transform: 'scale(0)', opacity: 0.3 }, { transform: 'scale(1)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => wrap.remove();
}, { passive: true });

// Filter bar (shared): one compact row of M3 filter chips + icon tools.
function prChipHtml(key, label, count, pressed, icon) {
    return `<button type="button" class="pr-chip" data-filter="${esc(key)}" aria-pressed="${pressed}">${prIcon('check', 'pr-chip-check')}${prIcon(icon, 'pr-chip-icon')}<span class="pr-chip-label">${esc(label)}</span>${count !== '' ? `<span class="pr-chip-count">${count}</span>` : ''}</button>`;
}
function prCenterChip(btn) {
    const row = btn.closest('.pr-chip-row');
    if (row && row.scrollWidth > row.clientWidth) {
        row.scrollTo({ left: btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2, behavior: prReducedMotion() ? 'auto' : 'smooth' });
    }
}

// ─── Scroll reveal ───────────────────────────────────────────────────────────
let revealObserver;
function observeReveals() {
    const items = document.querySelectorAll('[data-reveal]:not(.in)');
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        items.forEach(el => el.classList.add('in'));
        return;
    }
    revealObserver ??= new IntersectionObserver(entries => {
        entries.filter(e => e.isIntersecting).forEach((e, i) => {
            e.target.style.transitionDelay = `${Math.min(i, 6) * 70}ms`;
            e.target.classList.add('in');
            revealObserver.unobserve(e.target);
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(el => revealObserver.observe(el));
}

// ─── Boot ────────────────────────────────────────────────────────────────────
async function loadData() {
    try {
        const res  = await fetch('database.json', { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        renderShows(data.shows);
        renderQuotes(data.quotes);
        renderVideos(data.videos);
        renderAudio(data.audio);
        renderMedia(data.media);
        renderTimeline(data);
        renderLatest(data);
        setupLightbox();
    } catch (e) {
        console.warn('Could not load data:', e);
    }
    observeReveals();
    if (location.hash) {
        try {
            const id = decodeURIComponent(location.hash.slice(1));
            if (id) {
                const target = document.getElementById(id);
                if (target) {
                    setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
                }
            }
        } catch (_) {}
    }
}

// ─── Header height → CSS var, so sticky filter chips sit right under it ─────
(function trackHeaderHeight() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const nav = header.querySelector('.site-nav');
    const fit = () => {
        if (!nav) return;
        header.classList.remove('is-tight');
        if (nav.scrollWidth > nav.clientWidth + 1) header.classList.add('is-tight');
    };
    fit();
    window.addEventListener('resize', fit, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    const set = () => document.documentElement.style.setProperty('--header-h', `${Math.round(header.getBoundingClientRect().height)}px`);
    set();
    if ('ResizeObserver' in window) new ResizeObserver(set).observe(header);
    else window.addEventListener('resize', set, { passive: true });
})();

// ─── Sticky header state on scroll ──────────────────────────────────────────
window.addEventListener('scroll', () => {
    const header = document.querySelector('.site-header');
    if (header) {
        header.classList.toggle('is-scrolled', window.scrollY > 20);
    }
}, { passive: true });

// ─── Easter egg trigger: key sequence 'polar', '~', or 5 taps on the hat ────
(function setupEasterEggTrigger() {
    let keyBuffer = '';
    window.addEventListener('keydown', e => {
        if (e.target && /input|textarea/i.test(e.target.tagName)) return;
        if (e.key === '`' || e.key === '~') {
            window.location.href = 'easteregg.html';
            return;
        }
        keyBuffer = (keyBuffer + e.key.toLowerCase()).slice(-5);
        if (keyBuffer === 'polar') {
            window.location.href = 'easteregg.html';
        }
    });

    let hatClicks = 0;
    let hatTimer = null;
    document.addEventListener('click', e => {
        const hatTarget = e.target.closest('.logo-hat, .logo img, .footer-logo img, .vault-pill, .node-pill');
        if (hatTarget) {
            e.preventDefault();
            e.stopPropagation();
            hatClicks++;

            // Visual feedback: playful tilt
            const img = hatTarget.querySelector('img') || hatTarget;
            const tilt = (hatClicks % 2 === 0 ? 1 : -1) * Math.min(22, 8 + hatClicks * 3);
            img.style.transform = `rotate(${tilt}deg) scale(1.15)`;
            setTimeout(() => { img.style.transform = ''; }, 220);

            clearTimeout(hatTimer);
            if (hatClicks >= 5 || hatTarget.classList.contains('node-pill')) {
                hatClicks = 0;
                window.location.href = 'easteregg.html';
            } else {
                hatTimer = setTimeout(() => { hatClicks = 0; }, 2200);
            }
        }
    }, true);
})();

document.documentElement.classList.add('js');
document.addEventListener('DOMContentLoaded', () => {
    observeReveals();
    document.querySelectorAll('figure.video').forEach(initSyncedVideoBox);
    loadData();
});

if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    });
}
