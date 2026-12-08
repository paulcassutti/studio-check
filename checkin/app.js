/* Pro Check-In phone UI. Talks to Apps Script when google.script.run exists.
   With no server (GitHub Pages demo, or a laptop), it runs on sample data. */
(function () {
  var L = CheckinLogic;
  var HAS_SERVER = typeof google !== 'undefined' && google.script && google.script.run;
  var DRAFT_KEY = 'image-pro-checkin-draft-v1';
  var UPDATE_DRAFT_KEY = 'image-pro-checkin-update-draft-v1';

  var state = {
    screen: 'home',
    home: null,
    directory: null,
    directoryLocation: '',
    form: null,
    photos: [],
    video: null,
    ownerSig: '',
    proSig: '',
    folder: null,
    toast: '',
    dialog: null,
    pendingCard: null,
    errors: [],
    submitting: false,
    result: null,
    cameraItem: '',
    stream: null,
    loading: false
  };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function today() {
    return L.todayIso(new Date());
  }

  function demoRoster() {
    return {
      JAX: [
        { column: 1, studio: '101 (Double)', name: 'Albert Example', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 2, studio: '104', name: 'Joey Nin', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 3, studio: '104A', name: 'Mirabela Coats', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 4, studio: '118', name: 'Plain Studio', rented: '1', pdfUrl: 'demo-pdf', folderUrl: 'demo-folder' }
      ],
      STJ: [
        { column: 1, studio: '102 (Double)', name: 'Katy Eason', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 2, studio: '104', name: 'Ann Piety', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 3, studio: '114', name: 'Lynn Madden', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 4, studio: '115', name: 'Lynn Madden', rented: '1', pdfUrl: '', folderUrl: '' },
        { column: 5, studio: '108', name: 'Sam Rivera', rented: '1', pdfUrl: 'demo-pdf', folderUrl: 'demo-folder', dealId: 'D-done', contactId: 'C-done' }
      ]
    };
  }

  function demoUpcoming() {
    var soon = L.addDaysIso(today(), 1);
    var events = [{
      dealId: 'D-mira',
      contactId: 'C-mira',
      name: 'Mirabela Coats',
      firstName: 'Mirabela',
      lastName: 'Coats',
      location: 'JAX',
      studio: '104',
      start: soon,
      eventId: 'E-mira'
    }];
    var tenants = [
      {
        dealId: 'D-mira',
        contactId: 'C-mira',
        name: 'Mirabela Coats',
        location: 'JAX',
        studio: '104'
      },
      {
        dealId: 'D-katy',
        contactId: 'C-katy',
        name: 'Katy Eason',
        firstName: 'Katy',
        lastName: 'Eason',
        location: 'STJ',
        studio: '102'
      },
      {
        dealId: 'D-done',
        contactId: 'C-done',
        name: 'Sam Rivera',
        location: 'STJ',
        studio: '108'
      }
    ];
    return L.dedupeUpcoming(events, tenants, ['D-done']);
  }

  function demoCall(name, payload) {
    payload = payload || {};
    if (name === 'getHome') {
      return { ok: true, zohoConnected: false, upcoming: demoUpcoming(), notice: '', demo: true };
    }
    if (name === 'getDirectory') {
      var rows = L.directoryRows(demoRoster()[payload.location] || []);
      rows.forEach(function (row) {
        row.checkedIn = !!(row.pdfUrl || row.folderUrl);
      });
      return { ok: true, location: payload.location, rows: rows, demo: true };
    }
    if (name === 'ensureFolder') {
      return {
        ok: true,
        folderId: 'demo-folder',
        folderUrl: '',
        folderName: L.folderName(payload.location, payload.studio, payload.proName),
        demo: true
      };
    }
    if (name === 'uploadFile') {
      return { ok: true, fileId: 'demo-' + uid(), url: '', demo: true };
    }
    if (name === 'captionPhoto') {
      var item = L.itemById(payload.itemId);
      var choice = payload.choice;
      var caption = choice === 'issues'
        ? '2-inch scratch on lower left of cabinet door'
        : 'No visible damage.';
      if (payload.fail) caption = '';
      return { ok: true, caption: caption, item: item ? item.title : '', demo: true };
    }
    if (name === 'submitUpdate') {
      var update = payload.update || {};
      var described = L.describeUpdate(update);
      var matchU = L.findTrackerColumn(demoRoster()[update.location] || [], update.name, update.studio);
      var trackerU = matchU.ok
        ? { ok: true, name: matchU.column.name, studio: String(matchU.column.studio), demo: true }
        : { ok: false, warning: 'No tracker column matches this name and studio. Nothing was written.' };
      return {
        ok: true,
        demo: true,
        kind: 'update',
        pdfUrl: '',
        folderUrl: '',
        folderName: L.folderName(update.location, update.studio, update.name),
        pdfName: L.pdfFileName(update.name, update.studio),
        priorName: L.priorPdfName(L.pdfFileName(update.name, update.studio), update.date, []),
        noteTitle: L.updateNoteTitle(update.date),
        heading: described.heading,
        tracker: trackerU,
        zoho: { ok: false, connected: false, notice: 'Zoho not connected' }
      };
    }
    if (name === 'submitCheckin') {
      var form = payload.form;
      var match = L.findTrackerColumn(demoRoster()[form.location] || [], L.displayName(form), form.studio);
      var tracker = match.ok
        ? { ok: true, name: match.column.name, studio: String(match.column.studio), demo: true }
        : {
          ok: false,
          warning: match.reason === 'ambiguous'
            ? 'More than one tracker column matches this name and studio. Nothing was written.'
            : 'No tracker column matches this name and studio. Nothing was written.'
        };
      return {
        ok: true,
        demo: true,
        pdfUrl: '',
        folderUrl: '',
        folderName: L.folderName(form.location, form.studio, L.displayName(form)),
        pdfName: L.pdfFileName(L.displayName(form), form.studio),
        tracker: tracker,
        zoho: { ok: false, connected: false, notice: 'Zoho not connected' }
      };
    }
    return { ok: false, error: 'Unknown request' };
  }

  function call(name, payload, cb) {
    if (!HAS_SERVER) {
      var wait = name === 'captionPhoto' ? 650 : name === 'uploadFile' ? 450 : 20;
      setTimeout(function () {
        try { cb(null, demoCall(name, payload)); }
        catch (err) { cb(err); }
      }, wait);
      return;
    }
    google.script.run
      .withSuccessHandler(function (res) { cb(null, res || { ok: false }); })
      .withFailureHandler(function (err) { cb(err || new Error('Request failed')); })
      [name](payload || {});
  }

  function callRetry(name, payload, tries, onTry, cb) {
    onTry(tries);
    call(name, payload, function (err, res) {
      var failed = err || !res || res.ok === false;
      if (!failed) { cb(null, res); return; }
      if (tries <= 1) {
        cb(err || new Error((res && (res.error || res.notice)) || 'Failed'));
        return;
      }
      setTimeout(function () {
        callRetry(name, payload, tries - 1, onTry, cb);
      }, 900);
    });
  }

  function idb(cb) {
    if (!window.indexedDB) { cb(new Error('no idb')); return; }
    var req = indexedDB.open('image-pro-checkin', 1);
    req.onupgradeneeded = function () { req.result.createObjectStore('blobs'); };
    req.onsuccess = function () { cb(null, req.result); };
    req.onerror = function () { cb(req.error || new Error('idb')); };
  }

  function idbPut(id, blob) {
    idb(function (err, db) {
      if (err) return;
      var tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').put(blob, id);
    });
  }

  function idbDel(id) {
    idb(function (err, db) {
      if (err) return;
      var tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').delete(id);
    });
  }

  function restoreBlobs(done) {
    var pending = state.photos.filter(function (p) { return !p.url; });
    if (!pending.length) { if (done) done(); return; }
    idb(function (err, db) {
      if (err) { if (done) done(); return; }
      var left = pending.length;
      pending.forEach(function (photo) {
        var req = db.transaction('blobs').objectStore('blobs').get(photo.id);
        req.onsuccess = function () {
          if (req.result) photo.url = URL.createObjectURL(req.result);
          left--;
          if (!left && done) done();
        };
        req.onerror = function () {
          left--;
          if (!left && done) done();
        };
      });
    });
  }

  function saveDraft() {
    if (state.screen === 'update' || state.cameraFrom === 'update') {
      saveUpdateDraft();
      return;
    }
    if (!state.form) {
      try { localStorage.removeItem(DRAFT_KEY); } catch (err) {}
      return;
    }
    var meta = {
      screen: state.screen === 'camera' ? 'form' : state.screen,
      form: state.form,
      photos: state.photos.map(function (p) {
        return {
          id: p.id,
          itemId: p.itemId,
          caption: p.caption,
          captionStatus: p.captionStatus,
          status: p.status,
          fileId: p.fileId || '',
          name: p.name,
          error: p.error || '',
          triesLabel: p.triesLabel || ''
        };
      }),
      video: state.video ? {
        name: state.video.name,
        fileId: state.video.fileId || '',
        status: state.video.status,
        error: state.video.error || ''
      } : null,
      ownerSig: state.ownerSig,
      proSig: state.proSig,
      folder: state.folder
    };
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(meta)); } catch (err) {}
  }

  function loadDraft() {
    var raw;
    try { raw = localStorage.getItem(DRAFT_KEY); } catch (err) { return; }
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      if (!data.form) return;
      state.form = data.form;
      if (!state.form.items) state.form.items = {};
      L.ITEMS.forEach(function (item) {
        if (!state.form.items[item.id]) state.form.items[item.id] = { choice: '', details: '', detailsEdited: false };
      });
      state.photos = data.photos || [];
      state.video = data.video || null;
      state.ownerSig = data.ownerSig || '';
      state.proSig = data.proSig || '';
      state.folder = data.folder || null;
      var screen = data.screen || 'form';
      if (screen === 'done' || screen === 'preview' || screen === 'camera') screen = 'form';
      state.screen = screen;
    } catch (err) {}
  }

  function clearDraft() {
    state.form = null;
    state.photos = [];
    state.video = null;
    state.ownerSig = '';
    state.proSig = '';
    state.folder = null;
    state.result = null;
    state.errors = [];
    saveDraft();
  }

  function dirty() {
    if (!state.form) return false;
    if (state.photos.length || state.ownerSig || state.proSig || state.form.notes) return true;
    return L.answeredCount(state.form.items) > 0;
  }

  function captureFocus() {
    var el = document.activeElement;
    if (!el || !el.id || el === document.body) return null;
    return { id: el.id, start: el.selectionStart, end: el.selectionEnd };
  }

  function restoreFocus(saved) {
    if (!saved) return;
    var el = document.getElementById(saved.id);
    if (!el) return;
    el.focus();
    if (typeof saved.start === 'number' && el.setSelectionRange) {
      try { el.setSelectionRange(saved.start, saved.end); } catch (err) {}
    }
  }

  function render(opts) {
    opts = opts || {};
    var focus = captureFocus();
    var y = window.scrollY;
    document.getElementById('app').innerHTML = shell() + dialogHtml();
    bindSignatures();
    if (state.screen === 'camera') startCamera();
    if (opts.scrollTo) {
      var target = document.querySelector(opts.scrollTo);
      if (target && target.scrollIntoView) target.scrollIntoView({ block: 'start' });
    } else if (opts.top) {
      window.scrollTo(0, 0);
    } else {
      window.scrollTo(0, y);
      restoreFocus(focus);
    }
  }

  function shell() {
    if (state.screen === 'camera') return cameraHtml();
    var body;
    if (state.screen === 'form') body = formHtml();
    else if (state.screen === 'update') body = updateHtml();
    else if (state.screen === 'directory') body = directoryHtml();
    else if (state.screen === 'preview') body = previewHtml();
    else if (state.screen === 'done') body = doneHtml();
    else body = homeHtml();
    return '<div class="app">' + body + '</div>';
  }

  function bannerHtml() {
    if (!HAS_SERVER) {
      return '<div class="banner">Demo mode. The checklist works on this phone. Drive, Zoho, and Gemini are simulated.</div>';
    }
    if (state.home && state.home.zohoConnected === false) {
      return '<div class="banner warn"><strong>Zoho not connected.</strong> Move-ins will not load. You can still start a check-in and save it to Drive.</div>';
    }
    if (state.home && state.home.notice) {
      return '<div class="banner warn">' + esc(state.home.notice) + '</div>';
    }
    return '';
  }

  function homeHtml() {
    var upcoming = (state.home && state.home.upcoming) || [];
    var cards = upcoming.map(function (card) {
      var studio = card.studio ? 'Studio ' + card.studio : 'Studio number not in Zoho yet';
      var loc = card.location || 'Location?';
      return '<button type="button" class="tap" data-action="open-card" data-id="' + esc(card.id) + '">' +
        '<span class="card-name">' + esc(card.name || 'New Pro') + '</span>' +
        '<span class="card-meta">' + esc(studio + ' · ' + loc) + '</span>' +
        '<span class="card-source">' + esc(card.label || L.cardLabel(card)) + '</span>' +
        '</button>';
    }).join('');
    var list;
    if (!state.home) {
      list = '<p class="lede">Loading move-ins…</p>';
    } else if (!upcoming.length) {
      list = '<div class="empty"><p>No move-ins coming up.</p>' +
        '<p class="lede">When a Move In Day is on the calendar, or a deal moves to Tenant, it shows up here.</p>' +
        '<button type="button" class="btn secondary block manual" data-action="manual">Start one manually</button></div>';
    } else {
      list = cards + '<button type="button" class="btn secondary block manual" data-action="manual">Start one manually</button>';
    }
    var resume = '';
    if (state.form && state.screen === 'home' && dirty()) {
      resume = '<div class="banner"><strong>Unfinished check-in</strong> for ' + esc(L.displayName(state.form) || 'a Pro') +
        '. <button type="button" class="linkish" data-action="resume">Continue</button> ' +
        '<button type="button" class="linkish" data-action="discard">Discard</button></div>';
    }
    return '<p class="wordmark"><span>IMAGE</span> Studios</p>' +
      '<h1>Pro Check-In</h1>' +
      '<p class="lede">Walk the studio and mark the condition checklist.</p>' +
      bannerHtml() + resume +
      '<p class="section-label">Upcoming</p>' + list +
      '<p class="section-label">Completed Suite Check-In Forms</p>' +
      '<div class="loc-row">' +
      '<button type="button" class="loc" data-action="directory" data-location="JAX">JAX</button>' +
      '<button type="button" class="loc" data-action="directory" data-location="STJ">STJ</button>' +
      '</div>';
  }

  function formHtml() {
    var form = state.form;
    var n = L.answeredCount(form.items);
    var pct = Math.round((n / L.ITEMS.length) * 100);
    var who = L.displayName(form) || 'New check-in';
    var meta = (form.location || 'Set location') + (form.studio ? ' · Studio ' + form.studio : '');
    var locButtons = ['JAX', 'STJ'].map(function (code) {
      return '<button type="button" class="loc' + (form.location === code ? ' on' : '') + '" data-action="set-location" data-location="' + code + '">' + code + '</button>';
    }).join('');
    var items = L.ITEMS.map(function (item) { return itemHtml(item); }).join('');
    var errors = state.errors.length
      ? '<div class="errors">' + state.errors.map(function (e) { return '<p>' + esc(e) + '</p>'; }).join('') + '</div>'
      : '';
    return '<div class="sticky noprint">' +
      '<div class="sticky-top"><button type="button" class="back" data-action="home">Home</button>' +
      '<div class="who"><strong>' + esc(who) + '</strong><span>' + esc(meta) + '</span></div></div>' +
      '<div class="progress" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
      '<p class="progress-label">' + n + ' of ' + L.ITEMS.length + '</p></div>' +
      (form.sourceLabel ? '<p class="card-source">' + esc(form.sourceLabel) + '</p>' : '') +
      '<div class="field"><span class="details-label">Location</span><div class="loc-row">' + locButtons + '</div></div>' +
      '<div class="field"><label for="studio">Studio Number</label>' +
      '<input id="studio" class="studio-input" type="text" inputmode="text" autocomplete="off" value="' + esc(form.studio) + '" placeholder="104A"></div>' +
      '<div class="field"><label for="proName">IMAGE Pro Name</label>' +
      '<input id="proName" type="text" autocomplete="name" value="' + esc(form.proName) + '"></div>' +
      '<div class="field"><label for="moveDate">Move in Date</label>' +
      '<input id="moveDate" type="date" value="' + esc(form.moveInDate) + '"></div>' +
      items +
      '<div class="field"><label for="notes">Notes</label>' +
      '<textarea id="notes">' + esc(form.notes) + '</textarea></div>' +
      generalHtml() +
      videoHtml() +
      equipmentHtml(form) +
      signatureBlock('owner', 'IMAGE Owner', 'ownerFirst', 'ownerLast', form.ownerFirst, form.ownerLast, state.ownerSig) +
      signatureBlock('pro', 'IMAGE Pro', 'proFirst', 'proLast', form.proFirst, form.proLast, state.proSig) +
      errors +
      '<button type="button" class="btn block" data-action="submit"' + (state.submitting ? ' disabled' : '') + '>' +
      (state.submitting ? 'Submitting…' : 'Submit check-in') + '</button>' +
      '<button type="button" class="btn ghost block" data-action="preview">Preview PDF</button>' +
      '<button type="button" class="btn ghost block" data-action="discard">Discard this check-in</button>';
  }

  function itemHtml(item) {
    var row = state.form.items[item.id];
    var hot = row.choice === 'issues';
    var choices = [
      ['ok', 'No Issues'],
      ['issues', 'Issues'],
      ['na', 'N/A']
    ].map(function (pair) {
      var on = row.choice === pair[0] ? ' on' : '';
      return '<button type="button" class="choice ' + pair[0] + on + '" data-action="choice" data-item="' + item.id + '" data-choice="' + pair[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + pair[1] + '</button>';
    }).join('');
    var shots = state.photos.filter(function (p) { return p.itemId === item.id; }).map(shotHtml).join('');
    var takeLabel = hot ? 'Add photos of the issue' : 'Add photo';
    return '<section class="item" id="item-' + item.id + '">' +
      '<h2>' + esc(item.title) + '</h2>' +
      '<p class="desc">' + esc(item.detail) + '</p>' +
      '<div class="choices" role="group" aria-label="' + esc(item.title) + '">' + choices + '</div>' +
      '<div class="field" style="margin-top:12px"><label for="details-' + item.id + '">Details</label>' +
      '<textarea id="details-' + item.id + '" data-details="' + item.id + '">' + esc(row.details) + '</textarea>' +
      (row.detailsEdited ? '<button type="button" class="linkish" data-action="rollup" data-item="' + item.id + '">Use photo captions</button>' : '') +
      '</div>' +
      '<div class="photo-block' + (hot ? ' hot' : '') + '">' +
      '<button type="button" class="take" data-action="camera" data-item="' + item.id + '">' + takeLabel + '</button>' +
      (HAS_SERVER ? '' : '<button type="button" class="linkish" data-action="sample-photo" data-item="' + item.id + '">Sample photo</button>') +
      '<div class="shots">' + shots + '</div></div></section>';
  }

  function shotHtml(photo) {
    var img = photo.url
      ? '<img src="' + esc(photo.url) + '" alt="">'
      : '<div class="ph">Photo</div>';
    var statusClass = photo.status === 'saved' ? 'ok' : (photo.status === 'error' ? 'bad' : 'wait');
    var statusText = photo.status === 'saved'
      ? 'Saved'
      : photo.status === 'error'
        ? (photo.error || 'Couldn’t save')
        : (photo.triesLabel || 'Uploading…');
    var captionHint = photo.captionStatus === 'reading' ? 'Reading the photo…' : '';
    var retry = photo.status === 'error'
      ? '<button type="button" class="linkish" data-action="retry-photo" data-id="' + esc(photo.id) + '">Retry</button>'
      : '';
    return '<div class="shot">' + img + '<div class="pad">' +
      '<label class="details-label" for="cap-' + esc(photo.id) + '">Caption</label>' +
      '<textarea class="caption" id="cap-' + esc(photo.id) + '" data-caption="' + esc(photo.id) + '" rows="2" placeholder="' + esc(captionHint || 'Caption') + '">' + esc(photo.caption) + '</textarea>' +
      '<p class="status ' + statusClass + '">' + esc(statusText) + '</p>' +
      '<div class="row-actions">' + retry +
      '<button type="button" class="linkish" data-action="remove-photo" data-id="' + esc(photo.id) + '">Remove</button></div></div></div>';
  }

  function generalHtml() {
    var shots = state.photos.filter(function (p) { return p.itemId === 'general'; }).map(shotHtml).join('');
    return '<section class="item" id="item-general"><h2>Pics of Studio</h2>' +
      '<p class="desc">General photos of the suite. Item photos stay with each item.</p>' +
      '<button type="button" class="take" data-action="camera" data-item="general">Add photo</button>' +
      (HAS_SERVER ? '' : '<button type="button" class="linkish" data-action="sample-photo" data-item="general">Sample photo</button>') +
      '<div class="shots">' + shots + '</div></section>';
  }

  function videoHtml() {
    var video = state.video;
    var status = '';
    if (video) {
      var cls = video.status === 'saved' ? 'ok' : (video.status === 'error' ? 'bad' : 'wait');
      status = '<p class="status ' + cls + '">' + esc(video.name || 'Video') + ' · ' +
        esc(video.status === 'saved' ? 'Saved' : (video.error || video.status || 'Uploading…')) + '</p>';
    }
    return '<section class="item"><h2>Video of Studio</h2>' +
      '<p class="desc">Optional. A short clip is enough if the signal is weak.</p>' +
      '<button type="button" class="take" data-action="pick-video">Add video</button>' +
      '<input id="video-file" type="file" accept="video/*" capture="environment" hidden>' +
      status + '</section>';
  }

  function equipmentHtml(form) {
    L.ensureFormEquipment(form);
    var types = L.PRO_TYPES.map(function (type) {
      var on = form.proType === type.id ? ' on' : '';
      return '<button type="button" class="loc' + on + '" data-action="pro-type" data-type="' + type.id + '">' + esc(type.label) + '</button>';
    }).join('');
    var defaults = L.defaultEquipment(form.proType, form.location);
    var boxes = L.equipmentCatalog(form.location).map(function (item) {
      var on = !!(form.equipment && form.equipment[item.id]);
      var note = '';
      if (form.proType && defaults[item.id] && !on) {
        note = '<label class="details-label" for="equip-note-' + item.id + '">Why it is not staying</label>' +
          '<textarea id="equip-note-' + item.id + '" data-equip-note="' + item.id + '" placeholder="Mirror removed to storage at Pro\'s request">' +
          esc((form.equipmentNotes && form.equipmentNotes[item.id]) || '') + '</textarea>';
      }
      return '<button type="button" class="equip' + (on ? ' on' : '') + '" data-action="equip-toggle" data-item="' + item.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        (on ? '☑ ' : '☐ ') + esc(item.label) + '</button>' + note;
    }).join('');
    var others = (form.equipmentOther || []).map(function (row) {
      return '<div class="field"><label for="other-' + esc(row.id) + '">Other item</label>' +
        '<input id="other-' + esc(row.id) + '" data-equip-other="' + esc(row.id) + '" type="text" value="' + esc(row.label || '') + '">' +
        '<button type="button" class="linkish" data-action="remove-other" data-id="' + esc(row.id) + '">Remove</button></div>';
    }).join('');
    return '<section class="item" id="equipment"><h2>Equipment Provided with Suite</h2>' +
      '<p class="desc">Checked items stay with the studio. Space heater starts unchecked. Rolling cart is only at JAX.</p>' +
      '<div class="type-col">' + types + '</div>' +
      (form.proType ? '<div class="equip-list">' + boxes + '</div>' + others +
        '<button type="button" class="btn secondary block" data-action="add-other">Add other item</button>' : '') +
      '</section>';
  }

  function signatureBlock(key, title, firstId, lastId, first, last, dataUrl) {
    var hint = dataUrl ? ' hidden' : '';
    return '<section class="item sig-card"><h2>' + title + '</h2>' +
      '<div class="names"><div class="field"><label for="' + firstId + '">First Name</label>' +
      '<input id="' + firstId + '" type="text" value="' + esc(first) + '"></div>' +
      '<div class="field"><label for="' + lastId + '">Last Name</label>' +
      '<input id="' + lastId + '" type="text" value="' + esc(last) + '"></div></div>' +
      '<span class="details-label">' + title + ' Signature</span>' +
      '<div class="pad-wrap"><canvas data-sig="' + key + '"></canvas>' +
      '<div class="pad-hint"' + hint + '>Sign with a finger</div></div>' +
      '<button type="button" class="linkish" data-action="clear-sig" data-sig="' + key + '">Clear signature</button></section>';
  }

  function equipmentChangeHtml(update) {
    var changes = update.changes || [];
    function actionOf(id) {
      var found = '';
      changes.forEach(function (change) { if (change.itemId === id) found = change.action; });
      return found;
    }
    var rows = L.equipmentCatalog(update.location).map(function (item) {
      var action = actionOf(item.id);
      var change = null;
      changes.forEach(function (entry) { if (entry.itemId === item.id) change = entry; });
      var chips = [];
      if (action === 'removed') chips = L.REMOVED_REASONS;
      else if (action === 'issued') chips = item.id === 'heater' ? L.HEATER_REASONS : L.ISSUED_REASONS;
      var reason = change ? (change.reason || '') : '';
      var reasonHtml = action ? (
        '<div class="reason-box">' +
        '<div class="reason-chips">' + chips.map(function (chip) {
          var on = reason === chip ? ' on' : '';
          return '<button type="button" class="reason-chip' + on + '" data-action="equip-reason" data-item="' + item.id + '" data-reason="' + esc(chip) + '">' + esc(chip) + '</button>';
        }).join('') + '</div>' +
        '<label class="details-label" for="reason-' + item.id + '">Reason</label>' +
        '<textarea id="reason-' + item.id + '" data-change-reason="' + item.id + '">' + esc(reason) + '</textarea></div>'
      ) : '';
      return '<div id="change-' + item.id + '"><p class="change-name">' + esc(item.label) + '</p>' +
        '<div class="change-row">' +
        '<button type="button" class="choice ok' + (action === 'issued' ? ' on' : '') + '" data-action="equip-change" data-item="' + item.id + '" data-change="issued">Issued</button>' +
        '<button type="button" class="choice issues' + (action === 'removed' ? ' on' : '') + '" data-action="equip-change" data-item="' + item.id + '" data-change="removed">Removed / returned</button>' +
        '</div>' + reasonHtml + '</div>';
    }).join('');
    return '<p class="section-label">Equipment change</p>' +
      rows +
      '<div class="field"><label for="updateNote">Note</label>' +
      '<textarea id="updateNote">' + esc(update.note || '') + '</textarea></div>';
  }

  function updateHtml() {
    var update = state.update || {};
    var picks = L.updateItems().map(function (item) {
      var on = update.itemId === item.id ? ' on' : '';
      return '<button type="button" class="pick' + on + '" data-action="pick-item" data-item="' + esc(item.id) + '">' + esc(item.title) + '</button>';
    }).join('');
    var shots = state.photos.filter(function (p) { return p.itemId === 'update'; }).map(shotHtml).join('');
    var errors = state.errors.length
      ? '<div class="errors">' + state.errors.map(function (e) { return '<p>' + esc(e) + '</p>'; }).join('') + '</div>'
      : '';
    return '<div class="sticky noprint"><div class="sticky-top">' +
      '<button type="button" class="back" data-action="back-directory">Back</button>' +
      '<div class="who"><strong class="wrap">' + esc(update.name || 'Update') + '</strong><span>' +
      esc((update.location || '') + (update.studio ? ' · Studio ' + update.studio : '')) + '</span></div></div></div>' +
      '<p class="lede">This is added after the move-in. The original checklist is left as it was.</p>' +
      '<div class="type-col">' +
      '<button type="button" class="loc' + (update.kind !== 'equipment' ? ' on' : '') + '" data-action="update-kind" data-kind="condition">Condition</button>' +
      '<button type="button" class="loc' + (update.kind === 'equipment' ? ' on' : '') + '" data-action="update-kind" data-kind="equipment">Equipment change</button>' +
      '</div>' +
      '<div class="field"><label for="updateDate">Date</label>' +
      '<input id="updateDate" type="date" value="' + esc(update.date || '') + '"></div>' +
      (update.kind === 'equipment' ? equipmentChangeHtml(update) : (
      '<p class="section-label">Item</p>' + picks +
      '<section class="item" id="item-update"><h2>Photos</h2>' +
      '<p class="desc">Unlimited. Captions are editable.</p>' +
      '<button type="button" class="take" data-action="camera" data-item="update">Add photo</button>' +
      (HAS_SERVER ? '' : '<button type="button" class="linkish" data-action="sample-photo" data-item="update">Sample photo</button>') +
      '<div class="shots">' + shots + '</div></section>' +
      '<div class="field"><label for="updateNote">Note</label>' +
      '<textarea id="updateNote">' + esc(update.note || '') + '</textarea></div>' +
      '<button type="button" class="toggle-preset' + (update.imageCaused ? ' on' : '') + '" data-action="toggle-image" aria-pressed="' + (update.imageCaused ? 'true' : 'false') + '">' +
      esc(L.UPDATE_PRESET) + '</button>')) +
      signatureBlock('owner', 'IMAGE Owner', 'ownerFirst', 'ownerLast', 'Elizabeth', 'Cassutti', state.ownerSig) +
      '<p class="lede">Elizabeth’s signature is required. The Pro can sign too, on this phone.</p>' +
      signatureBlock('pro', 'IMAGE Pro', 'proFirst', 'proLast', L.splitName(update.name || '').first, L.splitName(update.name || '').last, state.proSig) +
      errors +
      '<button type="button" class="btn block" data-action="submit-update"' + (state.submitting ? ' disabled' : '') + '>' +
      (state.submitting ? 'Saving…' : 'Save update') + '</button>';
  }

  function directoryHtml() {
    var loc = state.directoryLocation;
    var rows = (state.directory && state.directory.rows) || [];
    var body;
    if (!state.directory) body = '<p class="lede">Loading…</p>';
    else if (!rows.length) body = '<div class="empty"><p>No current Pros on the ' + esc(loc) + ' tracker.</p></div>';
    else {
      body = rows.map(function (row) {
        var actions;
        if (row.pdfUrl || row.folderUrl) {
          actions = '<div class="dir-actions">' +
            (row.pdfUrl ? '<button type="button" class="chip" data-action="open-pdf" data-studio="' + esc(row.studio) + '" data-name="' + esc(row.name) + '">Checklist</button>' : '<span class="muted">No checklist PDF</span>') +
            (row.folderUrl ? '<button type="button" class="chip" data-action="open-folder" data-studio="' + esc(row.studio) + '" data-name="' + esc(row.name) + '">Photos</button>' : '') +
            '<button type="button" class="btn secondary block dir-update" data-action="add-update" data-studio="' + esc(row.studio) + '" data-name="' + esc(row.name) + '">Add update</button>' +
            '</div>';
        } else {
          actions = '<div class="dir-actions"><span class="muted">Not checked in yet</span>' +
            '<button type="button" class="chip" data-action="start-pro" data-studio="' + esc(row.studio) + '" data-name="' + esc(row.name) + '">Start check-in</button></div>';
        }
        return '<article class="card dir-row"><div class="dir-studio">' + esc(row.studio) + '</div>' +
          '<div class="dir-name">' + esc(row.name) + '</div>' + actions + '</article>';
      }).join('');
    }
    return '<div class="sticky noprint"><div class="sticky-top">' +
      '<button type="button" class="back" data-action="home">Home</button>' +
      '<div class="who"><strong class="wrap">Completed Suite Check-In Forms</strong><span>' + esc(loc) + '</span></div></div></div>' +
      (state.toast ? '<div class="banner">' + esc(state.toast) + '</div>' : '') +
      (state.directory && state.directory.ok === false ? '<div class="banner warn">' + esc(state.directory.notice || 'Could not read the tracker.') + '</div>' : '') +
      body;
  }

  function paperInner(form, photos, extras) {
    extras = extras || {};
    var ownerSig = Object.prototype.hasOwnProperty.call(extras, 'ownerSig') ? extras.ownerSig : state.ownerSig;
    var proSig = Object.prototype.hasOwnProperty.call(extras, 'proSig') ? extras.proSig : state.proSig;
    var video = Object.prototype.hasOwnProperty.call(extras, 'video') ? extras.video : state.video;
    var name = L.displayName(form);
    var parts = L.splitName(name);
    var proFirst = form.proFirst || parts.first;
    var proLast = form.proLast || parts.last;
    var head = '<h2>Studio Condition Checklist</h2>' +
      kv('Studio Number', form.studio) +
      kv('IMAGE Pro Name', name) +
      kv('Move in Date', L.formatPdfDate(form.moveInDate));
    var blocks = L.ITEMS.map(function (item) {
      var row = form.items[item.id] || { choice: '', details: '' };
      var pics = photos.filter(function (p) { return p.itemId === item.id; });
      var figs = pics.map(function (p) {
        var img = p.url ? '<img src="' + esc(p.url) + '" alt="">' : '';
        return '<figure>' + img + '<figcaption>' + esc(p.caption || p.name || '') + '</figcaption></figure>';
      }).join('');
      return '<div class="block"><h3>' + esc(item.title) + '</h3>' +
        '<p class="fine">(' + esc(item.detail) + ')</p>' +
        '<p class="marks">' + marks(row.choice) + '</p>' +
        '<p class="details"><b>Details</b><br>' + esc(row.details || '') + '</p>' +
        (figs ? '<div class="thumbs">' + figs + '</div>' : '') +
        '</div>';
    }).join('');
    var general = photos.filter(function (p) { return p.itemId === 'general'; });
    var generalFigs = general.map(function (p) {
      return '<figure>' + (p.url ? '<img src="' + esc(p.url) + '" alt="">' : '') +
        '<figcaption>' + esc(p.caption || p.name || '') + '</figcaption></figure>';
    }).join('');
    return head + blocks +
      '<div class="block"><h3>Notes</h3><p class="details">' + esc(form.notes || '') + '</p></div>' +
      '<div class="block"><h3>Pics of Studio</h3>' + (generalFigs ? '<div class="thumbs">' + generalFigs + '</div>' : '<p class="fine">None</p>') + '</div>' +
      '<div class="block"><h3>Video of Studio</h3><p class="details">' + (video ? esc(video.name || 'Video of Studio') : 'None') + '</p></div>' +
      equipmentPaper(form) +
      '<div class="block"><h3>IMAGE Owner Name</h3>' +
      kv('First Name', form.ownerFirst) + kv('Last Name', form.ownerLast) +
      '<p class="fine">IMAGE Owner Signature</p>' +
      (ownerSig ? '<img class="sign-img" src="' + esc(ownerSig) + '" alt="Owner signature">' : '<p class="fine">Not signed</p>') +
      '</div>' +
      '<div class="block"><h3>IMAGE Pro Name</h3>' +
      kv('First Name', proFirst) + kv('Last Name', proLast) +
      '<p class="fine">IMAGE Pro Signature</p>' +
      (proSig ? '<img class="sign-img" src="' + esc(proSig) + '" alt="Pro signature">' : '<p class="fine">Not signed</p>') +
      '</div>' + updatesSection(extras.updates) + currentEquipmentPaper(form, extras.updates);
  }

  function equipmentPaper(form) {
    if (!form || !L.proTypeLabel(form.proType)) return '';
    L.ensureFormEquipment(form);
    var lines = L.equipmentLines(form).map(function (line) {
      var note = line.note ? ' — ' + line.note : '';
      return '<p class="marks">' + (line.provided ? '☑' : '☐') + ' ' + esc(line.label) + esc(note) + '</p>';
    }).join('');
    return '<div class="block equip-paper"><h3>Equipment Provided with Suite</h3>' +
      '<p class="details"><b>Pro type</b><br>' + esc(L.proTypeLabel(form.proType)) + '</p>' + lines + '</div>';
  }

  function currentEquipmentPaper(form, updates) {
    if (!form || !L.proTypeLabel(form.proType)) return '';
    var summary = L.equipmentSummary(L.currentEquipment(form, updates || []), form.proType);
    return '<div class="block equip-current"><h3>Current equipment</h3><p class="details">' + esc(summary) + '</p></div>';
  }

  function updatesSection(updates) {
    if (!updates || !updates.length) return '';
    var blocks = updates.map(function (update) {
      var described = L.describeUpdate(update);
      var figs = (described.photos || []).map(function (photo) {
        var img = photo.url ? '<img src="' + esc(photo.url) + '" alt="">' : '';
        return '<figure>' + img + '<figcaption>' + esc(photo.caption || photo.name || '') + '</figcaption></figure>';
      }).join('');
      return '<div class="block update-block"><h3>' + esc(described.heading) + '</h3>' +
        '<p class="details"><b>Item</b><br>' + esc(described.item) + '</p>' +
        (described.preset ? '<p class="details"><b>' + esc(described.preset) + '</b></p>' : '') +
        '<p class="details"><b>Note</b><br>' + esc(described.note || '') + '</p>' +
        (figs ? '<div class="thumbs">' + figs + '</div>' : '') +
        '<p class="fine">IMAGE Owner Signature</p>' +
        (update.ownerSig ? '<img class="sign-img" src="' + esc(update.ownerSig) + '" alt="Owner signature">' : '<p class="fine">Not signed</p>') +
        '<p class="fine">IMAGE Pro Signature</p>' +
        (update.proSig ? '<img class="sign-img" src="' + esc(update.proSig) + '" alt="Pro signature">' : '<p class="fine">Not signed</p>') +
        '</div>';
    }).join('');
    return '<h2>Updates</h2>' + blocks;
  }

  function kv(label, value) {
    return '<div class="kv"><b>' + esc(label) + '</b><span>' + esc(value || '') + '</span></div>';
  }

  function marks(choice) {
    function box(on) { return on ? '☑' : '☐'; }
    return box(choice === 'ok') + ' No Issues    ' + box(choice === 'issues') + ' Issues    ' + box(choice === 'na') + ' N/A';
  }

  function paperPack() {
    if (state.sample) return state.sample;
    return {
      form: state.form,
      photos: state.photos,
      ownerSig: state.ownerSig,
      proSig: state.proSig,
      video: state.video
    };
  }

  function previewHtml() {
    var pack = paperPack();
    return '<div class="noprint sticky"><div class="sticky-top">' +
      '<button type="button" class="back" data-action="back-form">Back</button>' +
      '<div class="who"><strong>PDF preview</strong><span>' + esc(L.pdfFileName(L.displayName(pack.form), pack.form.studio)) + '</span></div></div></div>' +
      '<div class="paper-wrap"><article class="paper">' + paperInner(pack.form, pack.photos, pack) + '</article></div>';
  }

  function doneHtml() {
    var result = state.result || {};
    var tracker = result.tracker || {};
    var zoho = result.zoho || {};
    var notes = [];
    if (result.kind === 'update') {
      notes.push('The original walkthrough was not changed. This update was stored separately.');
      if (result.priorName) notes.push('The previous PDF would be kept as ' + result.priorName + '.');
      if (result.noteTitle) notes.push('Deal note: ' + result.noteTitle + '.');
    }
    if (result.demo) {
      notes.push('Demo mode did not upload to Drive. The folder would be named ' + (result.folderName || '') + '.');
    } else if (result.folderUrl) {
      notes.push('Photos and the PDF are in Drive.');
    }
    if (tracker.ok) notes.push('Tracker link written for ' + (tracker.name || '') + ', studio ' + (tracker.studio || '') + '.');
    if (tracker.ok && tracker.moveIn && tracker.moveIn.status === 'written') notes.push('Move-In Date written on the tracker.');
    if (tracker.moveInWarning) notes.push(tracker.moveInWarning);
    else if (tracker.warning) notes.push(tracker.warning);
    if (zoho.connected === false || (zoho.notice && zoho.ok === false)) notes.push(zoho.notice || 'Zoho not connected');
    else if (zoho.ok) notes.push('PDF attached to the ' + (zoho.record || 'Deal') + ', with a note that links to the folder.');
    var links = '';
    if (result.pdfUrl) links += '<a class="btn block" style="display:flex;align-items:center;justify-content:center;text-decoration:none;margin-bottom:8px" href="' + esc(result.pdfUrl) + '" target="_blank" rel="noopener">Open PDF</a>';
    if (result.folderUrl) links += '<a class="btn secondary block" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="' + esc(result.folderUrl) + '" target="_blank" rel="noopener">Open photo folder</a>';
    return '<p class="wordmark"><span>IMAGE</span> Studios</p><h1>Saved</h1>' +
      '<div class="banner">' + notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div>' +
      links +
      '<button type="button" class="btn ghost block" data-action="preview">View the checklist</button>' +
      '<button type="button" class="btn block" data-action="home-fresh">Back to move-ins</button>' +
      (state.sample ? '<div class="paper-wrap" style="margin-top:16px"><article class="paper">' + paperInner(state.sample.form, state.sample.photos || [], state.sample) + '</article></div>' : '') +
      (!state.sample && state.form ? '<div class="paper-wrap" style="margin-top:16px"><article class="paper">' + paperInner(state.form, state.photos) + '</article></div>' : '');
  }

  function cameraHtml() {
    return '<div class="camera"><video id="cam" autoplay playsinline muted></video>' +
      '<div class="cam-bar">' +
      '<button type="button" class="side" data-action="close-camera">Close</button>' +
      '<button type="button" class="shutter" data-action="shutter" aria-label="Take photo"></button>' +
      '<button type="button" class="side" data-action="phone-camera">Library</button>' +
      '</div>' +
      '<input id="cam-file" type="file" accept="image/*" capture="environment" hidden>' +
      '<p id="cam-note" class="toast" style="color:#fff;padding:0 16px 8px">Point at the spot, then tap the pink button.</p></div>';
  }

  function dialogHtml() {
    if (!state.dialog) return '';
    return '<div class="scrim"><div class="dialog" role="dialog"><p>' + esc(state.dialog.text) + '</p>' +
      '<button type="button" class="btn block" data-action="dialog-yes">' + esc(state.dialog.yes || 'Continue') + '</button>' +
      '<button type="button" class="btn secondary block" data-action="dialog-no">' + esc(state.dialog.no || 'Go back') + '</button></div></div>';
  }

  function findCard(id) {
    var list = (state.home && state.home.upcoming) || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }

  function photoMeta(list) {
    return (list || []).map(function (p) {
      return {
        id: p.id,
        itemId: p.itemId,
        caption: p.caption,
        captionStatus: p.captionStatus,
        status: p.status,
        fileId: p.fileId || '',
        name: p.name,
        error: p.error || '',
        triesLabel: p.triesLabel || ''
      };
    });
  }

  function saveUpdateDraft() {
    if (!state.update) return;
    try {
      localStorage.setItem(UPDATE_DRAFT_KEY, JSON.stringify({
        update: state.update,
        photos: photoMeta(state.photos.filter(function (p) { return p.itemId === 'update'; })),
        ownerSig: state.ownerSig,
        proSig: state.proSig
      }));
    } catch (err) {}
  }

  function loadUpdateDraft() {
    var raw;
    try { raw = localStorage.getItem(UPDATE_DRAFT_KEY); } catch (err) { return; }
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      if (!data.update) return;
      state.update = data.update;
      state.photos = data.photos || [];
      state.ownerSig = data.ownerSig || '';
      state.proSig = data.proSig || '';
      state.screen = 'update';
      state.cameraFrom = '';
    } catch (err) {}
  }

  function demoOriginal(update) {
    var form = L.blankChecklist({
      name: update.name,
      studio: update.studio,
      location: update.location,
      dealId: update.dealId || ''
    }, '2026-12-01');
    L.ITEMS.forEach(function (item) {
      form.items[item.id].choice = 'ok';
    });
    form.proType = 'esthetician';
    form.equipment = L.defaultEquipment('esthetician', form.location);
    form.notes = 'Move-in walkthrough. No damage noted.';
    return form;
  }

  function beginUpdate(row) {
    if (!row) return;
    if (state.form) {
      state.formHold = { ownerSig: state.ownerSig, proSig: state.proSig, photos: state.photos.slice() };
    }
    state.update = {
      date: today(),
      itemId: '',
      note: '',
      imageCaused: false,
      kind: 'condition',
      changes: [],
      location: state.directoryLocation,
      studio: row.studio,
      name: row.name,
      dealId: row.dealId || '',
      contactId: row.contactId || ''
    };
    state.photos = [];
    state.ownerSig = '';
    state.proSig = '';
    state.errors = [];
    state.result = null;
    state.sample = null;
    state.submitting = false;
    state.cameraFrom = '';
    state.screen = 'update';
    state.returnScreen = 'directory';
    saveUpdateDraft();
    render({ top: true });
  }

  function submitUpdate() {
    var update = state.update;
    if (!update) return;
    var updatePhotos = state.photos.filter(function (p) { return p.itemId === 'update'; });
    state.errors = L.validateUpdate(update, { ownerSigned: signed(state.ownerSig) });
    if (updatePhotos.some(function (p) { return p.status === 'uploading' || p.status === 'error' || p.status === 'waiting'; })) {
      state.errors.push('Wait for photos to finish, or retry the one that failed.');
    }
    if (state.errors.length) { render(); return; }
    state.submitting = true;
    render();
    var photos = updatePhotos.map(function (p) {
      return { fileId: p.fileId, caption: p.caption, name: p.name, url: p.url };
    });
    call('submitUpdate', {
      update: {
        date: update.date,
        itemId: update.itemId,
        note: update.note,
        imageCaused: !!update.imageCaused,
        kind: update.kind || 'condition',
        changes: update.changes || [],
        location: update.location,
        studio: update.studio,
        name: update.name,
        dealId: update.dealId || '',
        contactId: update.contactId || ''
      },
      photos: photos.map(function (p) { return { fileId: p.fileId, caption: p.caption, name: p.name }; }),
      ownerSig: state.ownerSig,
      proSig: state.proSig,
      folderId: state.folder && state.folder.folderId || ''
    }, function (err, res) {
      state.submitting = false;
      if (err || !res || res.ok === false) {
        state.errors = [err ? (err.message || String(err)) : ((res && res.error) || 'Could not save the update.')];
        render();
        return;
      }
      var record = {
        date: update.date,
        itemId: update.itemId,
        note: update.note,
        imageCaused: !!update.imageCaused,
        kind: update.kind || 'condition',
        changes: update.changes || [],
        photos: photos,
        ownerSig: state.ownerSig,
        proSig: state.proSig
      };
      state.sample = {
        form: demoOriginal(update),
        photos: [],
        ownerSig: '',
        proSig: '',
        video: null,
        updates: [record]
      };
      state.result = res;
      state.screen = 'done';
      try { localStorage.removeItem(UPDATE_DRAFT_KEY); } catch (e) {}
      render({ top: true });
    });
  }

  function begin(prefill) {
    state.form = L.withEquipmentDefaults(L.blankChecklist(prefill, today()));
    state.photos = [];
    state.video = null;
    state.ownerSig = '';
    state.proSig = '';
    state.folder = null;
    state.errors = [];
    state.result = null;
    state.screen = 'form';
    saveDraft();
    render({ top: true });
  }

  function openCard(card) {
    if (dirty() && state.form && card && state.form.dealId && card.dealId && state.form.dealId !== card.dealId) {
      state.pendingCard = card;
      state.dialog = {
        text: 'You have an unfinished check-in for ' + (L.displayName(state.form) || 'someone else') + '.',
        yes: 'Continue that one',
        no: 'Start ' + (card.name || 'the new one')
      };
      state.dialogMode = 'replace';
      render();
      return;
    }
    begin(card);
  }

  function setChoice(itemId, choice) {
    var row = state.form.items[itemId];
    row.choice = choice;
    saveDraft();
    var next = null;
    if (choice !== 'issues') {
      for (var i = 0; i < L.ITEMS.length; i++) {
        if (!state.form.items[L.ITEMS[i].id].choice) { next = '#item-' + L.ITEMS[i].id; break; }
      }
    }
    render(choice === 'issues' ? { scrollTo: '#item-' + itemId } : (next ? { scrollTo: next } : {}));
  }

  function rollup(itemId) {
    if (!state.form || !state.form.items) return;
    var row = state.form.items[itemId];
    if (!row || row.detailsEdited) return;
    var captions = state.photos.filter(function (p) { return p.itemId === itemId; }).map(function (p) { return p.caption; });
    row.details = L.rollupDetails(row.details, captions, false);
  }

  function onField(el) {
    if (state.update && (state.screen === 'update' || el.id === 'updateDate' || el.id === 'updateNote')) {
      if (el.id === 'updateDate') state.update.date = el.value;
      if (el.id === 'updateNote') state.update.note = el.value;
      if (el.getAttribute('data-change-reason')) {
        var reasonId = el.getAttribute('data-change-reason');
        (state.update.changes || []).forEach(function (change) {
          if (change.itemId === reasonId) change.reason = el.value;
        });
      }
      if (el.getAttribute('data-caption')) {
        var shot = photoById(el.getAttribute('data-caption'));
        if (shot) shot.caption = el.value;
      }
      saveUpdateDraft();
      return;
    }
    var form = state.form;
    if (!form) return;
    if (el.id === 'studio') form.studio = el.value;
    else if (el.id === 'proName') {
      form.proName = el.value;
      if (!form.proPartsEdited) {
        var parts = L.splitName(el.value);
        form.proFirst = parts.first;
        form.proLast = parts.last;
        var a = document.getElementById('proFirst');
        var b = document.getElementById('proLast');
        if (a) a.value = form.proFirst;
        if (b) b.value = form.proLast;
      }
    } else if (el.id === 'moveDate') form.moveInDate = el.value;
    else if (el.id === 'notes') form.notes = el.value;
    else if (el.id === 'ownerFirst') form.ownerFirst = el.value;
    else if (el.id === 'ownerLast') form.ownerLast = el.value;
    else if (el.id === 'proFirst') { form.proFirst = el.value; form.proPartsEdited = true; }
    else if (el.id === 'proLast') { form.proLast = el.value; form.proPartsEdited = true; }
    else if (el.getAttribute('data-details')) {
      var itemId = el.getAttribute('data-details');
      form.items[itemId].details = el.value;
      form.items[itemId].detailsEdited = true;
    } else if (el.getAttribute('data-caption')) {
      var photo = photoById(el.getAttribute('data-caption'));
      if (photo) {
        photo.caption = el.value;
        if (photo.itemId !== 'general') rollup(photo.itemId);
        var box = document.getElementById('details-' + photo.itemId);
        var row = form.items[photo.itemId];
        if (box && row && !row.detailsEdited) box.value = row.details;
      }
    }
    var who = document.querySelector('.who strong');
    if (who && state.screen === 'form') who.textContent = L.displayName(form) || 'New check-in';
    saveDraft();
  }

  function photoById(id) {
    for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i];
    return null;
  }

  function compress(blob, cb) {
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var max = 1600;
      var scale = Math.min(1, max / Math.max(img.width, img.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(function (out) { cb(out || blob); }, 'image/jpeg', 0.72);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      cb(blob);
    };
    img.src = url;
  }

  function blobToBase64(blob, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var s = String(reader.result || '');
      var i = s.indexOf(',');
      cb(i >= 0 ? s.slice(i + 1) : s);
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(blob);
  }

  function readBlob(id, cb) {
    idb(function (err, db) {
      if (err) { cb(null); return; }
      var req = db.transaction('blobs').objectStore('blobs').get(id);
      req.onsuccess = function () { cb(req.result || null); };
      req.onerror = function () { cb(null); };
    });
  }

  function subject() {
    if ((state.screen === 'update' || state.cameraFrom === 'update') && state.update) {
      return { location: state.update.location, studio: state.update.studio, name: state.update.name || '' };
    }
    if (state.form) return { location: state.form.location, studio: state.form.studio, name: L.displayName(state.form) };
    return null;
  }

  function canUpload() {
    var who = subject();
    return who && who.location && L.clean(who.studio) && L.lastName(who.name);
  }

  function ensureFolder(cb) {
    var who = subject();
    if (!who) { cb(new Error('Add the Pro’s name first')); return; }
    var wanted = L.folderName(who.location, who.studio, who.name);
    if (state.folder && state.folder.folderId && state.folder.folderName === wanted) {
      cb(null, state.folder);
      return;
    }
    call('ensureFolder', {
      location: who.location,
      studio: who.studio,
      proName: who.name,
      folderId: state.folder && state.folder.folderId || ''
    }, function (err, res) {
      if (err || !res || res.ok === false) { cb(err || new Error('Could not open the photo folder')); return; }
      state.folder = res;
      saveDraft();
      cb(null, res);
    });
  }

  function addPhoto(blob, itemId) {
    compress(blob, function (jpeg) {
      var photo = {
        id: uid(),
        itemId: itemId,
        caption: '',
        captionStatus: 'reading',
        status: canUpload() ? 'uploading' : 'waiting',
        fileId: '',
        name: '',
        url: URL.createObjectURL(jpeg),
        error: canUpload() ? '' : 'Saved on this phone. Add location, studio, and a last name to upload.',
        triesLabel: ''
      };
      if (itemId === 'update' && state.update) {
        var existingNames = state.photos.map(function (p) { return p.name; });
        photo.name = L.nextUpdatePhotoName(state.update.date, existingNames);
      } else {
        var itemPhotos = state.photos.filter(function (p) { return p.itemId === itemId; });
        var n = itemId === 'general' ? L.GENERAL_N : (L.itemById(itemId) || { n: 12 }).n;
        photo.name = L.photoFileName(n, itemPhotos.length + 1, 'jpg');
      }
      state.photos.push(photo);
      idbPut(photo.id, jpeg);
      var backTo = state.cameraFrom === 'update' || itemId === 'update' ? 'update' : 'form';
      state.screen = backTo;
      stopCamera();
      saveDraft();
      render({ scrollTo: '#item-' + itemId });
      requestCaption(photo);
      if (canUpload()) uploadPhoto(photo);
    });
  }

  function requestCaption(photo) {
    readBlob(photo.id, function (blob) {
      if (!blob) {
        photo.captionStatus = 'done';
        return;
      }
      blobToBase64(blob, function (b64) {
        var choice = photo.itemId === 'update'
          ? 'issues'
          : (photo.itemId !== 'general' && state.form && state.form.items[photo.itemId] ? state.form.items[photo.itemId].choice : '');
        var itemTitle = photo.itemId === 'update'
          ? (L.updateItemTitle(state.update && state.update.itemId) || 'Update')
          : (photo.itemId === 'general' ? 'General studio photo' : (L.itemById(photo.itemId) || {}).title);
        call('captionPhoto', {
          base64: b64,
          mime: 'image/jpeg',
          itemId: photo.itemId,
          itemTitle: itemTitle,
          choice: choice
        }, function (err, res) {
          photo.captionStatus = 'done';
          if (!err && res && res.caption && !photo.caption) {
            photo.caption = res.caption;
            if (photo.itemId !== 'general' && photo.itemId !== 'update') rollup(photo.itemId);
            if (photo.fileId && state.folder && state.folder.folderId) {
              call('uploadFile', {
                folderId: state.folder.folderId,
                fileId: photo.fileId,
                description: photo.caption,
                name: photo.name,
                mime: 'image/jpeg',
                base64: ''
              }, function () {});
            }
          }
          saveDraft();
          if (state.screen === 'form' || state.screen === 'update') render();
        });
      });
    });
  }

  function uploadPhoto(photo) {
    if (!canUpload()) {
      photo.status = 'waiting';
      photo.error = 'Saved on this phone. Add location, studio, and a last name to upload.';
      saveDraft();
      return;
    }
    photo.status = 'uploading';
    ensureFolder(function (err) {
      if (err) {
        photo.status = 'error';
        photo.error = 'Couldn’t open the folder. Tap Retry.';
        saveDraft();
        if (state.screen === 'form' || state.screen === 'update') render();
        return;
      }
      readBlob(photo.id, function (blob) {
        if (!blob) {
          photo.status = photo.fileId ? 'saved' : 'error';
          photo.error = photo.fileId ? '' : 'The photo isn’t on this phone anymore.';
          saveDraft();
          if (state.screen === 'form' || state.screen === 'update') render();
          return;
        }
        blobToBase64(blob, function (b64) {
          callRetry('uploadFile', {
            folderId: state.folder.folderId,
            name: photo.name,
            mime: 'image/jpeg',
            base64: b64,
            description: photo.caption || ''
          }, 3, function (left) {
            photo.triesLabel = left === 3 ? 'Uploading…' : 'Uploading… retry ' + (4 - left);
            var node = document.querySelector('[data-id="' + photo.id + '"]');
            if (node) {
              var status = node.parentNode.querySelector('.status');
              if (status) status.textContent = photo.triesLabel;
            }
          }, function (uploadErr, res) {
            if (uploadErr || !res || res.ok === false) {
              photo.status = 'error';
              photo.error = 'Couldn’t upload. Tap Retry.';
            } else {
              photo.status = 'saved';
              photo.fileId = res.fileId || photo.fileId;
              photo.error = '';
              if (photo.caption) {
                call('uploadFile', {
                  folderId: state.folder.folderId,
                  fileId: photo.fileId,
                  description: photo.caption,
                  name: photo.name,
                  mime: 'image/jpeg',
                  base64: ''
                }, function () {});
              }
            }
            saveDraft();
            if (state.screen === 'form' || state.screen === 'update') render();
          });
        });
      });
    });
  }

  function flushWaiting() {
    if (!canUpload()) return;
    state.photos.forEach(function (photo) {
      if (photo.status === 'waiting' || (photo.status === 'error' && !photo.fileId)) uploadPhoto(photo);
    });
    if (state.video && state.video.status === 'waiting') uploadVideo();
  }

  function sampleBlob(cb) {
    var canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 900;
    var g = canvas.getContext('2d');
    g.fillStyle = '#f3eee6';
    g.fillRect(0, 0, 1200, 900);
    g.fillStyle = '#e7d3b5';
    g.fillRect(160, 70, 880, 760);
    g.strokeStyle = '#8d6844';
    g.lineWidth = 10;
    g.strokeRect(160, 70, 880, 760);
    g.strokeStyle = '#6a4324';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(240, 620);
    g.lineTo(470, 690);
    g.stroke();
    canvas.toBlob(function (blob) { cb(blob); }, 'image/jpeg', 0.82);
  }

  function uploadVideo() {
    var video = state.video;
    if (!video) return;
    if (!canUpload()) {
      video.status = 'waiting';
      video.error = 'Add location, studio, and a last name to upload.';
      saveDraft();
      render();
      return;
    }
    video.status = 'uploading';
    render();
    ensureFolder(function (err) {
      if (err) {
        video.status = 'error';
        video.error = 'Couldn’t open the folder.';
        saveDraft();
        render();
        return;
      }
      readBlob(video.id, function (blob) {
        if (!blob) {
          video.status = 'error';
          video.error = 'The video isn’t on this phone anymore.';
          saveDraft();
          render();
          return;
        }
        blobToBase64(blob, function (b64) {
          callRetry('uploadFile', {
            folderId: state.folder.folderId,
            name: video.name,
            mime: blob.type || 'video/mp4',
            base64: b64,
            description: 'Video of Studio'
          }, 3, function (left) {
            video.status = left === 3 ? 'uploading' : 'retrying';
          }, function (uploadErr, res) {
            if (uploadErr || !res || res.ok === false) {
              video.status = 'error';
              video.error = 'Couldn’t upload the video.';
            } else {
              video.status = 'saved';
              video.fileId = res.fileId;
              video.error = '';
            }
            saveDraft();
            render();
          });
        });
      });
    });
  }

  function signed(dataUrl) {
    return !!(dataUrl && dataUrl.length > 80);
  }

  function submit() {
    var form = state.form;
    state.errors = L.validate(form, { ownerSigned: signed(state.ownerSig), proSigned: signed(state.proSig) });
    var pending = state.photos.some(function (p) { return p.status === 'uploading'; }) || (state.video && state.video.status === 'uploading');
    if (pending) state.errors.push('A photo is still uploading. Wait, or retry the one that failed.');
    var failed = state.photos.filter(function (p) { return p.status === 'error' || p.status === 'waiting'; });
    if (failed.length) state.errors.push('Every photo needs to finish uploading before submit.');
    if (state.errors.length) { render(); return; }
    var issueBare = L.ITEMS.filter(function (item) {
      return form.items[item.id].choice === 'issues' && !state.photos.some(function (p) { return p.itemId === item.id; });
    });
    if (issueBare.length && !state.confirmIssues) {
      state.dialog = {
        text: issueBare[0].title + (issueBare.length > 1 ? ' and other items are' : ' is') + ' marked Issues and has no photos.',
        yes: 'Submit anyway',
        no: 'Add photos'
      };
      state.dialogMode = 'issues';
      render();
      return;
    }
    state.confirmIssues = false;
    state.submitting = true;
    render();
    var payload = {
      form: {
        dealId: form.dealId,
        contactId: form.contactId,
        eventId: form.eventId,
        location: form.location,
        studio: form.studio,
        proName: L.displayName(form),
        proFirst: form.proFirst,
        proLast: form.proLast,
        moveInDate: form.moveInDate,
        notes: form.notes,
        ownerFirst: form.ownerFirst,
        ownerLast: form.ownerLast,
        items: form.items
      },
      photos: state.photos.map(function (p) {
        return { itemId: p.itemId, fileId: p.fileId, caption: p.caption, name: p.name };
      }),
      video: state.video && state.video.fileId ? { fileId: state.video.fileId, name: state.video.name } : null,
      ownerSig: state.ownerSig,
      proSig: state.proSig,
      folderId: state.folder && state.folder.folderId || ''
    };
    call('submitCheckin', payload, function (err, res) {
      state.submitting = false;
      if (err || !res || res.ok === false) {
        state.errors = [err ? (err.message || String(err)) : (res && res.error) || 'Submit failed. The draft is still on this phone.'];
        render();
        return;
      }
      state.result = res;
      state.screen = 'done';
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
      render({ top: true });
    });
  }

  function loadHome() {
    state.loading = true;
    call('getHome', {}, function (err, res) {
      state.loading = false;
      if (err) state.home = { ok: false, upcoming: [], zohoConnected: false, notice: err.message || 'Could not load move-ins.' };
      else state.home = res;
      if (state.screen === 'home') render();
    });
  }

  function loadDirectory(location) {
    state.directoryLocation = location;
    state.directory = null;
    state.toast = '';
    state.screen = 'directory';
    render({ top: true });
    call('getDirectory', { location: location }, function (err, res) {
      if (state.directoryLocation !== location) return;
      state.directory = err ? { ok: false, rows: [], notice: err.message || 'Could not read the tracker.' } : res;
      if (state.screen === 'directory') render();
    });
  }

  function bindSignatures() {
    var canvases = document.querySelectorAll('canvas[data-sig]');
    for (var i = 0; i < canvases.length; i++) setupPad(canvases[i]);
  }

  function setupPad(canvas) {
    var key = canvas.getAttribute('data-sig') === 'owner' ? 'ownerSig' : 'proSig';
    var ctx = canvas.getContext('2d');
    var ratio = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || (canvas.parentNode && canvas.parentNode.clientWidth) || 320;
    var h = canvas.clientHeight || 160;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#010101';
    if (state[key]) {
      var img = new Image();
      img.onload = function () { ctx.drawImage(img, 0, 0, w, h); };
      img.src = state[key];
    }
    var drawing = false;
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    canvas.addEventListener('pointerdown', function (e) {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      var p = pos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      var hint = canvas.parentNode.querySelector('.pad-hint');
      if (hint) hint.hidden = true;
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    function finish() {
      if (!drawing) return;
      drawing = false;
      state[key] = canvas.toDataURL('image/png');
      saveDraft();
    }
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
  }

  function startCamera() {
    var video = document.getElementById('cam');
    var note = document.getElementById('cam-note');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (note) note.textContent = 'The in-app camera isn’t available here. Use Library to open the phone camera.';
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(function (stream) {
        state.stream = stream;
        if (video) video.srcObject = stream;
      })
      .catch(function () {
        if (note) note.textContent = 'Camera permission was blocked. Use Library to open the phone camera.';
      });
  }

  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach(function (t) { t.stop(); });
      state.stream = null;
    }
  }

  function shutter() {
    var video = document.getElementById('cam');
    if (!video || !video.videoWidth) {
      var input = document.getElementById('cam-file');
      if (input) input.click();
      return;
    }
    var canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(function (blob) {
      if (blob) addPhoto(blob, state.cameraItem || 'general');
    }, 'image/jpeg', 0.92);
  }

  document.getElementById('app').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var action = btn.getAttribute('data-action');
    if (action === 'open-card') {
      var card = findCard(btn.getAttribute('data-id'));
      if (card) openCard(card);
    } else if (action === 'manual') {
      openCard(null);
    } else if (action === 'directory') {
      loadDirectory(btn.getAttribute('data-location'));
    } else if (action === 'home') {
      stopCamera();
      state.screen = 'home';
      saveDraft();
      render({ top: true });
      if (!state.home) loadHome();
    } else if (action === 'home-fresh') {
      clearDraft();
      state.screen = 'home';
      render({ top: true });
      loadHome();
    } else if (action === 'resume') {
      state.screen = 'form';
      render({ top: true });
    } else if (action === 'discard') {
      clearDraft();
      state.screen = 'home';
      render({ top: true });
    } else if (action === 'set-location') {
      state.form.location = btn.getAttribute('data-location');
      L.ensureFormEquipment(state.form);
      if (!state.form.equipmentTouched && state.form.proType) {
        state.form.equipment = L.defaultEquipment(state.form.proType, state.form.location);
      }
      if (state.form.location !== 'JAX') delete state.form.equipment.cart;
      saveDraft();
      flushWaiting();
      render();
    } else if (action === 'pro-type') {
      L.ensureFormEquipment(state.form);
      state.form.proType = btn.getAttribute('data-type');
      state.form.equipment = L.defaultEquipment(state.form.proType, state.form.location);
      state.form.equipmentNotes = {};
      state.form.equipmentTouched = false;
      saveDraft();
      render({ scrollTo: '#equipment' });
    } else if (action === 'equip-toggle') {
      L.ensureFormEquipment(state.form);
      var equipId = btn.getAttribute('data-item');
      state.form.equipment[equipId] = !state.form.equipment[equipId];
      state.form.equipmentTouched = true;
      if (state.form.equipment[equipId]) delete state.form.equipmentNotes[equipId];
      saveDraft();
      render({ scrollTo: '#equipment' });
    } else if (action === 'add-other') {
      L.ensureFormEquipment(state.form);
      state.form.equipmentOther.push({ id: uid(), label: '' });
      state.form.equipmentTouched = true;
      saveDraft();
      render({ scrollTo: '#equipment' });
    } else if (action === 'remove-other') {
      var otherId = btn.getAttribute('data-id');
      state.form.equipmentOther = (state.form.equipmentOther || []).filter(function (row) { return row.id !== otherId; });
      saveDraft();
      render({ scrollTo: '#equipment' });
    } else if (action === 'update-kind') {
      if (!state.update) return;
      state.update.kind = btn.getAttribute('data-kind');
      if (state.update.kind !== 'equipment') state.update.changes = [];
      saveUpdateDraft();
      render();
    } else if (action === 'equip-change') {
      if (!state.update) return;
      var changeId = btn.getAttribute('data-item');
      var changeAction = btn.getAttribute('data-change');
      var kept = (state.update.changes || []).filter(function (change) { return change.itemId !== changeId; });
      var previous = null;
      (state.update.changes || []).forEach(function (change) { if (change.itemId === changeId) previous = change; });
      if (!previous || previous.action !== changeAction) {
        kept.push({ itemId: changeId, action: changeAction, reason: '' });
      }
      state.update.changes = kept;
      saveUpdateDraft();
      render({ scrollTo: '#change-' + changeId });
    } else if (action === 'equip-reason') {
      if (!state.update) return;
      var reasonItem = btn.getAttribute('data-item');
      var reasonText = btn.getAttribute('data-reason');
      (state.update.changes || []).forEach(function (change) {
        if (change.itemId === reasonItem) change.reason = change.reason === reasonText ? '' : reasonText;
      });
      saveUpdateDraft();
      render({ scrollTo: '#change-' + reasonItem });
    } else if (action === 'choice') {
      setChoice(btn.getAttribute('data-item'), btn.getAttribute('data-choice'));
    } else if (action === 'camera') {
      state.cameraFrom = state.screen;
      state.cameraItem = btn.getAttribute('data-item');
      state.screen = 'camera';
      render();
    } else if (action === 'close-camera') {
      stopCamera();
      state.screen = state.cameraFrom === 'update' ? 'update' : 'form';
      render();
    } else if (action === 'shutter') {
      shutter();
    } else if (action === 'phone-camera') {
      var input = document.getElementById('cam-file');
      if (input) input.click();
    } else if (action === 'sample-photo') {
      state.cameraItem = btn.getAttribute('data-item');
      sampleBlob(function (blob) { if (blob) addPhoto(blob, state.cameraItem); });
    } else if (action === 'retry-photo') {
      var photo = photoById(btn.getAttribute('data-id'));
      if (photo) uploadPhoto(photo);
    } else if (action === 'remove-photo') {
      var id = btn.getAttribute('data-id');
      state.photos = state.photos.filter(function (p) { return p.id !== id; });
      idbDel(id);
      L.ITEMS.forEach(function (item) { rollup(item.id); });
      saveDraft();
      render();
    } else if (action === 'rollup') {
      var itemId = btn.getAttribute('data-item');
      state.form.items[itemId].detailsEdited = false;
      rollup(itemId);
      saveDraft();
      render();
    } else if (action === 'clear-sig') {
      if (btn.getAttribute('data-sig') === 'owner') state.ownerSig = '';
      else state.proSig = '';
      saveDraft();
      render();
    } else if (action === 'pick-video') {
      var file = document.getElementById('video-file');
      if (file) file.click();
    } else if (action === 'preview') {
      if (state.sample) {
        state.screen = 'preview';
        render({ top: true });
        return;
      }
      if (!state.form) return;
      state.sample = null;
      state.screen = 'preview';
      render({ top: true });
    } else if (action === 'back-directory') {
      stopCamera();
      if (state.formHold) {
        state.ownerSig = state.formHold.ownerSig;
        state.proSig = state.formHold.proSig;
        state.photos = state.formHold.photos;
        state.formHold = null;
      }
      state.screen = 'directory';
      render({ top: true });
    } else if (action === 'pick-item') {
      if (!state.update) return;
      state.update.itemId = btn.getAttribute('data-item');
      saveUpdateDraft();
      render();
    } else if (action === 'toggle-image') {
      if (!state.update) return;
      state.update.imageCaused = !state.update.imageCaused;
      saveUpdateDraft();
      render();
    } else if (action === 'add-update') {
      beginUpdate(dirRow(btn.getAttribute('data-studio'), btn.getAttribute('data-name')));
    } else if (action === 'submit-update') {
      submitUpdate();
    } else if (action === 'back-form') {
      if (state.result && state.sample) {
        state.screen = 'done';
      } else if (state.sample) {
        state.sample = null;
        state.screen = state.returnScreen || 'directory';
      } else {
        state.screen = state.result ? 'done' : 'form';
      }
      render();
    } else if (action === 'submit') {
      submit();
    } else if (action === 'dialog-yes') {
      var mode = state.dialogMode;
      state.dialog = null;
      state.dialogMode = '';
      if (mode === 'replace') {
        state.screen = 'form';
        render();
      } else if (mode === 'issues') {
        state.confirmIssues = true;
        submit();
      } else render();
    } else if (action === 'dialog-no') {
      var modeNo = state.dialogMode;
      var pending = state.pendingCard;
      state.dialog = null;
      state.dialogMode = '';
      state.pendingCard = null;
      if (modeNo === 'replace' && pending) begin(pending);
      else render();
    } else if (action === 'start-pro') {
      begin({
        name: btn.getAttribute('data-name'),
        studio: btn.getAttribute('data-studio'),
        location: state.directoryLocation
      });
    } else if (action === 'open-pdf') {
      openDirFile('pdf', btn);
    } else if (action === 'open-folder') {
      openDirFile('folder', btn);
    }
  });

  function dirRow(studio, name) {
    var rows = (state.directory && state.directory.rows) || [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].studio === studio && rows[i].name === name) return rows[i];
    }
    return null;
  }

  function openDirFile(kind, btn) {
    var row = dirRow(btn.getAttribute('data-studio'), btn.getAttribute('data-name'));
    if (!row) return;
    var url = kind === 'pdf' ? row.pdfUrl : row.folderUrl;
    if (!url || url === 'demo-pdf' || url === 'demo-folder') {
      if (kind === 'pdf') {
        var sampleForm = L.blankChecklist({ name: row.name, studio: row.studio, location: state.directoryLocation }, today());
        sampleForm.items.doors.choice = 'ok';
        sampleForm.items.millwork.choice = 'issues';
        sampleForm.items.millwork.details = '2-inch scratch on lower left of cabinet door';
        L.ITEMS.forEach(function (item) {
          if (!sampleForm.items[item.id].choice) sampleForm.items[item.id].choice = 'ok';
        });
        state.sample = { form: sampleForm, photos: [], ownerSig: '', proSig: '', video: null };
        state.returnScreen = 'directory';
        state.screen = 'preview';
        render({ top: true });
      } else {
        state.toast = 'Demo folder would be ' + L.folderName(state.directoryLocation, row.studio, row.name) + '. Nothing was opened in Drive.';
        render();
      }
      return;
    }
    window.open(url, '_blank', 'noopener');
  }

  document.getElementById('app').addEventListener('input', function (e) {
    if ((state.form || state.update) && e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) onField(e.target);
  });

    document.getElementById('app').addEventListener('change', function (e) {
    if (state.form && e.target && (e.target.id === 'studio' || e.target.id === 'proName' || e.target.id === 'proLast' || e.target.id === 'ownerLast')) {
      flushWaiting();
    }
    if (e.target && e.target.id === 'cam-file' && e.target.files && e.target.files[0]) {
      addPhoto(e.target.files[0], state.cameraItem || 'general');
      e.target.value = '';
    }
    if (e.target && e.target.id === 'video-file' && e.target.files && e.target.files[0]) {
      var file = e.target.files[0];
      e.target.value = '';
      if (file.size > 12 * 1024 * 1024) {
        state.video = { id: uid(), name: file.name, status: 'error', error: 'That video is over 12 MB. Record a shorter clip.', fileId: '' };
        saveDraft();
        render();
        return;
      }
      var ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [, 'mp4'])[1].toLowerCase();
      state.video = { id: uid(), name: 'Video of Studio.' + ext, status: 'uploading', fileId: '', error: '' };
      idbPut(state.video.id, file);
      saveDraft();
      uploadVideo();
    }
  });

  loadDraft();
  if (!state.form) loadUpdateDraft();
  if (state.screen !== 'home' && (state.form || state.update)) {
    restoreBlobs(function () { render(); });
  }
  render();
  loadHome();
  // Post to window.top, not parent: Apps Script nests the app inside its own
  // googleusercontent wrapper, which rejects messages sent to it ("Invalid window
  // in postMessage handler"), so the GitHub Pages splash never hid. Stock Check
  // does the same.
  try {
    if (window.top && window.top !== window) window.top.postMessage({ type: 'checkin-ready' }, '*');
  } catch (err) {}

  window.__checkin = {
    demo: !HAS_SERVER,
    state: state,
    sample: function (itemId) {
      state.cameraItem = itemId || 'millwork';
      sampleBlob(function (blob) { if (blob) addPhoto(blob, state.cameraItem); });
    }
  };
})();
