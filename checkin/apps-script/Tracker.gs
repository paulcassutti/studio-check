/* Onboarding trackers are transposed: column B holds row labels
   (Studio #, Name, Rented?), and each Pro is a column.
   STJ sheet 1H2Agij4eypcqPYxBqSgxPdI-rIbtwpA4inMDFfngLDg tab MAIN.
   JAX sheet 1kbjTA9Ypeo13L7SlVbv92UBtauXyQCH76aFNb4CILNc tab Sheet1.

   The Check-In Checklist row is appended at the bottom when it is missing.
   Inserting in the middle would shift rent formulas such as =C34*52.
   A submit writes only that Pro's cell. Other cells are not touched.
   No match, or two equal matches, writes nothing and returns a warning.

   104 matches 104A when the name also matches, so Zoho's 104 can land on
   Mirabela Coats in 104A without touching Joey Nin in 104. */

function getDirectory(location) {
  try {
    return buildDirectory_(location);
  } catch (err) {
    return { ok: false, location: location || '', rows: [], notice: publicError_(err) };
  }
}

function buildDirectory_(location) {
  var spec = CheckinLogic.locationByCode(location);
  if (!spec) return { ok: false, location: location || '', rows: [], notice: 'Choose JAX or STJ.' };
  var pack = readTracker_(location);
  var rows = CheckinLogic.directoryRows(pack.columns);
  var logs = [];
  try { logs = logRows_(); } catch (err) { logs = []; }
  var folders = [];
  try { folders = listCheckinFolders_(location); } catch (err) { folders = []; }
  rows.forEach(function (row) {
    var folder = matchProFolder_(folders, location, row.studio, row.name);
    if (folder) {
      row.folderId = folder.id;
      row.folderUrl = row.folderUrl || folder.url;
      if (!row.pdfUrl) {
        try { row.pdfUrl = pdfInFolder_(folder.id) || ''; } catch (err) { row.pdfUrl = row.pdfUrl || ''; }
      }
    }
    var logged = matchLog_(logs, location, row.studio, row.name);
    if (logged) {
      if (!row.pdfUrl && logged.pdfUrl) row.pdfUrl = String(logged.pdfUrl);
      if (logged.folderUrl && !row.folderUrl) row.folderUrl = String(logged.folderUrl);
      if (!row.dealId && logged.dealId) row.dealId = logged.dealId;
      if (!row.contactId && logged.contactId) row.contactId = logged.contactId;
      if (!row.folderId && logged.folderId) row.folderId = logged.folderId;
    }
    var moved = matchMoveOut_(logs, location, row.studio, row.name);
    if (moved) {
      row.movedOut = true;
      row.moveOutDate = moved.moveOutDate || row.moveOutDate || '';
      row.moveOutPdfUrl = moved.pdfUrl || row.moveOutPdfUrl || '';
    }
    row.checkedIn = !!(row.pdfUrl || row.folderUrl);
  });
  return { ok: true, location: location, rows: rows };
}

function readTracker_(location) {
  var spec = CheckinLogic.locationByCode(location);
  var sheet = SpreadsheetApp.openById(spec.sheetId).getSheetByName(spec.tab);
  if (!sheet) throw new Error('Tab ' + spec.tab + ' was not found.');
  var range = sheet.getDataRange();
  var values = range.getValues();
  var formulas = range.getFormulas();
  if (!values.length) throw new Error('The tracker is empty.');
  var labelCol = detectLabelCol_(values);
  var labels = values.map(function (row) { return row[labelCol]; });
  var found = CheckinLogic.trackerLabelRows(labels);
  if (found.studio < 0 || found.name < 0) throw new Error('Could not find Studio # and Name on ' + spec.tab + '.');
  var columns = [];
  for (var c = 0; c < values[0].length; c++) {
    if (c === labelCol) continue;
    var pdf = '';
    if (found.checkin >= 0) {
      pdf = CheckinLogic.extractHyperlink(formulas[found.checkin][c]) || CheckinLogic.extractHyperlink(values[found.checkin][c]);
    }
    var moveOutPdf = '';
    if (found.moveOut >= 0) {
      moveOutPdf = CheckinLogic.extractHyperlink(formulas[found.moveOut][c]) || CheckinLogic.extractHyperlink(values[found.moveOut][c]);
    }
    var moveOutRaw = found.moveOutDate >= 0 ? values[found.moveOutDate][c] : '';
    var moveOutDate = readTrackerDate_(moveOutRaw, spreadsheetZone_(sheet));
    columns.push({
      column: c + 1,
      studio: values[found.studio][c],
      name: values[found.name][c],
      rented: found.rented >= 0 ? values[found.rented][c] : '',
      pdfUrl: pdf,
      movedOut: !!(moveOutPdf || CheckinLogic.clean(moveOutDate)),
      moveOutDate: CheckinLogic.clean(moveOutDate),
      moveOutPdfUrl: moveOutPdf
    });
  }
  return { sheet: sheet, labelCol: labelCol + 1, rows: found, columns: columns };
}

function detectLabelCol_(values) {
  var best = 1;
  var bestScore = -1;
  var width = Math.min(values[0].length, 4);
  for (var c = 0; c < width; c++) {
    var labels = values.map(function (row) { return row[c]; });
    var info = CheckinLogic.trackerLabelRows(labels);
    var score = (info.studio >= 0 ? 2 : 0) + (info.name >= 0 ? 2 : 0) + (info.rented >= 0 ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/* moveInIso is passed only by a first check-in (not by updates). It fills the
   Pro's "Move-In Date" cell when blank, leaves a matching date alone, and never
   overwrites a different value: that case is returned as a warning and logged. */
function writeTrackerLink_(location, proName, studio, pdfUrl, moveInIso) {
  var pack = readTracker_(location);
  var match = CheckinLogic.findTrackerColumn(pack.columns, proName, studio);
  if (!match.ok) {
    return {
      ok: false,
      warning: match.reason === 'ambiguous'
        ? 'More than one tracker column matches this name and studio. Nothing was written.'
        : 'No tracker column matches this name and studio. Nothing was written.'
    };
  }
  var sheet = pack.sheet;
  var rowIndex;
  if (pack.rows.checkin >= 0) {
    rowIndex = pack.rows.checkin + 1;
  } else {
    rowIndex = sheet.getLastRow() + 1;
    sheet.getRange(rowIndex, pack.labelCol).setValue(CheckinLogic.CHECKIN_ROW_LABEL);
  }
  var fresh = sheet.getRange(pack.rows.name >= 0 ? pack.rows.name + 1 : rowIndex, match.column.column).getValue();
  if (pack.rows.name >= 0 && !CheckinLogic.namesMatch(proName, fresh)) {
    return { ok: false, warning: 'The tracker column changed before the link was written. Nothing was written.' };
  }
  var safeUrl = String(pdfUrl || '').replace(/"/g, '');
  sheet.getRange(rowIndex, match.column.column).setFormula('=HYPERLINK("' + safeUrl + '","Open checklist")');
  var moveIn = moveInIso ? writeTrackerMoveIn_(sheet, pack.rows.moveIn, match.column.column, moveInIso, location, proName) : null;
  return {
    ok: true,
    name: String(match.column.name),
    studio: String(match.column.studio),
    cell: sheet.getRange(rowIndex, match.column.column).getA1Notation(),
    moveIn: moveIn,
    moveInWarning: moveIn && moveIn.warning ? moveIn.warning : ''
  };
}

function spreadsheetZone_(sheet) {
  try {
    var zone = sheet.getParent().getSpreadsheetTimeZone();
    if (zone) return zone;
  } catch (err) {}
  return Session.getScriptTimeZone();
}

function readTrackerDate_(raw, zone) {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, zone, 'yyyy-MM-dd');
  }
  return String(raw == null ? '' : raw);
}

/* Parse MM/dd/yyyy in the spreadsheet's zone. new Date(y, m-1, d) is midnight
   in the script zone (New York). A sheet two hours behind then shows the
   previous calendar day, which is how 07-Dec-2026 became 12/06/2026. */
function writeTrackerDate_(cell, iso, zone) {
  var text = CheckinLogic.trackerDateText(iso);
  if (!text) return;
  cell.setValue(Utilities.parseDate(text, zone, 'MM/dd/yyyy'));
}

function writeTrackerMoveIn_(sheet, moveInRow, column, moveInIso, location, proName, rowLabel) {
  var label = rowLabel || 'Move-In Date';
  if (moveInRow == null || moveInRow < 0) {
    return { status: 'missing-row', warning: 'The tracker has no ' + label + ' row, so the date was not written.' };
  }
  var zone = spreadsheetZone_(sheet);
  var cell = sheet.getRange(moveInRow + 1, column);
  var raw = cell.getValue();
  var existing = readTrackerDate_(raw, zone);
  var decision = CheckinLogic.moveInDecision(existing, moveInIso);
  var a1 = cell.getA1Notation();
  if (decision === 'write') {
    writeTrackerDate_(cell, moveInIso, zone);
    return { status: 'written', cell: a1 };
  }
  if (decision === 'conflict') {
    var shown = cell.getDisplayValue();
    var msg = label + ' on the ' + location + ' tracker (' + a1 + ') already says ' + shown +
      ', not ' + CheckinLogic.formatPdfDate(moveInIso) + '. It was left as is.';
    console.warn('Pro Check-In move-in date conflict: ' + proName + ' ' + msg);
    return { status: 'conflict', cell: a1, existing: shown, warning: msg };
  }
  return { status: decision, cell: a1 };
}

function writeTrackerMoveOut_(location, proName, studio, pdfUrl, dateIso) {
  ensureMoveOutRows_(location);
  var pack = readTracker_(location);
  var match = CheckinLogic.findTrackerColumn(pack.columns, proName, studio);
  if (!match.ok) {
    return {
      ok: false,
      warning: match.reason === 'ambiguous'
        ? 'More than one tracker column matches this name and studio. Nothing was written.'
        : 'No tracker column matches this name and studio. Nothing was written.'
    };
  }
  var sheet = pack.sheet;
  var column = match.column.column;
  var dateResult = writeTrackerMoveIn_(sheet, pack.rows.moveOutDate, column, dateIso, location, proName, CheckinLogic.MOVEOUT_DATE_LABEL);
  var link = writeTrackerLinkCell_(sheet, pack.rows.moveOut, column, pdfUrl, location, 'Open move-out');
  var warning = '';
  if (dateResult && dateResult.warning) warning = dateResult.warning;
  if (link && link.warning) warning = warning ? warning + ' ' + link.warning : link.warning;
  return {
    ok: true,
    name: String(match.column.name),
    studio: String(match.column.studio),
    moveOutDate: dateResult,
    moveOutLink: link,
    warning: warning
  };
}

function ensureMoveOutRows_(location) {
  var pack = readTracker_(location);
  var sheet = pack.sheet;
  insertLabelAfter_(sheet, pack.labelCol, pack.rows.moveIn, pack.rows.moveOutDate, CheckinLogic.MOVEOUT_DATE_LABEL);
  pack = readTracker_(location);
  sheet = pack.sheet;
  insertLabelAfter_(sheet, pack.labelCol, pack.rows.checkin, pack.rows.moveOut, CheckinLogic.MOVEOUT_ROW_LABEL);
}

function insertLabelAfter_(sheet, labelCol, afterIndex, existingIndex, label) {
  if (existingIndex >= 0) return;
  if (afterIndex >= 0) {
    sheet.insertRowAfter(afterIndex + 1);
    sheet.getRange(afterIndex + 2, labelCol).setValue(label);
    return;
  }
  var rowIndex = sheet.getLastRow() + 1;
  sheet.getRange(rowIndex, labelCol).setValue(label);
}

function writeTrackerLinkCell_(sheet, rowIndex, column, pdfUrl, location, linkText) {
  if (rowIndex == null || rowIndex < 0) {
    return { status: 'missing-row', warning: 'The tracker has no Move-Out Checklist row, so the link was not written.' };
  }
  var cell = sheet.getRange(rowIndex + 1, column);
  var existing = cell.getFormula() || cell.getValue();
  var decision = CheckinLogic.linkDecision(existing, pdfUrl);
  var a1 = cell.getA1Notation();
  if (decision === 'write') {
    var safeUrl = String(pdfUrl || '').replace(/"/g, '');
    cell.setFormula('=HYPERLINK("' + safeUrl + '","' + linkText + '")');
    return { status: 'written', cell: a1 };
  }
  if (decision === 'conflict') {
    var msg = 'The ' + location + ' tracker cell ' + a1 + ' already has a different link. It was left as is.';
    console.warn('Pro Check-In move-out link conflict: ' + msg);
    return { status: 'conflict', cell: a1, warning: msg };
  }
  return { status: decision, cell: a1 };
}

function sameLogPerson_(row, location, studio, name) {
  if (String(row.location || '').toUpperCase() !== String(location || '').toUpperCase()) return false;
  if (!CheckinLogic.namesMatch(name, row.proName)) return false;
  return CheckinLogic.studiosCompatible(studio, row.studio);
}

function matchLog_(logs, location, studio, name) {
  var hit = null;
  (logs || []).forEach(function (row) {
    if (String(row.type || '').toLowerCase() === 'move-out') return;
    if (!sameLogPerson_(row, location, studio, name)) return;
    hit = row;
  });
  return hit;
}

function matchMoveOut_(logs, location, studio, name) {
  var hit = null;
  (logs || []).forEach(function (row) {
    if (String(row.type || '').toLowerCase() !== 'move-out') return;
    if (!sameLogPerson_(row, location, studio, name)) return;
    hit = row;
  });
  return hit;
}

function openLog_() {
  var id = PropertiesService.getScriptProperties().getProperty('CHECKIN_LOG_SHEET_ID');
  if (!id) return null;
  try { return SpreadsheetApp.openById(id).getSheets()[0]; }
  catch (err) { return null; }
}

function logSheet_() {
  var existing = openLog_();
  if (existing) return existing;
  var ss = SpreadsheetApp.create('IMAGE Pro Check-In Log');
  var sheet = ss.getSheets()[0];
  sheet.appendRow(['timestamp', 'dealId', 'contactId', 'location', 'studio', 'proName', 'pdfUrl', 'folderUrl', 'pdfFileId', 'folderId']);
  sheet.setFrozenRows(1);
  PropertiesService.getScriptProperties().setProperty('CHECKIN_LOG_SHEET_ID', ss.getId());
  return sheet;
}

function appendLog_(row) {
  logSheet_().appendRow([
    new Date().toISOString(),
    row.dealId || '',
    row.contactId || '',
    row.location || '',
    String(row.studio || ''),
    row.proName || '',
    row.pdfUrl || '',
    row.folderUrl || '',
    row.pdfFileId || '',
    row.folderId || '',
    row.equipment || '',
    row.moveIn || '',
    row.moveInNote || ''
  ]);
  var sheet = logSheet_();
  if (sheet.getRange(1, 11).getValue() !== 'equipment') sheet.getRange(1, 11).setValue('equipment');
  if (sheet.getRange(1, 12).getValue() !== 'moveInDate') sheet.getRange(1, 12).setValue('moveInDate');
  if (sheet.getRange(1, 13).getValue() !== 'moveInTracker') sheet.getRange(1, 13).setValue('moveInTracker');
  var last = sheet.getLastRow();
  if (sheet.getRange(1, 14).getValue() !== 'type') sheet.getRange(1, 14).setValue('type');
  if (row.type) sheet.getRange(last, 14).setValue(row.type);
  if (sheet.getRange(1, 15).getValue() !== 'moveOutDate') sheet.getRange(1, 15).setValue('moveOutDate');
  if (row.moveOut) sheet.getRange(last, 15).setValue(row.moveOut);
  if (sheet.getRange(1, 16).getValue() !== 'summary') sheet.getRange(1, 16).setValue('summary');
  if (row.summary) sheet.getRange(last, 16).setValue(row.summary);
  if (sheet.getRange(1, 17).getValue() !== 'folderMove') sheet.getRange(1, 17).setValue('folderMove');
  if (row.folderMove) sheet.getRange(last, 17).setValue(row.folderMove);
}

function logRows_() {
  var sheet = openLog_();
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  var headers = (values[0] || []).map(function (cell) { return String(cell || ''); });
  var typeCol = headers.indexOf('type');
  var moveOutCol = headers.indexOf('moveOutDate');
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    rows.push({
      dealId: values[i][1] ? String(values[i][1]) : '',
      contactId: values[i][2] ? String(values[i][2]) : '',
      location: values[i][3],
      studio: values[i][4],
      proName: values[i][5],
      pdfUrl: values[i][6],
      folderUrl: values[i][7],
      folderId: values[i][9] ? String(values[i][9]) : '',
      type: typeCol >= 0 ? String(values[i][typeCol] || '') : '',
      moveOutDate: moveOutCol >= 0 ? String(values[i][moveOutCol] || '') : ''
    });
  }
  return rows;
}

function updatesSheet_() {
  var parent = logSheet_().getParent();
  var sheet = parent.getSheetByName('Updates');
  if (!sheet) {
    sheet = parent.insertSheet('Updates');
    sheet.appendRow(['timestamp', 'dealId', 'contactId', 'location', 'studio', 'proName', 'updateDate', 'itemId', 'itemTitle', 'note', 'imageCaused', 'photoNames', 'pdfUrl', 'folderId']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function appendUpdateRow_(row) {
  updatesSheet_().appendRow([
    new Date().toISOString(),
    row.dealId || '',
    row.contactId || '',
    row.location || '',
    String(row.studio || ''),
    row.proName || '',
    row.updateDate || '',
    row.itemId || '',
    row.itemTitle || '',
    row.note || '',
    row.imageCaused ? 'yes' : '',
    row.photoNames || '',
    row.pdfUrl || '',
    row.folderId || ''
  ]);
}

/* Points the latest check-in log row at the current PDF. Does not rewrite the walkthrough answers. */
function pointLogAtPdf_(dealId, location, studio, proName, pdfUrl, pdfFileId) {
  var sheet = openLog_();
  if (!sheet) return;
  var values = sheet.getDataRange().getValues();
  var hit = 0;
  for (var i = 1; i < values.length; i++) {
    var rowDeal = values[i][1] ? String(values[i][1]) : '';
    var sameDeal = dealId && rowDeal === String(dealId);
    if (logType_(values, i) === 'move-out') continue;
    var samePerson = CheckinLogic.namesMatch(proName, values[i][5]) &&
      CheckinLogic.studiosCompatible(studio, values[i][4]) &&
      String(values[i][3] || '').toUpperCase() === String(location || '').toUpperCase();
    if (sameDeal || samePerson) hit = i + 1;
  }
  if (!hit) return;
  sheet.getRange(hit, 7).setValue(pdfUrl || '');
  if (pdfFileId) sheet.getRange(hit, 9).setValue(pdfFileId);
}

function writeEquipmentOnLog_(dealId, location, studio, proName, summary) {
  var sheet = openLog_();
  if (!sheet) return;
  if (sheet.getRange(1, 11).getValue() !== 'equipment') sheet.getRange(1, 11).setValue('equipment');
  var values = sheet.getDataRange().getValues();
  var hit = 0;
  for (var i = 1; i < values.length; i++) {
    var rowDeal = values[i][1] ? String(values[i][1]) : '';
    var sameDeal = dealId && rowDeal === String(dealId);
    if (logType_(values, i) === 'move-out') continue;
    var samePerson = CheckinLogic.namesMatch(proName, values[i][5]) &&
      CheckinLogic.studiosCompatible(studio, values[i][4]) &&
      String(values[i][3] || '').toUpperCase() === String(location || '').toUpperCase();
    if (sameDeal || samePerson) hit = i + 1;
  }
  if (hit) sheet.getRange(hit, 11).setValue(summary || '');
}

function logType_(values, index) {
  var headers = (values[0] || []).map(function (cell) { return String(cell || ''); });
  var typeCol = headers.indexOf('type');
  if (typeCol < 0) return '';
  return String(values[index][typeCol] || '').toLowerCase();
}

function doneSet_() {
  var done = {};
  try {
    logRows_().forEach(function (row) {
      if (row.dealId) done[row.dealId] = true;
    });
  } catch (err) {}
  return done;
}
