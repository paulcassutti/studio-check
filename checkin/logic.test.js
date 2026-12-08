var assert = require('assert');
var L = require('./logic.js');

function col(studio, name, extra) {
  var row = { column: studio + ':' + name, studio: studio, name: name, rented: '1' };
  if (extra) Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
  return row;
}

/* Real shapes from the JAX and STJ trackers, with a small stand-in roster. */
var jax = [
  col('101 (Double)', 'Albert Example'),
  col('101 (Double)', 'Diana Example'),
  col('104', 'Joey Nin'),
  col('104A', 'Mirabela Coats'),
  col('105 (Double)', 'Laura Example'),
  col('116 (Triple)', 'One Person'),
  col('116 (Triple)', 'Two Person'),
  col('118', 'Plain Studio'),
  col('118A', 'Suffix Studio')
];

var stj = [
  col('102 (Double)', 'Katy Eason'),
  col('104', 'Ann Piety'),
  col('104', 'Kristy Dunn', { rented: '' }),
  col('106', 'Migena Example'),
  col('106/107', 'Theresa Giordano'),
  col('109/110 Double', 'Jose Example'),
  col('114', 'Lynn Madden'),
  col('115', 'Lynn Madden'),
  col('', 'No Studio'),
  col('137', '$4.00'),
  col('138', 'Former Pro', { rented: '0' })
];

assert.strictEqual(L.parseStudio('104A').suffix, 'A');
assert.strictEqual(L.parseStudio('104').suffix, '');
assert.strictEqual(L.parseStudio('102 (Double)').num, '102');
assert.strictEqual(L.parseStudio('102 (Double)').suffix, '');
assert.strictEqual(L.parseStudio('116 (Triple)').suffix, '');
assert.strictEqual(L.parseStudio('106/107').num, '106');
assert.strictEqual(L.parseStudio('109/110 Double').suffix, '');
assert.strictEqual(L.parseStudio('118A').suffix, 'A');
assert.strictEqual(L.parseStudio('  104 a ').suffix, 'A');

assert.strictEqual(L.studiosCompatible('104', '104A'), true);
assert.strictEqual(L.studiosCompatible('104A', '104'), true);
assert.strictEqual(L.studiosCompatible('104A', '104B'), false);
assert.strictEqual(L.studiosCompatible('102', '102 (Double)'), true);
assert.strictEqual(L.studiosCompatible('118', '118A'), true);
assert.strictEqual(L.studiosCompatible('118A', '118B'), false);
assert.strictEqual(L.studiosCompatible('106', '106/107'), true);
assert.strictEqual(L.studiosCompatible('105', '106'), false);
assert.strictEqual(L.studiosCompatible('', '104'), false);

assert.strictEqual(L.studioText(104), '104');
assert.strictEqual(L.studioText('104.0'), '104');
assert.strictEqual(L.studioText('104A'), '104A');
assert.strictEqual(L.folderStudio('102 (Double)'), '102');
assert.strictEqual(L.folderStudio('104A'), '104A');
assert.strictEqual(L.folderStudio('106/107'), '106-107');
assert.strictEqual(L.folderName('STJ', '102 (Double)', 'Katy Eason'), 'STJ Suite 102 - EASON');
assert.strictEqual(L.folderName('JAX', '104A', 'Mirabela Coats'), 'JAX Suite 104A - COATS');
assert.strictEqual(L.folderName('jax', '104', 'Mirabela Coats'), 'JAX Suite 104 - COATS');
assert.strictEqual(L.lastName('Jade Jerez (Assistant)'), 'Jerez');
assert.strictEqual(L.namesMatch('mirabela coats', 'Mirabela Coats'), true);
assert.strictEqual(L.namesMatch('Jade Jerez', 'Jade Jerez (Assistant)'), true);
assert.strictEqual(L.namesMatch('Lynn', 'Lynn Madden'), false);
assert.strictEqual(L.namesMatch('Mirabela Ann Coats', 'Mirabela Coats'), true);
assert.strictEqual(L.namesMatch('Ann Piety', 'Mirabela Coats'), false);

var mirabela = L.findTrackerColumn(jax, 'Mirabela Coats', '104');
assert.strictEqual(mirabela.ok, true);
assert.strictEqual(mirabela.column.studio, '104A');

var exact = L.findTrackerColumn(jax, 'Mirabela Coats', '104A');
assert.strictEqual(exact.ok, true);
assert.strictEqual(exact.column.studio, '104A');

var joey = L.findTrackerColumn(jax, 'Joey Nin', '104');
assert.strictEqual(joey.ok, true);
assert.strictEqual(joey.column.studio, '104');

var lynn = L.findTrackerColumn(stj, 'Lynn Madden', '114');
assert.strictEqual(lynn.ok, true);
assert.strictEqual(lynn.column.studio, '114');

var lynnLoose = L.findTrackerColumn(stj, 'Lynn Madden', '114A');
assert.strictEqual(lynnLoose.ok, true);
assert.strictEqual(lynnLoose.column.studio, '114');

var ambiguous = L.findTrackerColumn(stj, 'Lynn Madden', '');
assert.strictEqual(ambiguous.ok, false);

var twoLynnSame = L.findTrackerColumn([
  col('114', 'Lynn Madden'),
  col('114', 'Lynn Madden')
], 'Lynn Madden', '114');
assert.strictEqual(twoLynnSame.ok, false);
assert.strictEqual(twoLynnSame.reason, 'ambiguous');

var none = L.findTrackerColumn(jax, 'Nobody Home', '104');
assert.strictEqual(none.ok, false);
assert.strictEqual(none.reason, 'none');

var katy = L.findTrackerColumn(stj, 'Katy Eason', '102');
assert.strictEqual(katy.ok, true);
assert.strictEqual(katy.column.studio, '102 (Double)');

var preferExact = L.findTrackerColumn([
  col('104', 'Ann Piety'),
  col('104A', 'Ann Piety')
], 'Ann Piety', '104A');
assert.strictEqual(preferExact.column.studio, '104A');

var rows = L.directoryRows(stj.concat(jax));
assert.ok(rows.some(function (r) { return r.name === 'Katy Eason'; }));
assert.ok(!rows.some(function (r) { return r.name === '$4.00' || r.name === 'No Studio' || r.name === 'Former Pro'; }));
assert.ok(rows.some(function (r) { return r.name === 'Kristy Dunn'; }));
var studios = rows.map(function (r) { return r.studio; });
var i104 = studios.indexOf('104');
var i104a = studios.indexOf('104A');
var i101 = studios.indexOf('101 (Double)');
var i118 = studios.indexOf('118');
var i118a = studios.indexOf('118A');
assert.ok(i104 !== -1 && i104 < i104a);
assert.ok(i101 < i104);
assert.ok(i118 < i118a);

assert.strictEqual(L.formatPdfDate('2026-12-06'), '06-Dec-2026');
assert.strictEqual(L.formatCardDate('2026-12-08'), '8 Dec 2026');
assert.strictEqual(L.isoDateOnly('2026-12-06'), '2026-12-06');
assert.strictEqual(L.addDaysIso('2026-12-07', 14), '2026-12-21');
assert.strictEqual(L.addDaysIso('2026-12-07', -30), '2026-11-07');

assert.strictEqual(L.locationFromZoho('2829464000111194001', ''), 'JAX');
assert.strictEqual(L.locationFromZoho('2829464000279171001', ''), 'STJ');
assert.strictEqual(L.locationFromZoho('', 'Jacksonville, FL'), 'JAX');
assert.strictEqual(L.locationFromZoho('', 'St. Johns, FL'), 'STJ');
assert.strictEqual(L.locationFromZoho('999', 'Orlando'), '');

assert.strictEqual(L.photoFileName(3, 1, 'jpg'), '03 Millwork 01.jpg');
assert.strictEqual(L.photoFileName(12, 2, 'jpeg'), '12 General 02.jpeg');
assert.ok(L.photoFileName(2, 1) < L.photoFileName(3, 1));
assert.ok(L.photoFileName(3, 1) < L.photoFileName(3, 2));
assert.strictEqual(L.pdfFileName('Katy Eason', '102 (Double)'), 'Studio Condition Checklist - EASON - 102.pdf');

var events = [
  { dealId: 'D1', contactId: 'C1', name: 'Mirabela Coats', location: 'JAX', studio: '104', start: '2026-12-08', eventId: 'E1' },
  { dealId: 'D9', contactId: 'C9', name: 'Done Pro', location: 'JAX', studio: '110', start: '2026-12-09', eventId: 'E9' }
];
var tenants = [
  { dealId: 'D1', contactId: 'C1', name: 'Mirabela Coats', location: 'JAX', studio: '104' },
  { dealId: 'D2', contactId: 'C2', name: 'Katy Eason', location: 'STJ', studio: '102' },
  { dealId: 'D9', contactId: 'C9', name: 'Done Pro', location: 'JAX', studio: '110' }
];
var cards = L.dedupeUpcoming(events, tenants, ['D9']);
assert.strictEqual(cards.length, 2);
assert.strictEqual(cards[0].name, 'Mirabela Coats');
assert.strictEqual(cards[0].source, 'both');
assert.strictEqual(cards[0].label, 'Move-in scheduled 8 Dec 2026');
assert.strictEqual(cards[0].dealId, 'D1');
assert.strictEqual(cards[1].name, 'Katy Eason');
assert.strictEqual(cards[1].label, 'New tenant');
assert.ok(!cards.some(function (c) { return c.dealId === 'D9'; }));

assert.strictEqual(L.includeTenantDeal({
  today: '2026-12-07',
  stageEntered: '2026-11-20',
  modified: '2026-12-06',
  done: false
}, 30), true);
assert.strictEqual(L.includeTenantDeal({
  today: '2026-12-07',
  stageEntered: '2026-10-01',
  modified: '2026-12-06',
  done: false
}, 30), false);
// No stage history: never shown, even if the Deal was modified recently.
assert.strictEqual(L.includeTenantDeal({
  today: '2026-12-07',
  modified: '2026-11-20',
  done: false
}, 30), false);
assert.strictEqual(L.includeTenantDeal({
  today: '2026-12-07',
  modified: '2026-10-01',
  done: false
}, 30), false);
assert.strictEqual(L.includeTenantDeal({
  today: '2026-12-07',
  stageEntered: '2026-12-01',
  done: true
}, 30), false);

assert.strictEqual(L.rollupDetails('typed', ['scratch'], true), 'typed');
assert.strictEqual(L.rollupDetails('old', ['2-inch scratch on lower left of cabinet door', ''], false),
  '2-inch scratch on lower left of cabinet door');
assert.strictEqual(L.rollupDetails('', ['No visible damage.', 'Chip on the mirror frame'], false),
  'No visible damage.\nChip on the mirror frame');

var labels = [];
labels[2] = 'Rented?';
labels[3] = 'Studio #';
labels[4] = 'Name';
labels[15] = 'IMAGE Pro Business Pre-Move-in Checklist';
var found = L.trackerLabelRows(labels);
assert.strictEqual(found.studio, 3);
assert.strictEqual(found.name, 4);
assert.strictEqual(found.rented, 2);
assert.strictEqual(found.checkin, -1);
assert.strictEqual(found.anchor, 15);
labels[16] = 'Check-In Checklist';
assert.strictEqual(L.trackerLabelRows(labels).checkin, 16);

assert.strictEqual(L.ITEMS.length, 11);
assert.strictEqual(L.ITEMS[0].title, 'STUDIO DOORS & SIDELIGHT GLASS');
assert.strictEqual(L.ITEMS[2].title, 'Millwork');
assert.ok(L.ITEMS[2].detail.indexOf('aftermarket handles/pulls') !== -1);
assert.ok(L.ITEMS[5].detail.indexOf('wear & tear') !== -1);
assert.ok(L.ITEMS[7].detail.indexOf('wear/tear') !== -1);
assert.ok(L.ITEMS[9].detail.indexOf('1/8"') !== -1);
assert.strictEqual(L.fullItemText(L.ITEMS[1]),
  'DOOR LOCK OPERATIONAL (no jamming, lock tumbler clean of major dirt and debris)');

var form = L.blankChecklist({
  name: 'Mirabela Coats',
  location: 'JAX',
  studio: '104',
  dealId: 'D1',
  label: 'Move-in scheduled 8 Dec 2026'
}, '2026-12-07');
assert.strictEqual(form.proFirst, 'Mirabela');
assert.strictEqual(form.proLast, 'Coats');
assert.strictEqual(form.ownerFirst, 'Elizabeth');
assert.strictEqual(form.ownerLast, 'Cassutti');
assert.strictEqual(form.moveInDate, '2026-12-07');
assert.strictEqual(form.studio, '104');
assert.strictEqual(L.answeredCount(form.items), 0);
form.items.doors.choice = 'ok';
assert.strictEqual(L.answeredCount(form.items), 1);
var errors = L.validate(form, { ownerSigned: false, proSigned: false });
assert.ok(errors.length >= 2);

assert.strictEqual(L.LOCATIONS.JAX.tab, 'Sheet1');
assert.strictEqual(L.LOCATIONS.STJ.tab, 'MAIN');
assert.strictEqual(L.LOCATIONS.JAX.parentFolderId, '1Hxe81DlrYrcDlfNIpINS6sdkHSraFW-n');
assert.strictEqual(L.LOCATIONS.STJ.parentFolderId, '1jdsEVt3gVcIwtQg89JCG31o4bZD0wuZS');
assert.strictEqual(L.extractHyperlink('=HYPERLINK("https://drive.google.com/file/d/abc/view","Open checklist")'), 'https://drive.google.com/file/d/abc/view');
assert.strictEqual(L.extractHyperlink('https://drive.google.com/file/d/abc/view'), 'https://drive.google.com/file/d/abc/view');
assert.strictEqual(L.extractHyperlink('Open checklist'), '');
assert.strictEqual(L.MOVEIN_LOOKBACK_DAYS, 1);
assert.strictEqual(L.NOTE_TITLE, 'Pro Check-In');
assert.strictEqual(L.CHECKIN_ROW_LABEL, 'Check-In Checklist');
assert.strictEqual(L.PHOTOS_FOLDER_NAME, 'Pro Check-In Photos');

assert.strictEqual(L.updateItems().length, 12);
assert.strictEqual(L.updateItems()[11].id, 'other');
assert.strictEqual(L.updateItemTitle('millwork'), 'Millwork');
assert.strictEqual(L.updateItemTitle('other'), 'Other');
assert.strictEqual(L.updatePhotoName('2026-12-07', 1), 'Update 2026-12-07 01.jpg');
assert.strictEqual(L.nextUpdatePhotoName('2026-12-07', ['Update 2026-12-07 01.jpg', '03 Millwork 01.jpg']), 'Update 2026-12-07 02.jpg');
assert.strictEqual(L.updateNoteTitle('2026-12-08'), 'Pro Check-In Update 08-Dec-2026');
assert.strictEqual(L.UPDATE_PRESET, 'Damage caused by IMAGE Studios — Pro not responsible');
assert.strictEqual(
  L.priorPdfName('Studio Condition Checklist - RIVERA - 108.pdf', '2026-12-08', []),
  'Studio Condition Checklist - RIVERA - 108 (original 2026-12-08).pdf'
);
assert.strictEqual(
  L.priorPdfName('Studio Condition Checklist - RIVERA - 108.pdf', '2026-12-08', [
    'Studio Condition Checklist - RIVERA - 108 (original 2026-12-08).pdf'
  ]),
  'Studio Condition Checklist - RIVERA - 108 (original 2026-12-08) 2.pdf'
);

var updateErrors = L.validateUpdate({ date: '2026-12-08', itemId: 'millwork' }, { ownerSigned: false });
assert.ok(updateErrors.length === 1);
assert.strictEqual(L.validateUpdate({ date: '', itemId: '' }, { ownerSigned: false }).length, 3);
assert.deepStrictEqual(L.validateUpdate({ date: '2026-12-08', itemId: 'other', note: 'scuff' }, { ownerSigned: true }), []);

var described = L.describeUpdate({
  date: '2026-12-08',
  itemId: 'millwork',
  imageCaused: true,
  note: 'Touched it while changing a bulb.',
  photos: [{ name: 'Update 2026-12-08 01.jpg' }]
});
assert.strictEqual(described.heading, 'Update — 08-Dec-2026');
assert.strictEqual(described.item, 'Millwork');
assert.strictEqual(described.preset, L.UPDATE_PRESET);
assert.strictEqual(described.photos.length, 1);

var original = L.blankChecklist({ name: 'Sam Rivera', studio: '108', location: 'STJ' }, '2026-12-01');
original.items.doors.choice = 'ok';
var before = JSON.stringify(original);
var prior = [];
var added = L.appendUpdate(prior, { date: '2026-12-08', itemId: 'millwork' });
assert.strictEqual(prior.length, 0);
assert.strictEqual(added.length, 1);
assert.strictEqual(JSON.stringify(original), before);
assert.strictEqual(L.shouldWriteSnapshot(null), true);
assert.strictEqual(L.shouldWriteSnapshot({ id: 'already' }), false);

assert.deepStrictEqual(L.PRO_TYPES.map(function (type) { return type.label; }), ['Hair Stylist', 'Esthetician/Other']);
assert.strictEqual(L.proTypeLabel('esthetician'), 'Esthetician/Other');
assert.strictEqual(L.proTypeLabel('other'), 'Esthetician/Other');
assert.strictEqual(L.proTypeFromText('Esthetician'), 'esthetician');
assert.strictEqual(L.proTypeFromText('Other'), 'esthetician');
assert.strictEqual(L.proTypeFromText('Hair Stylist'), 'hair');

var jaxIds = L.equipmentCatalog('JAX').map(function (item) { return item.id; });
var stjIds = L.equipmentCatalog('STJ').map(function (item) { return item.id; });
assert.ok(jaxIds.indexOf('cart') !== -1);
assert.ok(stjIds.indexOf('cart') === -1);
assert.ok(jaxIds.indexOf('heater') !== -1);
assert.ok(stjIds.indexOf('heater') !== -1);
assert.ok(jaxIds.indexOf('sink') === -1);
assert.ok(stjIds.indexOf('sink') === -1);

var hairJax = L.defaultEquipment('hair', 'JAX');
var hairStj = L.defaultEquipment('hair', 'STJ');
var skinJax = L.defaultEquipment('esthetician', 'JAX');
var skinStj = L.defaultEquipment('esthetician', 'STJ');
assert.strictEqual(hairJax.chair, true);
assert.strictEqual(hairJax.mirror, true);
assert.strictEqual(hairJax.cart, true);
assert.strictEqual(hairJax.heater, false);
assert.strictEqual(hairJax.sink, undefined);
assert.strictEqual(hairStj.cart, undefined);
assert.strictEqual(hairStj.heater, false);
assert.strictEqual(hairStj.chair, true);
assert.strictEqual(skinJax.heater, false);
assert.strictEqual(skinJax.chair, false);
assert.strictEqual(skinJax.sink, undefined);
assert.ok(!Object.keys(skinJax).some(function (id) { return skinJax[id]; }));
assert.strictEqual(skinStj.heater, false);
assert.strictEqual(skinStj.cart, undefined);
assert.ok(!Object.keys(skinStj).some(function (id) { return skinStj[id]; }));

var stjForm = L.blankChecklist({ name: 'Katy Eason', studio: '102', location: 'STJ', proType: 'hair' }, '2026-12-01');
stjForm.equipment = L.defaultEquipment('hair', 'STJ');
var stjLines = L.equipmentLines(stjForm);
assert.ok(!stjLines.some(function (line) { return line.id === 'cart'; }));
assert.strictEqual(stjLines.filter(function (line) { return line.id === 'heater'; })[0].provided, false);

var jaxForm = L.blankChecklist({ name: 'Mirabela Coats', studio: '104', location: 'JAX', proType: 'hair' }, '2026-12-01');
jaxForm.equipment = L.defaultEquipment('hair', 'JAX');
jaxForm.equipment.mirror = false;
jaxForm.equipmentNotes.mirror = "Mirror removed to storage at Pro's request";
var skinLines = L.equipmentLines({
  proType: 'esthetician',
  location: 'JAX',
  equipment: L.defaultEquipment('esthetician', 'JAX'),
  equipmentNotes: {},
  equipmentOther: []
});
['chair', 'mirror', 'bowl', 'colorbar', 'cart', 'heater'].forEach(function (id) {
  var line = skinLines.filter(function (entry) { return entry.id === id; })[0];
  assert.ok(line, id);
  assert.strictEqual(line.provided, false);
});
assert.ok(!skinLines.some(function (line) { return line.id === 'sink'; }));

assert.strictEqual(L.equipmentChangeSentence({
  itemId: 'chair',
  action: 'removed',
  reason: 'Pro requested to use their own chair'
}, '2027-04-07'), 'Styling chair removed 04/07/2027, Pro requested to use their own chair');

var rolled = L.currentEquipment(jaxForm, [{
  kind: 'equipment',
  date: '2027-04-07',
  changes: [
    { itemId: 'heater', action: 'issued', reason: 'Suite runs cold' },
    { itemId: 'mirror', action: 'removed', reason: 'Pro requested to use their own' }
  ]
}]);
var summary = L.equipmentSummary(rolled, 'hair');
assert.strictEqual(summary.indexOf('Hair Stylist: '), 0);
assert.ok(summary.indexOf('Space heater issued 04/07/2027, Suite runs cold') !== -1);
assert.ok(summary.indexOf('Styling chair') !== -1);
assert.ok(summary.indexOf('Rolling cart') !== -1);
assert.ok(summary.indexOf('Mirror removed 04/07/2027, Pro requested to use their own') !== -1);
assert.ok(summary.indexOf('Cabinet with hand sink') === -1);
assert.strictEqual(L.equipmentSummary(L.currentEquipment(stjForm, []), 'esthetician').indexOf('Esthetician/Other: '), 0);

var moveLabels = ['', 'Rented?', 'Studio #', 'Name', 'Lease start', 'Rent Start Date', 'Move-In Date', 'Move-in Gift/Letter/Text', 'Check-In Checklist'];
assert.strictEqual(L.trackerLabelRows(moveLabels).moveIn, 6);
assert.strictEqual(L.trackerLabelRows(['', 'Move-in Gift/Letter/Text']).moveIn, -1);
assert.strictEqual(L.moveInDecision('', '2026-12-08'), 'write');
assert.strictEqual(L.moveInDecision('2026-12-08', '2026-12-08'), 'same');
assert.strictEqual(L.moveInDecision('12/8/26', '2026-12-08'), 'same');
assert.strictEqual(L.moveInDecision('2026-12-01', '2026-12-08'), 'conflict');
assert.strictEqual(L.moveInDecision('TBD', '2026-12-08'), 'conflict');
assert.strictEqual(L.moveInDecision('', ''), 'skip');

assert.strictEqual(L.locationByCode({ location: 'stj' }).code || 'STJ', 'STJ');
assert.ok(L.locationByCode('JAX'));
assert.strictEqual(L.locationByCode({}), null);
var named = L.dedupeUpcoming([], [
  { dealId: 'N1', name: '' },
  { dealId: 'N2', name: 'Kam Cooley' }
], []);
assert.strictEqual(named.length, 1);
assert.strictEqual(named[0].name, 'Kam Cooley');

var moveLabels2 = ['', 'Move-In Date', 'Move-Out Date', 'Check-In Checklist', 'Move-Out Checklist'];
var moveRows = L.trackerLabelRows(moveLabels2);
assert.strictEqual(moveRows.moveIn, 1);
assert.strictEqual(moveRows.moveOutDate, 2);
assert.strictEqual(moveRows.checkin, 3);
assert.strictEqual(moveRows.moveOut, 4);
assert.strictEqual(L.formerSuiteName('104A'), 'Suite 104A');
assert.strictEqual(L.formerSuiteName('102 (Double)'), 'Suite 102');

var hairOut = L.blankChecklist({ name: 'Sam Rivera', studio: '108', location: 'STJ', proType: 'hair' }, '2026-12-01');
hairOut.equipment = L.defaultEquipment('hair', 'STJ');
var issued = L.issuedEquipment(hairOut, [{
  kind: 'equipment',
  date: '2027-01-02',
  changes: [{ itemId: 'heater', action: 'issued', reason: 'Suite runs cold' }]
}]);
assert.ok(issued.some(function (item) { return item.id === 'chair'; }));
assert.ok(issued.some(function (item) { return item.id === 'heater'; }));
assert.ok(!issued.some(function (item) { return item.id === 'cart'; }));

var out = L.blankMoveOut({ name: 'Sam Rivera', studio: '108', location: 'STJ' }, '2026-12-08');
out.issued = issued;
L.markAreasGood(out);
issued.forEach(function (item) { out.returns[item.id] = 'returned-good'; });
out.keys = 'hand';
var photoCounts = {};
assert.deepStrictEqual(L.validateMoveOut(out, { ownerSigned: true, proSigned: true, photos: photoCounts }), []);
assert.strictEqual(L.moveOutSummaryLine(out), 'No damage found');

out.areas.floors = 'damaged';
var needPhoto = L.validateMoveOut(out, { ownerSigned: true, proSigned: true, photos: photoCounts });
assert.ok(needPhoto.some(function (line) { return line.indexOf('FLOORS') !== -1; }));
photoCounts.floors = 1;
assert.ok(!L.validateMoveOut(out, { ownerSigned: true, proSigned: true, photos: photoCounts }).some(function (line) { return line.indexOf('FLOORS') !== -1; }));
assert.strictEqual(L.moveOutSummaryLine(out), '1 issue found');

out.returns.heater = 'missing';
var needEquip = L.validateMoveOut(out, { ownerSigned: true, proSigned: true, photos: photoCounts });
assert.ok(needEquip.some(function (line) { return line.indexOf('Space heater') !== -1; }));
photoCounts['equip:heater'] = 1;
assert.strictEqual(L.moveOutIssueCount(out), 2);

var unsigned = L.validateMoveOut(out, { ownerSigned: true, proSigned: false, photos: photoCounts });
assert.ok(unsigned.some(function (line) { return /PRO did not provide signature/.test(line); }));
out.noProSignature = true;
out.noProReason = 'Left key, moved out without walkthrough';
assert.deepStrictEqual(L.validateMoveOut(out, { ownerSigned: true, proSigned: false, photos: photoCounts }), []);
assert.strictEqual(L.NO_SIG_LINE, 'PRO DID NOT PROVIDE SIGNATURE');
assert.strictEqual(L.moveOutNoteTitle('2026-12-08'), 'Pro Move-Out 08-Dec-2026');
assert.strictEqual(L.linkDecision('', 'https://drive.google.com/a'), 'write');
assert.strictEqual(L.linkDecision('https://drive.google.com/a', 'https://drive.google.com/a'), 'same');
assert.strictEqual(L.linkDecision('https://drive.google.com/old', 'https://drive.google.com/a'), 'conflict');

assert.strictEqual(L.trackerDateText('2026-12-07'), '12/07/2026');
assert.strictEqual(L.trackerDateText('2026-01-02'), '01/02/2026');
assert.strictEqual(L.trackerDateText(''), '');

var equipForm = L.blankChecklist({ name: 'Sam Rivera', studio: '108', location: 'STJ', proType: 'hair' }, '2026-12-07');
equipForm.proType = 'hair';
equipForm.equipment = L.defaultEquipment('hair', 'STJ');
equipForm.equipment.heater = true;
equipForm.equipmentTouched = true;
equipForm.equipmentNotes.mirror = 'Kept the Pro mirror';
equipForm.equipment.mirror = false;
var sent = L.submitFields(equipForm);
assert.strictEqual(sent.proType, 'hair');
assert.strictEqual(sent.moveInDate, '2026-12-07');
assert.strictEqual(sent.equipment.chair, true);
assert.strictEqual(sent.equipment.heater, true);
assert.strictEqual(sent.equipment.mirror, false);
assert.strictEqual(sent.equipmentNotes.mirror, 'Kept the Pro mirror');
assert.ok(!sent.equipment.cart);
var sentLines = L.equipmentLines(sent);
assert.ok(sentLines.some(function (line) { return line.id === 'chair' && line.provided; }));
assert.ok(sentLines.some(function (line) { return line.id === 'heater' && line.provided; }));
assert.strictEqual(L.proTypeLabel(sent.proType), 'Hair Stylist');

console.log('logic.test.js: ' + 'ok');
