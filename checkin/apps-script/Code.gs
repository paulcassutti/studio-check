/* IMAGE Studios Pro Check-In.
   This is a SEPARATE Apps Script project. Do not paste these files over
   "IMAGE Studios Studio Check + Mileage" (the phone app is labeled Stock Check)
   (script id 1NsYxqdlWQfNESsTGkhx5z3Xs2GTeKzPn1i4u2iu6O9m4qILaEEyLsGA_).
   Deploy this project on its own and put its /exec URL in checkin/config.js.
   The phone shell calls it with ?app=checkin so it can be merged later
   without changing the other apps' routes.

   A finished check-in is "done" when its Deal ID is in the
   "IMAGE Pro Check-In Log" spreadsheet (Script Property CHECKIN_LOG_SHEET_ID,
   created on first submit) OR the Deal has a note titled "Pro Check-In".
   The PDF is attached to the Deal. The Contact is used only when there is
   no Deal id. The note on that record includes the Drive folder link.

   Run checkinDoctor from the editor to see which properties are set. */

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.reset === '1' && params.page === 'setup') {
    var props = PropertiesService.getScriptProperties();
    props.deleteProperty('CHECKIN_TENANT_STAGE');
    props.deleteProperty('CHECKIN_TENANT_STAGE_LABEL');
    props.deleteProperty('CHECKIN_TENANT_STAGE_CHOICES');
    props.deleteProperty('CHECKIN_MOVEIN_FIELD');
    props.deleteProperty('CHECKIN_MOVEIN_VALUE');
    props.deleteProperty('CHECKIN_STAGE_HISTORY');
  }
  if (params.code) {
    return HtmlService.createHtmlOutput(pageShell_('Zoho', exchangeZohoCode_(params.code)))
      .setTitle('Pro Check-In setup')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  if (params.page === 'setup') {
    return HtmlService.createHtmlOutput(pageShell_('Setup', setupBody_(params)))
      .setTitle('Pro Check-In setup')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Pro Check-In')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function getHome() {
  if (!zohoConfigured_()) {
    return { ok: true, zohoConnected: false, upcoming: [], notice: '' };
  }
  var notice = '';
  var events = [];
  var tenants = [];
  try { events = listMoveInEvents_(); }
  catch (err) { notice = publicError_(err); }
  try {
    var tenantRows = listTenantDeals_();
    tenants = tenantRows;
  } catch (err) {
    notice = notice || publicError_(err);
  }
  if (!events.length && !tenants.length && notice) {
    return { ok: false, zohoConnected: true, upcoming: [], notice: notice };
  }
  try { hydrate_(events); } catch (err) { notice = notice || publicError_(err); }
  try { hydrate_(tenants); } catch (err) { notice = notice || publicError_(err); }
  var done = doneSet_();
  var ids = [];
  events.concat(tenants).forEach(function (row) {
    if (row.dealId && !done[String(row.dealId)] && ids.indexOf(String(row.dealId)) === -1) ids.push(String(row.dealId));
  });
  try {
    noteDoneIds_(ids).forEach(function (id) { done[String(id)] = true; });
  } catch (err) {}
  var cards = CheckinLogic.dedupeUpcoming(events, tenants, Object.keys(done));
  cards = cards.map(function (card) {
    return {
      id: card.id,
      dealId: card.dealId || '',
      contactId: card.contactId || '',
      eventId: card.eventId || '',
      name: card.name || '',
      firstName: card.firstName || '',
      lastName: card.lastName || '',
      location: card.location || '',
      studio: card.studio || '',
      moveInDate: card.moveInDate || '',
      tenantEntered: card.tenantEntered || '',
      source: card.source || '',
      label: card.label || '',
      proType: card.proType || ''
    };
  });
  return { ok: true, zohoConnected: true, upcoming: cards, notice: notice };
}

function submitCheckin(payload) {
  try {
    payload = payload || {};
    var form = payload.form || {};
    var name = CheckinLogic.displayName(form);
    var folder = ensureFolder({
      location: form.location,
      studio: form.studio,
      proName: name,
      folderId: payload.folderId || ''
    });
    if (!folder || folder.ok === false) {
      return { ok: false, error: (folder && folder.error) || 'Could not open the Drive folder.' };
    }
    (payload.photos || []).forEach(function (photo) {
      if (!photo || !photo.fileId) return;
      try { setFileDescription_(photo.fileId, photo.caption || ''); } catch (err) {}
    });
    var ownerBlob = dataUrlBlob_(payload.ownerSig, 'Owner Signature.png');
    var proBlob = dataUrlBlob_(payload.proSig, 'Pro Signature.png');
    var ownerFileId = '';
    var proFileId = '';
    if (ownerBlob) {
      try {
        ownerFileId = driveCreateFile_(folder.folderId, 'Owner Signature.png', 'image/png', ownerBlob.getBytes(), 'IMAGE Owner Signature').id;
      } catch (err) {}
    }
    if (proBlob) {
      try {
        proFileId = driveCreateFile_(folder.folderId, 'Pro Signature.png', 'image/png', proBlob.getBytes(), 'IMAGE Pro Signature').id;
      } catch (err) {}
    }
    var pdfBlob = buildChecklistPdf_(form, payload.photos || [], payload.video || null, ownerBlob, proBlob);
    var pdfFile = driveCreateFile_(folder.folderId, pdfBlob.getName(), 'application/pdf', pdfBlob.getBytes(), 'Studio Condition Checklist');
    var pdfUrl = pdfFile.webViewLink || fileUrl_(pdfFile.id);
    var tracker = { ok: false, warning: 'Tracker was not updated.' };
    try {
      tracker = writeTrackerLink_(form.location, name, form.studio, pdfUrl, form.moveInDate || '');
    } catch (err) {
      tracker = { ok: false, warning: publicError_(err) };
    }
    var equipmentText = CheckinLogic.equipmentSummary(CheckinLogic.currentEquipment(form, []), form.proType);
    var zoho = { ok: false, connected: false, notice: 'Zoho not connected' };
    try {
      zoho = zohoRecordCheckin_(form.dealId, form.contactId, pdfBlob, folder.folderUrl, pdfUrl, '', equipmentText);
    } catch (err) {
      zoho = { ok: false, connected: zohoConfigured_(), notice: publicError_(err) };
    }
    try {
      if (CheckinLogic.shouldWriteSnapshot(findNamed_(folder.folderId, 'checklist.json'))) {
        writeJsonNamed_(folder.folderId, 'checklist.json', {
          version: 1,
          savedAt: new Date().toISOString(),
          form: form,
          photos: payload.photos || [],
          video: payload.video || null,
          ownerFileId: ownerFileId,
          proFileId: proFileId
        });
      }
    } catch (err) {}
    try {
      appendLog_({
        dealId: form.dealId,
        contactId: form.contactId,
        location: form.location,
        studio: form.studio,
        proName: name,
        pdfUrl: pdfUrl,
        folderUrl: folder.folderUrl,
        pdfFileId: pdfFile.id,
        folderId: folder.folderId,
        equipment: equipmentText,
        moveIn: CheckinLogic.isoDateOnly ? CheckinLogic.isoDateOnly(form.moveInDate || '') : String(form.moveInDate || ''),
        moveInNote: tracker && tracker.moveIn ? (tracker.moveIn.warning || tracker.moveIn.status || '') : ''
      });
    } catch (err) {}
    return {
      ok: true,
      pdfUrl: pdfUrl,
      pdfName: pdfBlob.getName(),
      folderUrl: folder.folderUrl,
      folderName: folder.folderName,
      folderId: folder.folderId,
      tracker: tracker,
      zoho: zoho
    };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function submitUpdate(payload) {
  try {
    payload = payload || {};
    var update = payload.update || {};
    var name = update.name || '';
    var folder = ensureFolder({
      location: update.location,
      studio: update.studio,
      proName: name,
      folderId: payload.folderId || ''
    });
    if (!folder || folder.ok === false) {
      return { ok: false, error: (folder && folder.error) || 'Could not open the Drive folder.' };
    }
    (payload.photos || []).forEach(function (photo) {
      if (photo && photo.fileId) {
        try { setFileDescription_(photo.fileId, photo.caption || ''); } catch (err) {}
      }
    });
    var dateIso = CheckinLogic.isoDateOnly(update.date);
    var ownerBlob = dataUrlBlob_(payload.ownerSig, 'Update ' + dateIso + ' owner.png');
    var proBlob = dataUrlBlob_(payload.proSig, 'Update ' + dateIso + ' pro.png');
    var ownerFileId = '';
    var proFileId = '';
    if (ownerBlob) {
      ownerFileId = driveCreateFile_(folder.folderId, ownerBlob.getName(), 'image/png', ownerBlob.getBytes(), 'Update owner signature').id;
    }
    if (proBlob) {
      proFileId = driveCreateFile_(folder.folderId, proBlob.getName(), 'image/png', proBlob.getBytes(), 'Update pro signature').id;
    }
    var record = {
      date: dateIso,
      itemId: update.itemId,
      note: update.note || '',
      imageCaused: !!update.imageCaused,
      kind: update.kind || 'condition',
      changes: update.changes || [],
      photos: (payload.photos || []).map(function (photo) {
        return { fileId: photo.fileId, caption: photo.caption || '', name: photo.name || '' };
      }),
      ownerFileId: ownerFileId,
      proFileId: proFileId,
      savedAt: new Date().toISOString()
    };
    var stored = readJsonNamed_(folder.folderId, 'updates.json');
    var updates = (stored && stored.updates) ? stored.updates : [];
    updates = CheckinLogic.appendUpdate(updates, record);
    writeJsonNamed_(folder.folderId, 'updates.json', { updates: updates });

    var snap = readJsonNamed_(folder.folderId, 'checklist.json');
    var form = snap && snap.form;
    var origPhotos = (snap && snap.photos) || [];
    var video = snap && snap.video;
    var origOwner = null;
    var origPro = null;
    try { if (snap && snap.ownerFileId) origOwner = driveBlob_(snap.ownerFileId); } catch (err) {}
    try { if (snap && snap.proFileId) origPro = driveBlob_(snap.proFileId); } catch (err) {}
    if (!form) {
      form = CheckinLogic.blankChecklist({
        name: name,
        studio: update.studio,
        location: update.location,
        dealId: update.dealId || '',
        contactId: update.contactId || ''
      }, dateIso);
      form.notes = 'The original walkthrough file was kept and was not edited. This PDF adds later updates.';
    }
    var rendered = updates.map(function (item) {
      var copy = {
        date: item.date,
        itemId: item.itemId,
        note: item.note,
        imageCaused: item.imageCaused,
        kind: item.kind,
        changes: item.changes || [],
        photos: item.photos || []
      };
      try { if (item.ownerFileId) copy.ownerBlob = driveBlob_(item.ownerFileId); } catch (err) {}
      try { if (item.proFileId) copy.proBlob = driveBlob_(item.proFileId); } catch (err) {}
      return copy;
    });
    var canonical = CheckinLogic.pdfFileName(name, update.studio);
    var priorName = archiveCanonicalPdf_(folder.folderId, canonical, dateIso);
    var pdfBlob = buildChecklistPdf_(form, origPhotos, video, origOwner, origPro, rendered);
    var pdfFile = driveCreateFile_(folder.folderId, pdfBlob.getName(), 'application/pdf', pdfBlob.getBytes(), 'Studio Condition Checklist with updates');
    var pdfUrl = pdfFile.webViewLink || fileUrl_(pdfFile.id);
    var tracker = { ok: false, warning: 'Tracker was not updated.' };
    try {
      tracker = writeTrackerLink_(update.location, name, update.studio, pdfUrl);
    } catch (err) {
      tracker = { ok: false, warning: publicError_(err) };
    }
    var noteTitle = CheckinLogic.updateNoteTitle(dateIso);
    var equipmentText = CheckinLogic.equipmentSummary(CheckinLogic.currentEquipment(form, updates), form.proType);
    var zoho = { ok: false, connected: false, notice: 'Zoho not connected' };
    try {
      zoho = zohoRecordCheckin_(update.dealId, update.contactId, pdfBlob, folder.folderUrl, pdfUrl, noteTitle, equipmentText);
    } catch (err) {
      zoho = { ok: false, connected: zohoConfigured_(), notice: publicError_(err) };
    }
    try {
      appendUpdateRow_({
        dealId: update.dealId,
        contactId: update.contactId,
        location: update.location,
        studio: update.studio,
        proName: name,
        updateDate: dateIso,
        itemId: update.itemId,
        itemTitle: CheckinLogic.updateItemTitle(update.itemId),
        note: update.note || '',
        imageCaused: !!update.imageCaused,
        photoNames: (payload.photos || []).map(function (photo) { return photo.name; }).join(', '),
        pdfUrl: pdfUrl,
        folderId: folder.folderId
      });
      pointLogAtPdf_(update.dealId, update.location, update.studio, name, pdfUrl, pdfFile.id);
      writeEquipmentOnLog_(update.dealId, update.location, update.studio, name, equipmentText);
    } catch (err) {}
    return {
      ok: true,
      kind: 'update',
      pdfUrl: pdfUrl,
      pdfName: pdfBlob.getName(),
      priorName: priorName,
      folderUrl: folder.folderUrl,
      folderName: folder.folderName,
      folderId: folder.folderId,
      noteTitle: noteTitle,
      tracker: tracker,
      zoho: zoho
    };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function getMoveOut(payload) {
  try {
    payload = payload || {};
    var name = payload.name || '';
    var folder = ensureFolder({
      location: payload.location,
      studio: payload.studio,
      proName: name,
      folderId: payload.folderId || ''
    });
    if (!folder || folder.ok === false) return { ok: false, error: (folder && folder.error) || 'Could not open the Drive folder.' };
    var snap = readJsonNamed_(folder.folderId, 'checklist.json') || {};
    var stored = readJsonNamed_(folder.folderId, 'updates.json') || {};
    var form = snap.form || null;
    var updates = stored.updates || [];
    var issued = CheckinLogic.issuedEquipment(form || {}, updates);
    var photos = (snap.photos || []).map(function (photo) {
      return {
        itemId: photo.itemId || '',
        fileId: photo.fileId || '',
        caption: photo.caption || '',
        name: photo.name || '',
        thumb: thumbDataUrl_(photo.fileId)
      };
    });
    var filed = readJsonNamed_(folder.folderId, 'moveout.json');
    return {
      ok: true,
      folderId: folder.folderId,
      folderUrl: folder.folderUrl,
      form: form,
      updates: updates,
      issued: issued,
      photos: photos,
      moveOut: filed && filed.moveout ? filed.moveout : null,
      moveOutPdfUrl: filed && filed.pdfUrl || ''
    };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function submitMoveOut(payload) {
  try {
    payload = payload || {};
    var moveout = payload.moveout || {};
    var name = moveout.name || '';
    var folder = ensureFolder({
      location: moveout.location,
      studio: moveout.studio,
      proName: name,
      folderId: payload.folderId || ''
    });
    if (!folder || folder.ok === false) {
      return { ok: false, error: (folder && folder.error) || 'Could not open the Drive folder.' };
    }
    (payload.photos || []).forEach(function (photo) {
      if (photo && photo.fileId) {
        try { setFileDescription_(photo.fileId, photo.caption || ''); } catch (err) {}
      }
    });
    var dateIso = CheckinLogic.isoDateOnly(moveout.date);
    var ownerBlob = dataUrlBlob_(payload.ownerSig, 'Move-Out ' + dateIso + ' owner.png');
    var proBlob = moveout.noProSignature ? null : dataUrlBlob_(payload.proSig, 'Move-Out ' + dateIso + ' pro.png');
    if (ownerBlob) {
      try { driveCreateFile_(folder.folderId, ownerBlob.getName(), 'image/png', ownerBlob.getBytes(), 'Move-out owner signature'); } catch (err) {}
    }
    if (proBlob) {
      try { driveCreateFile_(folder.folderId, proBlob.getName(), 'image/png', proBlob.getBytes(), 'Move-out pro signature'); } catch (err) {}
    }
    var snap = readJsonNamed_(folder.folderId, 'checklist.json') || {};
    var moveInPhotos = (snap.photos || []).map(function (photo) {
      return { itemId: photo.itemId, fileId: photo.fileId, caption: photo.caption || '', name: photo.name || '' };
    });
    var pdfBlob = buildMoveOutPdf_(moveout, payload.photos || [], moveInPhotos, ownerBlob, proBlob);
    var pdfFile = driveCreateFile_(folder.folderId, pdfBlob.getName(), 'application/pdf', pdfBlob.getBytes(), 'Move-Out Checklist');
    var pdfUrl = pdfFile.webViewLink || fileUrl_(pdfFile.id);
    var summary = CheckinLogic.moveOutSummaryLine(moveout);
    try {
      writeJsonNamed_(folder.folderId, 'moveout.json', {
        version: 1,
        savedAt: new Date().toISOString(),
        moveout: moveout,
        photos: payload.photos || [],
        pdfUrl: pdfUrl,
        pdfFileId: pdfFile.id,
        summary: summary
      });
    } catch (err) {}
    var tracker = { ok: false, warning: 'Tracker was not updated.' };
    try {
      tracker = writeTrackerMoveOut_(moveout.location, name, moveout.studio, pdfUrl, dateIso);
    } catch (err) {
      tracker = { ok: false, warning: publicError_(err) };
    }
    var noteTitle = CheckinLogic.moveOutNoteTitle(dateIso);
    var zoho = { ok: false, connected: false, notice: 'Zoho not connected' };
    try {
      zoho = zohoRecordCheckin_(moveout.dealId, moveout.contactId, pdfBlob, folder.folderUrl, pdfUrl, noteTitle, '', summary + '\nKeys: ' + (CheckinLogic.keyLabel(moveout.keys) || ''));
    } catch (err) {
      zoho = { ok: false, connected: zohoConfigured_(), notice: publicError_(err) };
    }
    var folderMove = { moved: false, warning: '' };
    try {
      folderMove = moveToFormerPros_(moveout.location, folder.folderId, moveout.studio);
    } catch (err) {
      console.warn('Pro Check-In former-pros move failed: ' + err);
      folderMove = { moved: false, warning: formerProsWarning_() };
    }
    try {
      appendLog_({
        dealId: moveout.dealId,
        contactId: moveout.contactId,
        location: moveout.location,
        studio: moveout.studio,
        proName: name,
        pdfUrl: pdfUrl,
        folderUrl: folder.folderUrl,
        pdfFileId: pdfFile.id,
        folderId: folder.folderId,
        type: 'move-out',
        moveOut: dateIso,
        summary: summary,
        folderMove: folderMove.moved ? (folderMove.path || 'moved') : (folderMove.warning || 'not moved')
      });
    } catch (err) {}
    return {
      ok: true,
      kind: 'moveout',
      pdfUrl: pdfUrl,
      pdfName: pdfBlob.getName(),
      folderUrl: folder.folderUrl,
      folderName: folder.folderName,
      folderId: folder.folderId,
      noteTitle: noteTitle,
      summary: summary,
      tracker: tracker,
      zoho: zoho,
      folderMove: folderMove,
      formerWarning: folderMove.moved ? '' : (folderMove.warning || formerProsWarning_())
    };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function checkinDoctor() {
  var lines = doctorLines_(true);
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}

function doctorLines_(verify) {
  var props = PropertiesService.getScriptProperties();
  var keys = [
    'GEMINI_API_KEY',
    'ZOHO_CLIENT_ID',
    'ZOHO_CLIENT_SECRET',
    'ZOHO_REFRESH_TOKEN',
    'ZOHO_DC',
    'CHECKIN_LOG_SHEET_ID',
    'CHECKIN_TENANT_STAGE',
    'CHECKIN_MOVEIN_FIELD'
  ];
  var lines = keys.map(function (key) {
    return key + ': ' + (props.getProperty(key) ? 'set' : 'missing');
  });
  if (props.getProperty('CHECKIN_TENANT_STAGE')) {
    lines.push('Tenant stage actual value: ' + props.getProperty('CHECKIN_TENANT_STAGE'));
  }
  if (props.getProperty('CHECKIN_TENANT_STAGE_CHOICES')) {
    lines.push('Deal Stage choices seen: ' + props.getProperty('CHECKIN_TENANT_STAGE_CHOICES'));
  }
  if (props.getProperty('CHECKIN_MOVEIN_FIELD')) {
    lines.push('Move-in field: ' + props.getProperty('CHECKIN_MOVEIN_FIELD') + ' = ' + (props.getProperty('CHECKIN_MOVEIN_VALUE') || ''));
  }
  if (verify && zohoConfigured_()) {
    try {
      props.deleteProperty('CHECKIN_TENANT_STAGE');
      lines.push('Verified Tenant stage: ' + resolveTenantStage_());
    } catch (err) {
      lines.push('Stage check: ' + publicError_(err));
    }
    try {
      props.deleteProperty('CHECKIN_MOVEIN_FIELD');
      lines.push('Verified move-in field: ' + resolveMoveInField_());
    } catch (err) {
      lines.push('Move-in field check: ' + publicError_(err));
    }
  }
  return lines;
}

function setupBody_(params) {
  var redirect = '';
  try { redirect = ScriptApp.getService().getUrl(); } catch (err) { redirect = ''; }
  var auth = '';
  try { auth = zohoAuthUrl_(); } catch (err) { auth = ''; }
  var lines = [];
  try { lines = doctorLines_(params.verify === '1'); } catch (err) { lines = [publicError_(err)]; }
  var list = lines.map(function (line) { return '<li>' + escHtml_(line) + '</li>'; }).join('');
  // Google serves this page inside a sandboxed iframe (script.googleusercontent.com).
  // Zoho's login refuses to load in a frame, so the authorize link must open a new
  // top-level tab. The sandbox allows popups (allow-popups-to-escape-sandbox).
  var authBlock = auth
    ? '<p><a href="' + escHtml_(auth) + '" target="_blank" rel="noopener">Authorize Zoho as Elizabeth</a></p>' +
      '<p style="font-size:14px">Opens the Zoho sign-in in a new tab.</p>'
    : '<p>Add ZOHO_CLIENT_ID before the authorize link can be built.</p>';
  return '<ol>' +
    '<li>In Zoho API Console, create a Server-based client. Elizabeth signs in with the CRM account that owns the Deals.</li>' +
    '<li>Set the redirect URI to the web app URL below, exactly, with no query string.</li>' +
    '<li>Put the client id, client secret, and <code>com</code> into Script Properties ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, and ZOHO_DC.</li>' +
    '<li>Open the authorize link and approve every CRM scope it asks for.</li>' +
    '<li>Come back here with <code>?page=setup&amp;verify=1</code> and confirm the Stage value is Tenant.</li>' +
    '</ol>' +
    '<p><b>Redirect URI</b><br>' + escHtml_(redirect) + '</p>' +
    authBlock +
    '<p><a href="?page=setup&amp;verify=1">Verify the Tenant stage and Move In Day field</a></p>' +
    '<p><a href="?page=setup&amp;reset=1">Forget the cached stage name and detect it again</a></p>' +
    '<ul>' + list + '</ul>' +
    '<p>If Zoho does not return to this page, copy the <code>code</code> from the URL and run <code>saveZohoRefreshFromCode</code> in the Apps Script editor.</p>';
}

function pageShell_(title, body) {
  return '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escHtml_(title) + '</title>' +
    '<style>body{font-family:Montserrat,Helvetica,Arial,sans-serif;margin:24px;color:#010101;max-width:640px}a{color:#DD1D8A}code{font-size:14px}</style></head><body>' +
    '<p style="font-weight:800;letter-spacing:.08em;color:#ED3A97">IMAGE STUDIOS</p><h1>' + escHtml_(title) + '</h1>' +
    body + '</body></html>';
}

function publicError_(err) {
  var msg = String(err && err.message ? err.message : err || 'Something went wrong');
  msg = msg.replace(/key=[^&\s]+/gi, 'key=REDACTED');
  msg = msg.replace(/Zoho-oauthtoken\s+\S+/gi, 'Zoho-oauthtoken REDACTED');
  msg = msg.replace(/Bearer\s+\S+/gi, 'Bearer REDACTED');
  msg = msg.replace(/refresh_token[=:]\s*\S+/gi, 'refresh_token=REDACTED');
  msg = msg.replace(/client_secret[=:]\s*\S+/gi, 'client_secret=REDACTED');
  msg = msg.replace(/AIza[\w-]{20,}/g, 'REDACTED');
  return msg.slice(0, 300);
}

function parseJson_(text) {
  if (!text) return {};
  try { return JSON.parse(text); } catch (err) { return {}; }
}

function escHtml_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function concatBlobs_(blobs) {
  var all = [];
  blobs.forEach(function (blob) {
    var bytes = blob.getBytes();
    for (var i = 0; i < bytes.length; i++) all.push(bytes[i]);
  });
  return Utilities.newBlob(all);
}
