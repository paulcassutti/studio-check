/* Shared Pro Check-In rules.
   Used by the phone UI, the demo, unit tests, and Apps Script (Logic.gs).
   No network, no DOM, no secrets. */
var CheckinLogic = (function () {
  var VERSION = 1;

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var LOCATIONS = {
    JAX: {
      code: 'JAX',
      label: 'Jacksonville',
      zohoId: '2829464000111194001',
      zohoName: 'Jacksonville, FL',
      sheetId: '1kbjTA9Ypeo13L7SlVbv92UBtauXyQCH76aFNb4CILNc',
      tab: 'Sheet1',
      parentFolderId: '1Hxe81DlrYrcDlfNIpINS6sdkHSraFW-n'
    },
    STJ: {
      code: 'STJ',
      label: 'St. Johns',
      zohoId: '2829464000279171001',
      zohoName: 'St. Johns, FL',
      sheetId: '1H2Agij4eypcqPYxBqSgxPdI-rIbtwpA4inMDFfngLDg',
      tab: 'MAIN',
      parentFolderId: '1jdsEVt3gVcIwtQg89JCG31o4bZD0wuZS'
    }
  };

  /* Titles and parentheticals are the Zoho checklist, word for word. */
  var ITEMS = [
    {
      id: 'doors',
      n: 1,
      title: 'STUDIO DOORS & SIDELIGHT GLASS',
      detail: 'doors operational, no scratches on glass or frame, no stickers or tape left, glass is clean with no streaks, no cracks or other damage',
      file: 'Studio Doors'
    },
    {
      id: 'lock',
      n: 2,
      title: 'DOOR LOCK OPERATIONAL',
      detail: 'no jamming, lock tumbler clean of major dirt and debris',
      file: 'Door Lock'
    },
    {
      id: 'millwork',
      n: 3,
      title: 'Millwork',
      detail: 'operational, no color stains on inside or outside of doors, no loose hinges, no deep scratches or damage, no holes drilled for aftermarket handles/pulls',
      file: 'Millwork'
    },
    {
      id: 'switches',
      n: 4,
      title: 'LIGHT SWITCHES',
      detail: 'operational, no color stains on switch or plate, no broken or missing plates, no paint residue on plates or switches',
      file: 'Light Switches'
    },
    {
      id: 'outlets',
      n: 5,
      title: 'ELECTRICAL OUTLETS',
      detail: 'operational, no color stains on outlet or plate, no broken or missing plates, no paint residue on plates',
      file: 'Electrical Outlets'
    },
    {
      id: 'backwash',
      n: 6,
      title: 'SHAMPOO BACKWASH STATION',
      detail: 'operational, no color stains on seat or sink, no excessive wear & tear, no water stains, no missing parts, etc.',
      file: 'Backwash'
    },
    {
      id: 'mirrors',
      n: 7,
      title: 'MIRROR(S)',
      detail: 'cleaned, no scratches, no stickers, no streaks, no chips or cracks, etc.',
      file: 'Mirrors'
    },
    {
      id: 'chairs',
      n: 8,
      title: 'STYLING CHAIR(S)',
      detail: 'cleaned, operational, pumps up and down normally, no color stains, no excessive wear/tear',
      file: 'Styling Chairs'
    },
    {
      id: 'floors',
      n: 9,
      title: 'FLOORS & BASEBOARDS',
      detail: 'swept and mopped, no garbage or leftover items, no deep scratches, no color stains, no excessive wear and tear, etc.',
      file: 'Floors'
    },
    {
      id: 'walls',
      n: 10,
      title: 'WALLS & CEILINGS',
      detail: 'wiped and clean, no holes larger than 1/8", all patchwork must be done professionally with no scarring or signs of repair visible',
      file: 'Walls'
    },
    {
      id: 'lights',
      n: 11,
      title: 'LIGHT FIXTURES',
      detail: 'no damage, no burnt out bulbs, all original fixtures accounted for',
      file: 'Light Fixtures'
    }
  ];

  var GENERAL_N = 12;
  var CHOICES = ['ok', 'issues', 'na'];
  var CHECKIN_ROW_LABEL = 'Check-In Checklist';
  var NOTE_TITLE = 'Pro Check-In';
  var UPDATE_PRESET = 'Damage caused by IMAGE Studios — Pro not responsible';
  var EQUIPMENT = [
    { id: 'chair', label: 'Styling chair' },
    { id: 'mirror', label: 'Mirror' },
    { id: 'bowl', label: 'Shampoo bowl' },
    { id: 'colorbar', label: 'Color bar' },
    { id: 'cart', label: 'Rolling cart', jaxOnly: true },
    { id: 'heater', label: 'Space heater' }
  ];
  var PRO_TYPES = [
    { id: 'hair', label: 'Hair Stylist' },
    { id: 'esthetician', label: 'Esthetician/Other' }
  ];
  var PHOTOS_FOLDER_NAME = 'Pro Check-In Photos';
  var FORMER_PROS_FOLDER = 'Former Pros';
  var MOVEOUT_DATE_LABEL = 'Move-Out Date';
  var MOVEOUT_ROW_LABEL = 'Move-Out Checklist';
  var MOVEOUT_NOTE = 'Pro Move-Out';
  var NO_SIG_LINE = 'PRO DID NOT PROVIDE SIGNATURE';
  var MOVEOUT_CONDITIONS = [
    { id: 'good', label: 'Good' },
    { id: 'clean', label: 'Needs cleaning' },
    { id: 'damaged', label: 'Damaged' },
    { id: 'missing', label: 'Missing' }
  ];
  var EQUIPMENT_RETURN = [
    { id: 'returned-good', label: 'Returned – good' },
    { id: 'returned-damaged', label: 'Returned – damaged' },
    { id: 'missing', label: 'Missing' },
    { id: 'pro-removed', label: 'Pro removed (theirs)' }
  ];
  var KEY_STATUSES = [
    { id: 'hand', label: 'Returned in hand' },
    { id: 'suite', label: 'Left in suite (e.g. drawer)' },
    { id: 'not', label: 'Not returned' }
  ];
  var NO_SIG_REASONS = [
    'Left key, moved out without walkthrough',
    'Not present',
    'Declined to sign'
  ];
  var TENANT_WINDOW_DAYS = 30;
  var MOVEIN_WINDOW_DAYS = 14;
  var MOVEIN_LOOKBACK_DAYS = 1;

  function pad2(n) {
    n = String(n);
    return n.length < 2 ? '0' + n : n;
  }

  function clean(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function itemById(id) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i];
    return null;
  }

  function fullItemText(item) {
    return item.title + ' (' + item.detail + ')';
  }

  /* YYYY-MM-DD from a date-input value, or the America/New_York calendar date of a timestamp. */
  function isoDateOnly(value) {
    var s = String(value == null ? '' : value).trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m && s.length <= 10) return m[1] + '-' + m[2] + '-' + m[3];
    var d = value instanceof Date ? value : new Date(s);
    if (isNaN(d.getTime())) return '';
    try {
      var fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      return fmt.format(d);
    } catch (err) {
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
  }

  function todayIso(now) {
    return isoDateOnly(now || new Date());
  }

  function formatPdfDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateOnly(iso));
    if (!m) return '';
    return m[3] + '-' + MONTHS[Number(m[2]) - 1] + '-' + m[1];
  }

  function formatCardDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateOnly(iso));
    if (!m) return '';
    return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
  }

  function addDaysIso(iso, days) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateOnly(iso));
    if (!m) return '';
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    d.setUTCDate(d.getUTCDate() + days);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function locationFromZoho(id, name) {
    var i;
    var idStr = String(id || '');
    var codes = Object.keys(LOCATIONS);
    for (i = 0; i < codes.length; i++) {
      if (LOCATIONS[codes[i]].zohoId === idStr) return codes[i];
    }
    var n = clean(name).toLowerCase();
    if (!n) return '';
    if (n.indexOf('st. johns') !== -1 || n.indexOf('st johns') !== -1 || n === 'stj') return 'STJ';
    if (n.indexOf('jacksonville') !== -1 || n === 'jax') return 'JAX';
    return '';
  }

  function locationByCode(code) {
    // The phone app sends { location: 'JAX' }; older callers send 'JAX'.
    if (code && typeof code === 'object') code = code.location;
    var c = String(code || '').toUpperCase();
    return LOCATIONS[c] || null;
  }

  /* "104A" -> { num:'104', suffix:'A' }. "102 (Double)" -> 102, no suffix.
     A letter counts only when it sits against the number, not a word like Double. */
  function parseStudio(raw) {
    var s = clean(raw);
    if (!s) return null;
    var m = /(\d+)/.exec(s);
    if (!m) return null;
    var num = String(Number(m[1]));
    var rest = s.slice(m.index + m[1].length);
    var suffix = '';
    /* "104A" and "104 A" count. "102 (Double)" does not. */
    var letter = /^\s?([A-Za-z])(?![A-Za-z])/.exec(rest);
    if (letter) suffix = letter[1].toUpperCase();
    return { num: num, suffix: suffix, raw: s };
  }

  function studiosCompatible(a, b) {
    var pa = parseStudio(a);
    var pb = parseStudio(b);
    if (!pa || !pb) return false;
    if (pa.num !== pb.num) return false;
    if (!pa.suffix || !pb.suffix) return true;
    return pa.suffix === pb.suffix;
  }

  function studioText(value) {
    if (value == null || value === '') return '';
    if (typeof value === 'number' && isFinite(value)) return String(Math.round(value));
    var s = clean(value);
    if (/^\d+\.0+$/.test(s)) return String(parseInt(s, 10));
    return s;
  }

  function folderStudio(raw) {
    var p = parseStudio(raw);
    if (!p) return clean(raw);
    var slash = /(\d+)\s*\/\s*(\d+)/.exec(String(raw || ''));
    if (slash && !p.suffix) return String(Number(slash[1])) + '-' + String(Number(slash[2]));
    return p.num + p.suffix;
  }

  function nameTokens(value) {
    return clean(String(value || '').replace(/\([^)]*\)/g, ' '))
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(' ')
      .filter(function (t) { return t; });
  }

  function namesMatch(a, b) {
    var ta = nameTokens(a);
    var tb = nameTokens(b);
    if (!ta.length || !tb.length) return false;
    if (ta.join(' ') === tb.join(' ')) return true;
    if (ta.slice().sort().join('|') === tb.slice().sort().join('|')) return true;
    if (ta[ta.length - 1] !== tb[tb.length - 1]) return false;
    var small = ta.length <= tb.length ? ta : tb;
    var big = ta.length <= tb.length ? tb : ta;
    if (small.length < 2) return false;
    var set = {};
    big.forEach(function (t) { set[t] = true; });
    for (var i = 0; i < small.length; i++) if (!set[small[i]]) return false;
    return true;
  }

  function splitName(value) {
    var cleaned = clean(String(value || '').replace(/\([^)]*\)/g, ' '));
    var parts = cleaned.split(' ').filter(function (p) { return p; });
    if (!parts.length) return { first: '', last: '' };
    if (parts.length === 1) return { first: parts[0], last: '' };
    return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
  }

  function lastName(value) {
    return splitName(value).last;
  }

  function folderName(location, studio, proName) {
    var loc = String(location || '').toUpperCase();
    var last = lastName(proName).toUpperCase();
    return loc + ' Suite ' + folderStudio(studio) + ' - ' + last;
  }

  function photoFileName(itemNumber, photoIndex, ext) {
    var n = Number(itemNumber);
    var item = null;
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].n === n) item = ITEMS[i];
    var label = item ? item.file : (n === GENERAL_N ? 'General' : 'Photo');
    var extension = String(ext || 'jpg').replace(/^\./, '').toLowerCase();
    return pad2(n) + ' ' + label + ' ' + pad2(photoIndex) + '.' + extension;
  }

  function isPersonName(value) {
    var tokens = nameTokens(value);
    if (!tokens.length) return false;
    if (/^\$/.test(clean(value))) return false;
    return true;
  }

  function isCurrentColumn(col) {
    if (!col) return false;
    var rented = clean(col.rented).toLowerCase();
    if (rented === '0' || rented === 'false' || rented === 'no') return false;
    if (!parseStudio(col.studio)) return false;
    if (!isPersonName(col.name)) return false;
    return true;
  }

  function studioSortValue(raw) {
    var p = parseStudio(raw) || { num: '99999', suffix: 'Z', raw: clean(raw) };
    return [Number(p.num), p.suffix || '', clean(raw).toLowerCase(), clean(raw)];
  }

  function compareStudio(a, b) {
    var ka = studioSortValue(a);
    var kb = studioSortValue(b);
    for (var i = 0; i < 3; i++) {
      if (ka[i] < kb[i]) return -1;
      if (ka[i] > kb[i]) return 1;
    }
    return 0;
  }

  function directoryRows(columns) {
    var rows = [];
    (columns || []).forEach(function (col) {
      if (!isCurrentColumn(col)) return;
      rows.push({
        column: col.column,
        studio: clean(col.studio),
        name: clean(col.name),
        pdfUrl: col.pdfUrl || '',
        folderUrl: col.folderUrl || '',
        dealId: col.dealId || '',
        contactId: col.contactId || '',
        movedOut: !!col.movedOut,
        moveOutDate: col.moveOutDate || '',
        moveOutPdfUrl: col.moveOutPdfUrl || ''
      });
    });
    rows.sort(function (a, b) {
      var c = compareStudio(a.studio, b.studio);
      if (c) return c;
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0;
    });
    return rows;
  }

  function normStudioRaw(raw) {
    return clean(raw).toLowerCase().replace(/\s+/g, '');
  }

  function findTrackerColumn(columns, proName, studio) {
    var hits = [];
    (columns || []).forEach(function (col) {
      if (!isPersonName(col.name)) return;
      if (!namesMatch(proName, col.name)) return;
      if (!studiosCompatible(studio, col.studio)) return;
      hits.push(col);
    });
    if (!hits.length) return { ok: false, reason: 'none', matches: [] };
    function rank(col) {
      var pa = parseStudio(studio);
      var pb = parseStudio(col.studio);
      var exactSuffix = pa && pb && pa.suffix === pb.suffix ? 2 : 0;
      var exactRaw = normStudioRaw(studio) === normStudioRaw(col.studio) ? 4 : 0;
      return exactRaw + exactSuffix;
    }
    if (hits.length === 1) return { ok: true, column: hits[0], matches: hits };
    hits.sort(function (a, b) { return rank(b) - rank(a); });
    if (rank(hits[0]) > rank(hits[1])) return { ok: true, column: hits[0], matches: hits };
    return { ok: false, reason: 'ambiguous', matches: hits };
  }

  function normLabel(value) {
    return clean(value).toLowerCase().replace(/\s+/g, ' ');
  }

  function findLabelRow(labels, pattern) {
    for (var i = 0; i < labels.length; i++) {
      if (pattern.test(normLabel(labels[i]))) return i;
    }
    return -1;
  }

  /* labels is column B (or whichever column holds row labels), top to bottom.
     Returns 0-based row indexes. */
  function trackerLabelRows(labels) {
    return {
      studio: findLabelRow(labels, /^studio\s*#?$/),
      name: findLabelRow(labels, /^name$/),
      rented: findLabelRow(labels, /^rented\??$/),
      checkin: findLabelRow(labels, /^check-in checklist$/),
      moveIn: findLabelRow(labels, /^move-?in date$/),
      moveOutDate: findLabelRow(labels, /^move-?out date$/),
      moveOut: findLabelRow(labels, /^move-?out checklist$/),
      anchor: findLabelRow(labels, /pre-move-in checklist/)
    };
  }

  /* Tracker "Move-In Date" cell. existing is what the cell holds, already turned
     into yyyy-mm-dd when it was a real date (or a raw string otherwise).
     'write' fills a blank cell, 'same' leaves a matching date alone,
     'conflict' never overwrites a different value, 'skip' when there is no date. */
  function moveInDecision(existing, wanted) {
    var want = isoDateOnly(wanted);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(want)) return 'skip';
    var have = clean(existing);
    if (!have) return 'write';
    // Slash dates are calendar dates, not timestamps. Parsing them with Date
    // and then shifting to New York turns 12/8/26 into the previous day.
    var us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(have);
    var haveIso;
    if (us) {
      var y = us[3].length === 2 ? '20' + us[3] : us[3];
      haveIso = y + '-' + ('0' + us[1]).slice(-2) + '-' + ('0' + us[2]).slice(-2);
    } else {
      haveIso = isoDateOnly(have);
    }
    return haveIso === want ? 'same' : 'conflict';
  }

  function cardLabel(card) {
    if (card && card.moveInDate) return 'Move-in scheduled ' + formatCardDate(card.moveInDate);
    return 'New tenant';
  }

  /* events and tenants are already filtered to the windows the server uses.
     doneDealIds hides anything whose check-in is on file.
     Same Deal ID collapses to one card. A scheduled move-in wins the label. */
  function dedupeUpcoming(events, tenants, doneDealIds) {
    var done = {};
    (doneDealIds || []).forEach(function (id) {
      if (id) done[String(id)] = true;
    });
    var map = {};
    function keyFor(row) {
      if (row.dealId) return 'deal:' + row.dealId;
      if (row.contactId) return 'contact:' + row.contactId;
      return 'name:' + clean(row.name).toLowerCase() + '|' + clean(row.studio);
    }
    function blank(row) {
      return {
        dealId: row.dealId || '',
        contactId: row.contactId || '',
        name: clean(row.name),
        firstName: row.firstName || '',
        lastName: row.lastName || '',
        location: row.location || '',
        studio: row.studio == null ? '' : String(row.studio),
        moveInDate: '',
        tenantEntered: '',
        eventId: '',
        source: '',
        proType: row.proType || ''
      };
    }
    function fill(card, row) {
      if (!card.name && row.name) card.name = clean(row.name);
      if (!card.contactId && row.contactId) card.contactId = row.contactId;
      if (!card.dealId && row.dealId) card.dealId = row.dealId;
      if (!card.location && row.location) card.location = row.location;
      if (!card.studio && row.studio != null && String(row.studio) !== '') card.studio = String(row.studio);
      if (!card.firstName && row.firstName) card.firstName = row.firstName;
      if (!card.lastName && row.lastName) card.lastName = row.lastName;
      if (!card.proType && row.proType) card.proType = row.proType;
      if (!card.tenantEntered && row.tenantEntered) card.tenantEntered = row.tenantEntered;
    }
    (events || []).forEach(function (row) {
      if (row.dealId && done[String(row.dealId)]) return;
      var key = keyFor(row);
      if (!map[key]) map[key] = blank(row);
      fill(map[key], row);
      map[key].moveInDate = isoDateOnly(row.start || row.moveInDate || '') || map[key].moveInDate;
      map[key].eventId = row.eventId || map[key].eventId;
      map[key].source = map[key].source === 'tenant' || map[key].source === 'both' ? 'both' : 'event';
    });
    (tenants || []).forEach(function (row) {
      if (row.dealId && done[String(row.dealId)]) return;
      var key = keyFor(row);
      if (!map[key]) map[key] = blank(row);
      fill(map[key], row);
      if (map[key].source === 'event' || map[key].source === 'both') map[key].source = 'both';
      else map[key].source = 'tenant';
    });
    var cards = Object.keys(map).map(function (key) {
      var card = map[key];
      card.label = cardLabel(card);
      card.id = card.dealId || card.eventId || key;
      return card;
    });
    // A card with no Pro name (no Contact and no Deal name) is not shown.
    cards = cards.filter(function (card) { return !!clean(card.name); });
    cards.sort(function (a, b) {
      if (a.moveInDate && b.moveInDate && a.moveInDate !== b.moveInDate) return a.moveInDate < b.moveInDate ? -1 : 1;
      if (a.moveInDate && !b.moveInDate) return -1;
      if (!a.moveInDate && b.moveInDate) return 1;
      return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    });
    return cards;
  }

  /* A Tenant-stage deal is a home-screen card when it entered Tenant within
     `withinDays` (stage history), or when history is missing and the deal was
     modified within the window. Already-submitted check-ins are not cards. */
  function includeTenantDeal(deal, withinDays) {
    if (!deal) return false;
    if (deal.done) return false;
    var days = withinDays || TENANT_WINDOW_DAYS;
    var since = addDaysIso(deal.today || todayIso(new Date()), -days);
    // Only the date the Deal actually entered Tenant (Zoho stage history).
    // Deal Modified_Time is never used: bulk edits touch old tenants.
    if (!deal.stageEntered) return false;
    return isoDateOnly(deal.stageEntered) >= since;
  }

  function rollupDetails(details, captions, edited) {
    if (edited) return details == null ? '' : String(details);
    return (captions || []).map(function (c) { return clean(c); }).filter(function (c) { return c; }).join('\n');
  }

  function choiceLabel(choice) {
    if (choice === 'ok') return 'No Issues';
    if (choice === 'issues') return 'Issues';
    if (choice === 'na') return 'N/A';
    return '';
  }

  function pdfFileName(proName, studio) {
    var last = lastName(proName).toUpperCase() || 'PRO';
    var suite = folderStudio(studio) || 'suite';
    return 'Studio Condition Checklist - ' + last + ' - ' + suite + '.pdf';
  }

  function blankChecklist(prefill, today) {
    var name = clean(prefill && prefill.name);
    var parts = splitName(name);
    var items = {};
    ITEMS.forEach(function (item) {
      items[item.id] = { choice: '', details: '', detailsEdited: false };
    });
    return {
      dealId: (prefill && prefill.dealId) || '',
      contactId: (prefill && prefill.contactId) || '',
      eventId: (prefill && prefill.eventId) || '',
      location: (prefill && prefill.location) || '',
      studio: prefill && prefill.studio != null ? String(prefill.studio) : '',
      proName: name,
      proFirst: (prefill && prefill.firstName) || parts.first,
      proLast: (prefill && prefill.lastName) || parts.last,
      proNameEdited: false,
      moveInDate: today || todayIso(new Date()),
      notes: '',
      ownerFirst: 'Elizabeth',
      ownerLast: 'Cassutti',
      items: items,
      sourceLabel: (prefill && prefill.label) || '',
      proType: (prefill && prefill.proType) || '',
      equipment: {},
      equipmentNotes: {},
      equipmentOther: [],
      equipmentTouched: false
    };
  }

  function withEquipmentDefaults(form) {
    if (form.proType && form.location && !form.equipmentTouched) {
      form.equipment = defaultEquipment(form.proType, form.location);
    }
    return form;
  }

  function equipmentCatalog(location) {
    return EQUIPMENT.filter(function (item) {
      return !item.jaxOnly || location === 'JAX';
    });
  }

  function defaultEquipment(proType, location) {
    var checked = {};
    equipmentCatalog(location).forEach(function (item) {
      if (proType === 'hair') {
        checked[item.id] = item.id === 'chair' || item.id === 'mirror' || item.id === 'bowl' || item.id === 'colorbar' || (item.id === 'cart' && location === 'JAX');
      } else if (proType === 'esthetician' || proType === 'other') {
        checked[item.id] = false;
      } else {
        checked[item.id] = false;
      }
      if (item.id === 'heater') checked[item.id] = false;
    });
    return checked;
  }

  function proTypeFromText(value) {
    var text = clean(value).toLowerCase();
    if (!text) return '';
    if (/esthet|aesthetic|facial|skin care|lash|brow|wax/.test(text) || text === 'other' || text === 'esthetician/other') return 'esthetician';
    if (/hair|stylist|barber|colorist/.test(text)) return 'hair';
    return '';
  }

  function proTypeLabel(id) {
    if (id === 'hair') return 'Hair Stylist';
    if (id === 'esthetician' || id === 'other') return 'Esthetician/Other';
    return '';
  }

  function ensureFormEquipment(form) {
    if (!form.equipment) form.equipment = {};
    if (!form.equipmentNotes) form.equipmentNotes = {};
    if (!form.equipmentOther) form.equipmentOther = [];
    if (form.equipmentTouched == null) form.equipmentTouched = false;
    if (form.proType === 'other') form.proType = 'esthetician';
    if (!form.proType) form.proType = '';
    return form;
  }

  function equipmentLines(form) {
    ensureFormEquipment(form);
    var defaults = defaultEquipment(form.proType, form.location);
    var lines = equipmentCatalog(form.location).map(function (item) {
      var provided = !!form.equipment[item.id];
      var isDefault = !!defaults[item.id];
      return {
        id: item.id,
        label: item.label,
        provided: provided,
        isDefault: isDefault,
        note: (!provided && isDefault) ? clean(form.equipmentNotes[item.id]) : ''
      };
    });
    (form.equipmentOther || []).forEach(function (row) {
      var label = clean(row && row.label);
      if (!label) return;
      lines.push({ id: row.id || label, label: label, provided: true, custom: true, note: '' });
    });
    return lines;
  }

  function currentEquipment(form, updates) {
    var lines = equipmentLines(form).map(function (line) {
      return { id: line.id, label: line.label, provided: line.provided, custom: !!line.custom };
    });
    (updates || []).forEach(function (update) {
      if (!update || update.kind !== 'equipment') return;
      (update.changes || []).forEach(function (change) {
        var provided = change.action === 'issued';
        function stamp(line) {
          line.provided = provided;
          line.lastChange = { action: change.action, date: update.date, reason: clean(change.reason) };
        }
        if (change.customLabel) {
          var label = clean(change.customLabel);
          var found = null;
          lines.forEach(function (line) {
            if (line.custom && line.label.toLowerCase() === label.toLowerCase()) found = line;
          });
          if (provided) {
            if (found) stamp(found);
            else lines.push({ id: 'custom:' + label.toLowerCase(), label: label, provided: true, custom: true, lastChange: { action: 'issued', date: update.date, reason: clean(change.reason) } });
          } else if (found) stamp(found);
          return;
        }
        var hit = null;
        lines.forEach(function (line) {
          if (line.id === change.itemId) hit = line;
        });
        if (hit) stamp(hit);
        else if (provided) {
          var known = null;
          EQUIPMENT.forEach(function (item) { if (item.id === change.itemId) known = item; });
          if (known && !(known.jaxOnly && form.location !== 'JAX')) {
            lines.push({ id: known.id, label: known.label, provided: true, custom: false, lastChange: { action: 'issued', date: update.date, reason: clean(change.reason) } });
          }
        }
      });
    });
    return lines;
  }

  function equipmentSummary(lines, proType) {
    var parts = [];
    (lines || []).forEach(function (line) {
      if (line.lastChange) parts.push(equipmentChangeSentence({
        itemId: line.id,
        customLabel: line.custom ? line.label : '',
        action: line.lastChange.action,
        reason: line.lastChange.reason
      }, line.lastChange.date));
      else if (line.provided) parts.push(line.label);
    });
    var list = parts.length ? parts.join('; ') : 'None';
    var type = proTypeLabel(proType);
    return type ? type + ': ' + list : list;
  }

  var REMOVED_REASONS = [
    'Pro requested to use their own',
    'Moved to storage',
    'Damaged / replaced',
    'Pro moved out'
  ];
  var ISSUED_REASONS = ['Pro requested', 'Replacement'];
  var HEATER_REASONS = ['Pro requested', 'Suite runs cold', 'Replacement'];

  /* MM/dd/yyyy for a tracker cell. A Date at midnight in the script zone
     shifts to the previous day when the spreadsheet zone is behind it. */
  function trackerDateText(iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateOnly(iso));
    if (!match) return '';
    return match[2] + '/' + match[3] + '/' + match[1];
  }

  /* The object submitted to the server. The phone used to copy a short list of
     fields and drop proType and equipment, so the PDF and checklist.json
     were saved without the equipment section. */
  function submitFields(form) {
    form = form || {};
    ensureFormEquipment(form);
    var equipment = {};
    Object.keys(form.equipment || {}).forEach(function (id) {
      equipment[id] = !!form.equipment[id];
    });
    var notes = {};
    Object.keys(form.equipmentNotes || {}).forEach(function (id) {
      notes[id] = form.equipmentNotes[id];
    });
    return {
      dealId: form.dealId || '',
      contactId: form.contactId || '',
      eventId: form.eventId || '',
      location: form.location || '',
      studio: form.studio == null ? '' : String(form.studio),
      proName: displayName(form),
      proFirst: form.proFirst || '',
      proLast: form.proLast || '',
      moveInDate: isoDateOnly(form.moveInDate),
      notes: form.notes || '',
      ownerFirst: form.ownerFirst || '',
      ownerLast: form.ownerLast || '',
      items: form.items || {},
      proType: form.proType || '',
      equipment: equipment,
      equipmentNotes: notes,
      equipmentOther: (form.equipmentOther || []).map(function (row) {
        return { id: row && row.id || '', label: clean(row && row.label) };
      }).filter(function (row) { return row.label; }),
      equipmentTouched: !!form.equipmentTouched
    };
  }

  function formatUsDate(iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateOnly(iso));
    if (!match) return '';
    return match[2] + '/' + match[3] + '/' + match[1];
  }

  function equipmentChangeSentence(change, date) {
    change = change || {};
    var name = change.customLabel ? clean(change.customLabel) : '';
    if (!name) EQUIPMENT.forEach(function (item) { if (item.id === change.itemId) name = item.label; });
    var verb = change.action === 'removed' ? 'removed' : 'issued';
    var sentence = name + ' ' + verb + ' ' + formatUsDate(date || change.date);
    var reason = clean(change.reason);
    if (reason) sentence += ', ' + reason;
    return sentence;
  }

  function equipmentChangeLabel(change, date) {
    return equipmentChangeSentence(change, date);
  }

  function answeredCount(items) {
    var n = 0;
    ITEMS.forEach(function (item) {
      var row = items && items[item.id];
      if (row && CHOICES.indexOf(row.choice) !== -1) n++;
    });
    return n;
  }

  function validate(form, extras) {
    var errors = [];
    if (!clean(form.proName) && !(clean(form.proFirst) || clean(form.proLast))) errors.push('Add the Pro’s name.');
    if (!clean(form.studio)) errors.push('Add the studio number.');
    if (!form.location || !LOCATIONS[form.location]) errors.push('Choose JAX or STJ.');
    if (!isoDateOnly(form.moveInDate)) errors.push('Add the move-in date.');
    if (!clean(form.ownerFirst) && !clean(form.ownerLast)) errors.push('Add the owner name.');
    if (!proTypeLabel(form.proType)) errors.push('Choose Hair Stylist or Esthetician/Other.');
    var missing = ITEMS.filter(function (item) {
      var row = form.items && form.items[item.id];
      return !row || CHOICES.indexOf(row.choice) === -1;
    });
    if (missing.length) errors.push('Still need a choice on ' + missing.length + (missing.length === 1 ? ' item.' : ' items.'));
    extras = extras || {};
    if (!extras.ownerSigned) errors.push('Owner signature is missing.');
    if (!extras.proSigned) errors.push('Pro signature is missing.');
    return errors;
  }

  function extractHyperlink(value) {
    var s = String(value == null ? '' : value).trim();
    var quoted = /HYPERLINK\(\s*"([^"]+)"/i.exec(s) || /HYPERLINK\(\s*'([^']+)'/i.exec(s);
    if (quoted) return quoted[1];
    if (/^https?:\/\//i.test(s)) return s;
    return '';
  }

  function updateItems() {
    var list = ITEMS.map(function (item) {
      return { id: item.id, title: item.title };
    });
    list.push({ id: 'other', title: 'Other' });
    return list;
  }

  function updateItemTitle(id) {
    if (id === 'other') return 'Other';
    var item = itemById(id);
    return item ? item.title : '';
  }

  function updatePhotoName(isoDate, index) {
    return 'Update ' + isoDateOnly(isoDate) + ' ' + pad2(index) + '.jpg';
  }

  function nextUpdateIndex(isoDate, existingNames) {
    var iso = isoDateOnly(isoDate);
    var max = 0;
    var pattern = new RegExp('^Update ' + iso.replace(/-/g, '\\-') + ' (\\d+)');
    (existingNames || []).forEach(function (name) {
      var match = pattern.exec(String(name || ''));
      if (match) max = Math.max(max, Number(match[1]));
    });
    return max + 1;
  }

  function nextUpdatePhotoName(isoDate, existingNames) {
    return updatePhotoName(isoDate, nextUpdateIndex(isoDate, existingNames));
  }

  function updateNoteTitle(isoDate) {
    return 'Pro Check-In Update ' + formatPdfDate(isoDateOnly(isoDate));
  }

  function priorPdfName(canonicalName, isoDate, existingNames) {
    var base = String(canonicalName || 'checklist.pdf').replace(/\.pdf$/i, '');
    var stem = base + ' (original ' + isoDateOnly(isoDate) + ')';
    var name = stem + '.pdf';
    var taken = {};
    (existingNames || []).forEach(function (entry) { taken[entry] = true; });
    var n = 2;
    while (taken[name]) {
      name = stem + ' ' + n + '.pdf';
      n++;
    }
    return name;
  }

  function validateUpdate(update, extras) {
    var errors = [];
    update = update || {};
    extras = extras || {};
    if (!isoDateOnly(update.date)) errors.push('Add the date.');
    if (update.kind === 'equipment') {
      if (!update.changes || !update.changes.length) errors.push('Mark at least one item as issued or removed.');
    } else if (!updateItemTitle(update.itemId)) errors.push('Choose an item.');
    if (!extras.ownerSigned) errors.push('Elizabeth’s signature is required.');
    return errors;
  }

  function describeUpdate(update) {
    update = update || {};
    if (update.kind === 'equipment') {
      var changes = update.changes || [];
      return {
        heading: 'Equipment change — ' + formatPdfDate(update.date),
        item: changes.map(function (change) { return equipmentChangeSentence(change, update.date); }).join('; '),
        preset: '',
        note: clean(update.note),
        photos: update.photos || []
      };
    }
    return {
      heading: 'Update — ' + formatPdfDate(update.date),
      item: updateItemTitle(update.itemId),
      preset: update.imageCaused ? UPDATE_PRESET : '',
      note: clean(update.note),
      photos: update.photos || []
    };
  }

  /* Returns a new list. The original walkthrough object is not copied into the update. */
  function appendUpdate(existing, update) {
    var copy = (existing || []).slice();
    copy.push(update);
    return copy;
  }

  function shouldWriteSnapshot(existingFile) {
    return !existingFile;
  }

  function optionLabel(list, id) {
    var found = '';
    (list || []).forEach(function (item) { if (item.id === id) found = item.label; });
    return found;
  }

  function conditionLabel(id) { return optionLabel(MOVEOUT_CONDITIONS, id); }
  function returnLabel(id) { return optionLabel(EQUIPMENT_RETURN, id); }
  function keyLabel(id) { return optionLabel(KEY_STATUSES, id); }

  function returnNeedsPhoto(status) {
    return status === 'returned-damaged' || status === 'missing';
  }

  function issuedEquipment(form, updates) {
    return currentEquipment(form || {}, updates || []).filter(function (line) {
      return line.provided;
    }).map(function (line) {
      return { id: line.id, label: line.label, custom: !!line.custom };
    });
  }

  function blankMoveOut(row, today) {
    row = row || {};
    return {
      date: isoDateOnly(today) || '',
      location: row.location || '',
      studio: row.studio || '',
      name: row.name || '',
      dealId: row.dealId || '',
      contactId: row.contactId || '',
      areas: {},
      issued: [],
      returns: {},
      otherItems: [],
      keys: '',
      notes: '',
      noProSignature: false,
      noProReason: '',
      ownerFirst: 'Elizabeth',
      ownerLast: 'Cassutti'
    };
  }

  function markAreasGood(moveout) {
    moveout = moveout || {};
    if (!moveout.areas) moveout.areas = {};
    ITEMS.forEach(function (item) { moveout.areas[item.id] = 'good'; });
    return moveout;
  }

  function moveOutIssueCount(moveout) {
    moveout = moveout || {};
    var n = 0;
    ITEMS.forEach(function (item) {
      var condition = moveout.areas && moveout.areas[item.id];
      if (condition && condition !== 'good') n++;
    });
    (moveout.issued || []).forEach(function (item) {
      var status = moveout.returns && moveout.returns[item.id];
      if (returnNeedsPhoto(status)) n++;
    });
    (moveout.otherItems || []).forEach(function (item) {
      if (clean(item.label) && returnNeedsPhoto(item.status)) n++;
    });
    return n;
  }

  function moveOutSummaryLine(moveout) {
    var n = moveOutIssueCount(moveout);
    if (!n) return 'No damage found';
    return n + (n === 1 ? ' issue found' : ' issues found');
  }

  function validateMoveOut(moveout, extras) {
    moveout = moveout || {};
    extras = extras || {};
    var photos = extras.photos || {};
    var errors = [];
    if (!isoDateOnly(moveout.date)) errors.push('Add the move-out date.');
    if (!clean(moveout.name)) errors.push('Choose a Pro.');
    ITEMS.forEach(function (item) {
      var condition = moveout.areas && moveout.areas[item.id];
      if (!conditionLabel(condition)) {
        errors.push('Choose a condition for ' + item.title + '.');
        return;
      }
      if (condition !== 'good' && !(photos[item.id] > 0)) errors.push('Add a photo of ' + item.title + '.');
    });
    (moveout.issued || []).forEach(function (item) {
      var status = moveout.returns && moveout.returns[item.id];
      if (!returnLabel(status)) {
        errors.push('Choose a status for ' + item.label + '.');
        return;
      }
      if (returnNeedsPhoto(status) && !(photos['equip:' + item.id] > 0)) errors.push('Add a photo of ' + item.label + '.');
    });
    (moveout.otherItems || []).forEach(function (item) {
      var label = clean(item && item.label);
      if (!label) return;
      if (!returnLabel(item.status)) errors.push('Choose a status for ' + label + '.');
      else if (returnNeedsPhoto(item.status) && !(photos['equip:' + item.id] > 0)) errors.push('Add a photo of ' + label + '.');
    });
    if (!keyLabel(moveout.keys)) errors.push('Say what happened to the keys.');
    if (!extras.ownerSigned) errors.push('Elizabeth’s signature is required.');
    if (!moveout.noProSignature && !extras.proSigned) {
      errors.push('The Pro needs to sign, or check PRO did not provide signature.');
    }
    return errors;
  }

  function moveOutPdfName(proName, studio) {
    var last = lastName(proName).toUpperCase() || 'PRO';
    var suite = folderStudio(studio) || 'suite';
    return 'Move-Out Checklist - ' + last + ' - ' + suite + '.pdf';
  }

  function moveOutPhotoName(isoDate, itemId, index) {
    var item = itemById(itemId);
    var label = item ? item.file : (String(itemId || 'photo').indexOf('equip:') === 0 ? 'Equipment' : '360');
    return 'Move-Out ' + isoDateOnly(isoDate) + ' ' + label + ' ' + pad2(index) + '.jpg';
  }

  function moveOutNoteTitle(isoDate) {
    return MOVEOUT_NOTE + ' ' + formatPdfDate(isoDateOnly(isoDate));
  }

  function formerSuiteName(studio) {
    return 'Suite ' + (folderStudio(studio) || clean(studio) || '?');
  }

  function linkDecision(existing, wanted) {
    var have = extractHyperlink(existing) || (/^https?:\/\//i.test(clean(existing)) ? clean(existing) : '');
    var want = clean(wanted);
    if (!want) return 'skip';
    if (!have) return 'write';
    return have === want ? 'same' : 'conflict';
  }

  function displayName(form) {
    var full = clean(form.proName);
    if (full) return full;
    return clean((form.proFirst || '') + ' ' + (form.proLast || ''));
  }

  return {
    VERSION: VERSION,
    MONTHS: MONTHS,
    LOCATIONS: LOCATIONS,
    ITEMS: ITEMS,
    GENERAL_N: GENERAL_N,
    CHOICES: CHOICES,
    CHECKIN_ROW_LABEL: CHECKIN_ROW_LABEL,
    NOTE_TITLE: NOTE_TITLE,
    UPDATE_PRESET: UPDATE_PRESET,
    EQUIPMENT: EQUIPMENT,
    PRO_TYPES: PRO_TYPES,
    PHOTOS_FOLDER_NAME: PHOTOS_FOLDER_NAME,
    FORMER_PROS_FOLDER: FORMER_PROS_FOLDER,
    MOVEOUT_DATE_LABEL: MOVEOUT_DATE_LABEL,
    MOVEOUT_ROW_LABEL: MOVEOUT_ROW_LABEL,
    MOVEOUT_NOTE: MOVEOUT_NOTE,
    NO_SIG_LINE: NO_SIG_LINE,
    MOVEOUT_CONDITIONS: MOVEOUT_CONDITIONS,
    EQUIPMENT_RETURN: EQUIPMENT_RETURN,
    KEY_STATUSES: KEY_STATUSES,
    NO_SIG_REASONS: NO_SIG_REASONS,
    TENANT_WINDOW_DAYS: TENANT_WINDOW_DAYS,
    MOVEIN_WINDOW_DAYS: MOVEIN_WINDOW_DAYS,
    MOVEIN_LOOKBACK_DAYS: MOVEIN_LOOKBACK_DAYS,
    itemById: itemById,
    fullItemText: fullItemText,
    isoDateOnly: isoDateOnly,
    todayIso: todayIso,
    formatPdfDate: formatPdfDate,
    formatCardDate: formatCardDate,
    addDaysIso: addDaysIso,
    locationFromZoho: locationFromZoho,
    locationByCode: locationByCode,
    parseStudio: parseStudio,
    studiosCompatible: studiosCompatible,
    studioText: studioText,
    folderStudio: folderStudio,
    nameTokens: nameTokens,
    namesMatch: namesMatch,
    splitName: splitName,
    lastName: lastName,
    folderName: folderName,
    photoFileName: photoFileName,
    isPersonName: isPersonName,
    isCurrentColumn: isCurrentColumn,
    compareStudio: compareStudio,
    directoryRows: directoryRows,
    findTrackerColumn: findTrackerColumn,
    normLabel: normLabel,
    trackerLabelRows: trackerLabelRows,
    moveInDecision: moveInDecision,
    cardLabel: cardLabel,
    dedupeUpcoming: dedupeUpcoming,
    includeTenantDeal: includeTenantDeal,
    rollupDetails: rollupDetails,
    choiceLabel: choiceLabel,
    pdfFileName: pdfFileName,
    blankChecklist: blankChecklist,
    answeredCount: answeredCount,
    validate: validate,
    updateItems: updateItems,
    updateItemTitle: updateItemTitle,
    updatePhotoName: updatePhotoName,
    nextUpdateIndex: nextUpdateIndex,
    nextUpdatePhotoName: nextUpdatePhotoName,
    updateNoteTitle: updateNoteTitle,
    priorPdfName: priorPdfName,
    validateUpdate: validateUpdate,
    describeUpdate: describeUpdate,
    appendUpdate: appendUpdate,
    shouldWriteSnapshot: shouldWriteSnapshot,
    withEquipmentDefaults: withEquipmentDefaults,
    equipmentCatalog: equipmentCatalog,
    defaultEquipment: defaultEquipment,
    proTypeFromText: proTypeFromText,
    proTypeLabel: proTypeLabel,
    ensureFormEquipment: ensureFormEquipment,
    equipmentLines: equipmentLines,
    currentEquipment: currentEquipment,
    equipmentSummary: equipmentSummary,
    REMOVED_REASONS: REMOVED_REASONS,
    ISSUED_REASONS: ISSUED_REASONS,
    HEATER_REASONS: HEATER_REASONS,
    trackerDateText: trackerDateText,
    submitFields: submitFields,
    formatUsDate: formatUsDate,
    equipmentChangeSentence: equipmentChangeSentence,
    equipmentChangeLabel: equipmentChangeLabel,
    conditionLabel: conditionLabel,
    returnLabel: returnLabel,
    keyLabel: keyLabel,
    returnNeedsPhoto: returnNeedsPhoto,
    issuedEquipment: issuedEquipment,
    blankMoveOut: blankMoveOut,
    markAreasGood: markAreasGood,
    moveOutIssueCount: moveOutIssueCount,
    moveOutSummaryLine: moveOutSummaryLine,
    validateMoveOut: validateMoveOut,
    moveOutPdfName: moveOutPdfName,
    moveOutPhotoName: moveOutPhotoName,
    moveOutNoteTitle: moveOutNoteTitle,
    formerSuiteName: formerSuiteName,
    linkDecision: linkDecision,
    displayName: displayName,
    extractHyperlink: extractHyperlink,
    clean: clean
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CheckinLogic;
