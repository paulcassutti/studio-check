/* Google Doc -> PDF, laid out like the Zoho "Studio Condition Checklist".
   Item photos and their captions sit under that item. The Doc is trashed
   after the PDF blob is saved into the Pro's folder. */

function buildChecklistPdf_(form, photos, video, ownerBlob, proBlob, updates) {
  var name = CheckinLogic.displayName(form);
  var title = CheckinLogic.pdfFileName(name, form.studio).replace(/\.pdf$/i, '');
  var doc = DocumentApp.create(title);
  try {
    var body = doc.getBody();
    body.clear();
    body.setMarginTop(54);
    body.setMarginBottom(48);
    body.setMarginLeft(54);
    body.setMarginRight(54);
    var header = doc.addHeader();
    var headerText = header.appendParagraph('Studio Condition Checklist');
    headerText.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    headerText.setBold(true);
    headerText.setFontSize(16);
    headerText.setForegroundColor('#111111');

    fieldLine_(body, 'Studio Number', CheckinLogic.studioText(form.studio));
    fieldLine_(body, 'IMAGE Pro Name', name);
    fieldLine_(body, 'Move in Date', CheckinLogic.formatPdfDate(form.moveInDate));

    CheckinLogic.ITEMS.forEach(function (item) {
      var row = (form.items && form.items[item.id]) || { choice: '', details: '' };
      var head = body.appendParagraph(item.title);
      head.setBold(true);
      head.setFontSize(12);
      head.setSpacingBefore(12);
      var fine = body.appendParagraph('(' + item.detail + ')');
      fine.setFontSize(9);
      fine.setForegroundColor('#444444');
      var marks = body.appendParagraph(choiceLine_(row.choice));
      marks.setBold(true);
      marks.setFontSize(11);
      var detailsLabel = body.appendParagraph('Details');
      detailsLabel.setBold(true);
      detailsLabel.setFontSize(11);
      var details = body.appendParagraph(row.details || ' ');
      details.setFontSize(11);
      var pics = (photos || []).filter(function (photo) { return photo.itemId === item.id; });
      pics.forEach(function (photo) { appendPhoto_(body, photo); });
    });

    var notesHead = body.appendParagraph('Notes');
    notesHead.setBold(true);
    notesHead.setSpacingBefore(14);
    body.appendParagraph(form.notes || ' ');

    var picsHead = body.appendParagraph('Pics of Studio');
    picsHead.setBold(true);
    picsHead.setSpacingBefore(12);
    var general = (photos || []).filter(function (photo) { return photo.itemId === 'general'; });
    if (!general.length) body.appendParagraph('None');
    general.forEach(function (photo) { appendPhoto_(body, photo); });

    var videoHead = body.appendParagraph('Video of Studio');
    videoHead.setBold(true);
    videoHead.setSpacingBefore(12);
    body.appendParagraph(video && video.name ? video.name : 'None');
    appendEquipmentList_(body, form);

    var ownerHead = body.appendParagraph('IMAGE Owner Name');
    ownerHead.setBold(true);
    ownerHead.setSpacingBefore(14);
    fieldLine_(body, 'First Name', form.ownerFirst);
    fieldLine_(body, 'Last Name', form.ownerLast);
    var ownerSig = body.appendParagraph('IMAGE Owner Signature');
    ownerSig.setBold(true);
    appendSignature_(body, ownerBlob);

    var pro = CheckinLogic.splitName(name);
    var proHead = body.appendParagraph('IMAGE Pro Name');
    proHead.setBold(true);
    proHead.setSpacingBefore(12);
    fieldLine_(body, 'First Name', form.proFirst || pro.first);
    fieldLine_(body, 'Last Name', form.proLast || pro.last);
    var proSig = body.appendParagraph('IMAGE Pro Signature');
    proSig.setBold(true);
    appendSignature_(body, proBlob);
    appendUpdates_(body, updates);
    appendCurrentEquipment_(body, form, updates);

    doc.saveAndClose();
    var pdf = DriveApp.getFileById(doc.getId()).getAs('application/pdf');
    pdf.setName(CheckinLogic.pdfFileName(name, form.studio));
    return pdf;
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (err) {}
  }
}

function appendEquipmentList_(body, form) {
  if (!form || !CheckinLogic.proTypeLabel(form.proType)) return;
  var head = body.appendParagraph('Equipment Provided with Suite');
  head.setBold(true);
  head.setSpacingBefore(14);
  body.appendParagraph('Pro type: ' + CheckinLogic.proTypeLabel(form.proType));
  CheckinLogic.equipmentLines(form).forEach(function (line) {
    var text = (line.provided ? '☑ ' : '☐ ') + line.label;
    if (line.note) text += ' — ' + line.note;
    body.appendParagraph(text);
  });
}

function appendCurrentEquipment_(body, form, updates) {
  if (!form || !CheckinLogic.proTypeLabel(form.proType)) return;
  var summary = CheckinLogic.equipmentSummary(CheckinLogic.currentEquipment(form, updates || []), form.proType);
  var head = body.appendParagraph('Current equipment');
  head.setBold(true);
  head.setSpacingBefore(14);
  body.appendParagraph(summary);
}

function appendUpdates_(body, updates) {
  if (!updates || !updates.length) return;
  var title = body.appendParagraph('Updates');
  title.setBold(true);
  title.setFontSize(16);
  title.setSpacingBefore(18);
  updates.forEach(function (update) {
    var described = CheckinLogic.describeUpdate(update);
    var head = body.appendParagraph(described.heading);
    head.setBold(true);
    head.setSpacingBefore(12);
    body.appendParagraph('Item: ' + (described.item || ''));
    if (described.preset) {
      var preset = body.appendParagraph(described.preset);
      preset.setBold(true);
    }
    var noteLabel = body.appendParagraph('Note');
    noteLabel.setBold(true);
    body.appendParagraph(described.note || ' ');
    (update.photos || []).forEach(function (photo) { appendPhoto_(body, photo); });
    var owner = body.appendParagraph('IMAGE Owner Signature');
    owner.setBold(true);
    appendSignature_(body, update.ownerBlob || null);
    var pro = body.appendParagraph('IMAGE Pro Signature');
    pro.setBold(true);
    appendSignature_(body, update.proBlob || null);
  });
}

function fieldLine_(body, label, value) {
  var table = body.appendTable([[String(label || ''), String(value || '')]]);
  table.setBorderWidth(0);
  var labelCell = table.getCell(0, 0);
  labelCell.setWidth(170);
  labelCell.editAsText().setBold(true).setFontSize(11);
  table.getCell(0, 1).editAsText().setFontSize(11);
}

function choiceLine_(choice) {
  function box(on) { return on ? '☑' : '☐'; }
  return box(choice === 'ok') + ' No Issues     ' + box(choice === 'issues') + ' Issues     ' + box(choice === 'na') + ' N/A';
}

function appendPhoto_(body, photo) {
  if (photo.fileId) {
    try {
      var blob = driveBlob_(photo.fileId);
      var img = body.appendImage(blob);
      fitImage_(img, 220);
    } catch (err) {
      body.appendParagraph(photo.name || 'Photo');
    }
  }
  if (photo.caption) {
    var cap = body.appendParagraph(photo.caption);
    cap.setItalic(true);
    cap.setFontSize(9);
  }
}

function appendSignature_(body, blob) {
  if (!blob) {
    body.appendParagraph(' ');
    return;
  }
  try {
    var img = body.appendImage(blob);
    var w = img.getWidth();
    var h = img.getHeight() || 1;
    var maxH = 64;
    if (h > maxH) {
      var scale = maxH / h;
      img.setHeight(maxH);
      img.setWidth(Math.max(40, Math.round(w * scale)));
    }
  } catch (err) {
    body.appendParagraph(' ');
  }
}

function fitImage_(img, maxW) {
  var w = img.getWidth();
  var h = img.getHeight() || 1;
  if (w > maxW) {
    var scale = maxW / w;
    img.setWidth(maxW);
    img.setHeight(Math.max(1, Math.round(h * scale)));
  }
}

function buildMoveOutPdf_(moveout, photos, moveInPhotos, ownerBlob, proBlob) {
  moveout = moveout || {};
  var name = moveout.name || '';
  var title = CheckinLogic.moveOutPdfName(name, moveout.studio).replace(/\.pdf$/i, '');
  var doc = DocumentApp.create(title);
  try {
    var body = doc.getBody();
    body.clear();
    body.setMarginTop(54);
    body.setMarginBottom(48);
    body.setMarginLeft(54);
    body.setMarginRight(54);
    var header = doc.addHeader();
    var headerText = header.appendParagraph('Move-Out Checklist');
    headerText.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    headerText.setBold(true);
    headerText.setFontSize(16);
    fieldLine_(body, 'Studio Number', CheckinLogic.studioText(moveout.studio));
    fieldLine_(body, 'IMAGE Pro Name', name);
    fieldLine_(body, 'Move-Out Date', CheckinLogic.formatPdfDate(moveout.date));
    var summary = body.appendParagraph(CheckinLogic.moveOutSummaryLine(moveout));
    summary.setBold(true);
    summary.setFontSize(13);
    summary.setSpacingBefore(8);

    var overview = (photos || []).filter(function (photo) { return photo.itemId === 'overview'; });
    var walk = body.appendParagraph('360 of the suite');
    walk.setBold(true);
    walk.setSpacingBefore(14);
    if (!overview.length) body.appendParagraph('None');
    overview.forEach(function (photo) { appendPhoto_(body, photo); });

    CheckinLogic.ITEMS.forEach(function (item) {
      var head = body.appendParagraph(item.title);
      head.setBold(true);
      head.setFontSize(12);
      head.setSpacingBefore(12);
      var condition = body.appendParagraph(CheckinLogic.conditionLabel(moveout.areas && moveout.areas[item.id]) || ' ');
      condition.setBold(true);
      var prior = (moveInPhotos || []).filter(function (photo) { return photo.itemId === item.id; });
      var current = (photos || []).filter(function (photo) { return photo.itemId === item.id; });
      if (prior.length && current.length) appendSideBySide_(body, prior[0], current);
      else {
        prior.forEach(function (photo) { appendPhoto_(body, photo); });
        current.forEach(function (photo) { appendPhoto_(body, photo); });
      }
    });

    var equipHead = body.appendParagraph('Equipment');
    equipHead.setBold(true);
    equipHead.setSpacingBefore(14);
    var rows = [['Item', 'Status']];
    (moveout.issued || []).forEach(function (item) {
      rows.push([item.label, CheckinLogic.returnLabel(moveout.returns && moveout.returns[item.id]) || '']);
    });
    (moveout.otherItems || []).forEach(function (item) {
      if (!CheckinLogic.clean(item.label)) return;
      rows.push([item.label, CheckinLogic.returnLabel(item.status) || '']);
    });
    if (rows.length === 1) rows.push(['None issued', '']);
    body.appendTable(rows);
    (photos || []).filter(function (photo) { return String(photo.itemId || '').indexOf('equip:') === 0; }).forEach(function (photo) {
      appendPhoto_(body, photo);
    });

    fieldLine_(body, 'Keys', CheckinLogic.keyLabel(moveout.keys));
    var notesHead = body.appendParagraph('Notes');
    notesHead.setBold(true);
    notesHead.setSpacingBefore(12);
    body.appendParagraph(moveout.notes || ' ');

    var ownerHead = body.appendParagraph('IMAGE Owner Signature');
    ownerHead.setBold(true);
    ownerHead.setSpacingBefore(14);
    fieldLine_(body, 'Name', CheckinLogic.clean((moveout.ownerFirst || '') + ' ' + (moveout.ownerLast || '')));
    appendSignature_(body, ownerBlob);

    var proHead = body.appendParagraph('IMAGE Pro Signature');
    proHead.setBold(true);
    proHead.setSpacingBefore(12);
    if (moveout.noProSignature) {
      var line = body.appendParagraph(CheckinLogic.NO_SIG_LINE);
      line.setBold(true);
      line.setFontSize(16);
      if (moveout.noProReason) {
        var why = body.appendParagraph(moveout.noProReason);
        why.setFontSize(9);
        why.setForegroundColor('#444444');
      }
    } else {
      appendSignature_(body, proBlob);
    }

    doc.saveAndClose();
    var pdf = DriveApp.getFileById(doc.getId()).getAs('application/pdf');
    pdf.setName(CheckinLogic.moveOutPdfName(name, moveout.studio));
    return pdf;
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (err) {}
  }
}

function appendSideBySide_(body, moveIn, moveOutList) {
  var table = body.appendTable([['Move-in', 'Move-out']]);
  table.getRow(0).editAsText().setBold(true).setFontSize(10);
  var row = table.appendTableRow();
  var left = row.appendTableCell('');
  var right = row.appendTableCell('');
  appendCellPhoto_(left, moveIn);
  (moveOutList || []).forEach(function (photo) { appendCellPhoto_(right, photo); });
}

function appendCellPhoto_(cell, photo) {
  if (!photo) return;
  if (photo.fileId) {
    try {
      var img = cell.appendImage(driveBlob_(photo.fileId));
      fitImage_(img, 200);
    } catch (err) {
      cell.appendParagraph(photo.name || 'Photo');
    }
  }
  if (photo.caption) {
    var cap = cell.appendParagraph(photo.caption);
    cap.setItalic(true);
    cap.setFontSize(8);
  }
}

function dataUrlBlob_(dataUrl, name) {
  if (!dataUrl) return null;
  var match = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl));
  if (!match) return null;
  return Utilities.newBlob(Utilities.base64Decode(match[2]), match[1], name);
}
