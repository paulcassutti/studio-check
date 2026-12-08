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
    if (!row.pdfUrl) {
      var logged = matchLog_(logs, location, row.studio, row.name);
      if (logged && logged.pdfUrl) row.pdfUrl = String(logged.pdfUrl);
      if (logged && logged.folderUrl && !row.folderUrl) row.folderUrl = String(logged.folderUrl);
    }
    var folder = matchProFolder_(folders, location, row.studio, row.name);
    if (folder) {
      row.folderUrl = row.folderUrl || folder.url;
      if (!row.pdfUrl) {
        try { row.pdfUrl = pdfInFolder_(folder.id) || ''; } catch (err) { row.pdfUrl = row.pdfUrl || ''; }
      }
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
    columns.push({
      column: c + 1,
      studio: values[found.studio][c],
      name: values[found.name][c],
      rented: found.rented >= 0 ? values[found.rented][c] : '',
      pdfUrl: pdf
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

function writeTrackerMoveIn_(sheet, moveInRow, column, moveInIso, location, proName) {
  if (moveInRow == null || moveInRow < 0) {
    return { status: 'missing-row', warning: 'The tracker has no Move-In Date row, so the move-in date was not written.' };
  }
  var cell = sheet.getRange(moveInRow + 1, column);
  var raw = cell.getValue();
  var existing = raw instanceof Date
    ? Utilities.formatDate(raw, Session.getScriptTimeZone(), 'yyyy-MM-dd')
    : String(raw == null ? '' : raw);
  var decision = CheckinLogic.moveInDecision(existing, moveInIso);
  var a1 = cell.getA1Notation();
  if (decision === 'write') {
    var p = String(moveInIso).slice(0, 10).split('-');
    cell.setValue(new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return { status: 'written', cell: a1 };
  }
  if (decision === 'conflict') {
    var shown = cell.getDisplayValue();
    var msg = 'Move-In Date on the ' + location + ' tracker (' + a1 + ') already says ' + shown +
      ', not ' + CheckinLogic.formatPdfDate(moveInIso) + '. It was left as is.';
    console.warn('Pro Check-In move-in date conflict: ' + proName + ' ' + msg);
    return { status: 'conflict', cell: a1, existing: shown, warning: msg };
  }
  return { status: decision, cell: a1 };
}

function matchLog_(logs, location, studio, name) {
  var hit = null;
  (logs || []).forEach(function (row) {
    if (String(row.location || '').toUpperCase() !== String(location || '').toUpperCase()) return;
    if (!CheckinLogic.namesMatch(name, row.proName)) return;
    if (!CheckinLogic.studiosCompatible(studio, row.studio)) return;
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
}

function logRows_() {
  var sheet = openLog_();
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    rows.push({
      dealId: values[i][1] ? String(values[i][1]) : '',
      contactId: values[i][2] ? String(values[i][2]) : '',
      location: values[i][3],
      studio: values[i][4],
      proName: values[i][5],
      pdfUrl: values[i][6],
      folderUrl: values[i][7]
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
    var samePerson = CheckinLogic.namesMatch(proName, values[i][5]) &&
      CheckinLogic.studiosCompatible(studio, values[i][4]) &&
      String(values[i][3] || '').toUpperCase() === String(location || '').toUpperCase();
    if (sameDeal || samePerson) hit = i + 1;
  }
  if (hit) sheet.getRange(hit, 11).setValue(summary || '');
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
