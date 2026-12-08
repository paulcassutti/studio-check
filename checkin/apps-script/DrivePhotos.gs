/* Drive folders live under each location's 03 Operations folder:
   STJ 1jdsEVt3gVcIwtQg89JCG31o4bZD0wuZS
   JAX 1Hxe81DlrYrcDlfNIpINS6sdkHSraFW-n
   Each gets a "Pro Check-In Photos" folder, then one folder per Pro. */

function folderUrl_(id) {
  return 'https://drive.google.com/drive/folders/' + id;
}

function fileUrl_(id) {
  return 'https://drive.google.com/file/d/' + id + '/view';
}

function driveAdvanced_() {
  return typeof Drive !== 'undefined' && Drive.Files && Drive.Files.list && Drive.Files.create;
}

function driveList_(parentId) {
  if (driveAdvanced_()) {
    var files = [];
    var token = null;
    var page = 0;
    do {
      var opts = {
        q: "'" + parentId + "' in parents and trashed = false",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
        corpora: 'allDrives',
        fields: 'nextPageToken, files(id,name,mimeType,webViewLink)',
        pageSize: 200
      };
      if (token) opts.pageToken = token;
      var res = Drive.Files.list(opts);
      files = files.concat(res.files || []);
      token = res.nextPageToken;
      page++;
    } while (token && page < 5);
    return files;
  }
  var folder = DriveApp.getFolderById(parentId);
  var out = [];
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    out.push({ id: sub.getId(), name: sub.getName(), mimeType: 'application/vnd.google-apps.folder', webViewLink: sub.getUrl() });
  }
  var kids = folder.getFiles();
  while (kids.hasNext()) {
    var file = kids.next();
    out.push({ id: file.getId(), name: file.getName(), mimeType: file.getMimeType(), webViewLink: file.getUrl() });
  }
  return out;
}

function findOrCreateFolder_(parentId, name) {
  var kids = driveList_(parentId);
  for (var i = 0; i < kids.length; i++) {
    if (kids[i].name === name && kids[i].mimeType === 'application/vnd.google-apps.folder') return kids[i];
  }
  if (driveAdvanced_()) {
    return Drive.Files.create({
      name: name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId]
    }, null, { supportsAllDrives: true, fields: 'id,name,mimeType,webViewLink' });
  }
  var created = DriveApp.getFolderById(parentId).createFolder(name);
  return { id: created.getId(), name: created.getName(), mimeType: 'application/vnd.google-apps.folder', webViewLink: created.getUrl() };
}

function ensureFolder(payload) {
  try {
    payload = payload || {};
    var spec = CheckinLogic.locationByCode(payload.location);
    if (!spec) return { ok: false, error: 'Choose JAX or STJ.' };
    var photos = findOrCreateFolder_(spec.parentFolderId, CheckinLogic.PHOTOS_FOLDER_NAME);
    var name = CheckinLogic.folderName(payload.location, payload.studio, payload.proName);
    if (payload.folderId) {
      try {
        if (driveAdvanced_()) {
          Drive.Files.update({ name: name }, payload.folderId, null, { supportsAllDrives: true });
        } else {
          DriveApp.getFolderById(payload.folderId).setName(name);
        }
        return { ok: true, folderId: payload.folderId, folderUrl: folderUrl_(payload.folderId), folderName: name };
      } catch (err) {}
    }
    var folder = findOrCreateFolder_(photos.id, name);
    return {
      ok: true,
      folderId: folder.id,
      folderUrl: folder.webViewLink || folderUrl_(folder.id),
      folderName: name
    };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function uploadFile(payload) {
  try {
    payload = payload || {};
    if (payload.fileId && !payload.base64) {
      setFileDescription_(payload.fileId, payload.description || '');
      return { ok: true, fileId: payload.fileId, url: fileUrl_(payload.fileId) };
    }
    if (!payload.base64 || !payload.folderId) return { ok: false, error: 'Missing photo data.' };
    var bytes = Utilities.base64Decode(payload.base64);
    var file = driveCreateFile_(payload.folderId, payload.name || 'photo.jpg', payload.mime || 'application/octet-stream', bytes, payload.description || '');
    return { ok: true, fileId: file.id, url: file.webViewLink || fileUrl_(file.id) };
  } catch (err) {
    return { ok: false, error: publicError_(err) };
  }
}

function driveCreateFile_(folderId, name, mime, bytes, description) {
  var blob = Utilities.newBlob(bytes, mime, name);
  if (driveAdvanced_()) {
    return Drive.Files.create({
      name: name,
      parents: [folderId],
      description: description || ''
    }, blob, { supportsAllDrives: true, fields: 'id,name,webViewLink' });
  }
  var file = DriveApp.getFolderById(folderId).createFile(blob);
  if (description) file.setDescription(description);
  return { id: file.getId(), name: file.getName(), webViewLink: file.getUrl() };
}

function setFileDescription_(fileId, description) {
  if (!fileId) return;
  if (driveAdvanced_()) {
    Drive.Files.update({ description: description || '' }, fileId, null, { supportsAllDrives: true });
    return;
  }
  DriveApp.getFileById(fileId).setDescription(description || '');
}

function driveBlob_(fileId) {
  try {
    if (driveAdvanced_()) return Drive.Files.get(fileId, { supportsAllDrives: true, alt: 'media' });
  } catch (err) {}
  return DriveApp.getFileById(fileId).getBlob();
}

function listCheckinFolders_(location) {
  var spec = CheckinLogic.locationByCode(location);
  if (!spec) return [];
  var parents = driveList_(spec.parentFolderId);
  var photos = null;
  for (var i = 0; i < parents.length; i++) {
    if (parents[i].name === CheckinLogic.PHOTOS_FOLDER_NAME && parents[i].mimeType === 'application/vnd.google-apps.folder') {
      photos = parents[i];
    }
  }
  if (!photos) return [];
  return driveList_(photos.id).filter(function (file) {
    return file.mimeType === 'application/vnd.google-apps.folder';
  }).map(function (file) {
    return { id: file.id, name: file.name, url: file.webViewLink || folderUrl_(file.id) };
  });
}

function matchProFolder_(folders, location, studio, name) {
  var exact = CheckinLogic.folderName(location, studio, name).toUpperCase();
  var last = CheckinLogic.lastName(name).toUpperCase();
  var hits = (folders || []).filter(function (folder) {
    if (String(folder.name || '').toUpperCase() === exact) return true;
    var m = /^(JAX|STJ)\s+Suite\s+(.+)\s+-\s+(.+)$/i.exec(folder.name || '');
    if (!m) return false;
    if (m[1].toUpperCase() !== String(location || '').toUpperCase()) return false;
    if (m[3].toUpperCase() !== last) return false;
    return CheckinLogic.studiosCompatible(studio, m[2]);
  });
  if (!hits.length) return null;
  for (var i = 0; i < hits.length; i++) {
    if (String(hits[i].name).toUpperCase() === exact) return hits[i];
  }
  return hits.length === 1 ? hits[0] : null;
}

function pdfInFolder_(folderId) {
  var files = driveList_(folderId);
  var hit = null;
  for (var i = 0; i < files.length; i++) {
    var pdfName = files[i].name || '';
    if (files[i].mimeType === 'application/pdf' && /studio condition checklist/i.test(pdfName) && pdfName.indexOf('(original') === -1) hit = files[i];
  }
  return hit ? (hit.webViewLink || fileUrl_(hit.id)) : '';
}

function findNamed_(folderId, name) {
  var files = driveList_(folderId);
  for (var i = 0; i < files.length; i++) {
    if (files[i].name === name) return files[i];
  }
  return null;
}

function readJsonNamed_(folderId, name) {
  var file = findNamed_(folderId, name);
  if (!file) return null;
  try {
    return JSON.parse(driveBlob_(file.id).getDataAsString() || '');
  } catch (err) {
    return null;
  }
}

function writeJsonNamed_(folderId, name, obj) {
  var bytes = Utilities.newBlob(JSON.stringify(obj), 'application/json', name).getBytes();
  var existing = findNamed_(folderId, name);
  if (existing) {
    if (driveAdvanced_()) {
      Drive.Files.update({}, existing.id, Utilities.newBlob(bytes, 'application/json', name), { supportsAllDrives: true });
    } else {
      DriveApp.getFileById(existing.id).setContent(JSON.stringify(obj));
    }
    return existing.id;
  }
  var created = driveCreateFile_(folderId, name, 'application/json', bytes, name);
  return created.id;
}

function thumbDataUrl_(fileId) {
  if (!fileId) return '';
  try {
    var res = UrlFetchApp.fetch('https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w240', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return '';
    var blob = res.getBlob();
    var bytes = blob.getBytes();
    if (!bytes || bytes.length > 120000) return '';
    var mime = blob.getContentType() || 'image/jpeg';
    return 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes);
  } catch (err) {
    return '';
  }
}

/* Contributor on a shared drive can add files but cannot move them.
   Content manager (or Manager) is required for this move. */
function moveToFormerPros_(location, folderId, studio) {
  var spec = CheckinLogic.locationByCode(location);
  if (!spec || !folderId) return { moved: false, warning: formerProsWarning_() };
  var photos = findOrCreateFolder_(spec.parentFolderId, CheckinLogic.PHOTOS_FOLDER_NAME);
  var former = findOrCreateFolder_(photos.id, CheckinLogic.FORMER_PROS_FOLDER);
  var suite = findOrCreateFolder_(former.id, CheckinLogic.formerSuiteName(studio));
  var path = CheckinLogic.PHOTOS_FOLDER_NAME + '/' + CheckinLogic.FORMER_PROS_FOLDER + '/' + suite.name;
  if (driveAdvanced_()) {
    var meta = Drive.Files.get(folderId, { supportsAllDrives: true, fields: 'id,parents' });
    var parents = meta.parents || [];
    if (parents.indexOf(suite.id) !== -1) return { moved: true, path: path };
    Drive.Files.update({}, folderId, null, {
      addParents: suite.id,
      removeParents: parents.join(','),
      supportsAllDrives: true,
      fields: 'id,parents'
    });
  } else {
    DriveApp.getFolderById(folderId).moveTo(DriveApp.getFolderById(suite.id));
  }
  return { moved: true, path: path };
}

function formerProsWarning_() {
  return "Saved. Couldn't move folder to Former Pros (needs Content manager access)";
}

function archiveCanonicalPdf_(folderId, canonicalName, isoDate) {
  var existing = findNamed_(folderId, canonicalName);
  if (!existing) return '';
  var names = driveList_(folderId).map(function (file) { return file.name; });
  var prior = CheckinLogic.priorPdfName(canonicalName, isoDate, names);
  if (driveAdvanced_()) {
    Drive.Files.update({ name: prior }, existing.id, null, { supportsAllDrives: true });
  } else {
    DriveApp.getFileById(existing.id).setName(prior);
  }
  return prior;
}
