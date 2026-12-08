/* Zoho CRM for Pro Check-In.
   Script Properties: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_DC.
   DC is the accounts host suffix: com, eu, in, au, jp, ca. IMAGE uses com.

   The Deal Stage value and the Events "Move In Day" field are read from
   settings/fields the first time Zoho answers, then cached. This repo could
   not call Zoho (no token in source control), so the live picklist is
   confirmed on the setup page after the refresh token is saved. */

var ZOHO_SCOPES = [
  'ZohoCRM.modules.ALL',
  'ZohoCRM.settings.fields.READ',
  'ZohoCRM.settings.ALL',
  'ZohoCRM.modules.notes.ALL',
  'ZohoCRM.modules.attachments.ALL',
  'ZohoCRM.coql.READ'
];

function zohoConfigured_() {
  var p = PropertiesService.getScriptProperties();
  return !!(p.getProperty('ZOHO_CLIENT_ID') && p.getProperty('ZOHO_CLIENT_SECRET') && p.getProperty('ZOHO_REFRESH_TOKEN'));
}

function zohoDc_() {
  return PropertiesService.getScriptProperties().getProperty('ZOHO_DC') || 'com';
}

function zohoApi_() {
  var cached = CacheService.getScriptCache().get('zoho_api_domain');
  if (cached) return cached;
  var map = {
    com: 'https://www.zohoapis.com',
    eu: 'https://www.zohoapis.eu',
    in: 'https://www.zohoapis.in',
    au: 'https://www.zohoapis.com.au',
    jp: 'https://www.zohoapis.jp',
    ca: 'https://www.zohoapis.ca'
  };
  return map[zohoDc_()] || map.com;
}

function zohoToken_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('zoho_access_token');
  if (hit) return hit;
  var p = PropertiesService.getScriptProperties();
  var resp = UrlFetchApp.fetch('https://accounts.zoho.' + zohoDc_() + '/oauth/v2/token', {
    method: 'post',
    payload: {
      refresh_token: p.getProperty('ZOHO_REFRESH_TOKEN'),
      client_id: p.getProperty('ZOHO_CLIENT_ID'),
      client_secret: p.getProperty('ZOHO_CLIENT_SECRET'),
      grant_type: 'refresh_token'
    },
    muteHttpExceptions: true
  });
  var json = parseJson_(resp.getContentText());
  if (!json.access_token) {
    throw new Error('Zoho token refresh failed (' + resp.getResponseCode() + '). ' + (json.error || 'no access_token'));
  }
  if (json.api_domain) cache.put('zoho_api_domain', json.api_domain, 21600);
  var seconds = Math.max(60, Number(json.expires_in || 3600) - 120);
  cache.put('zoho_access_token', json.access_token, seconds);
  return json.access_token;
}

function zohoFetch_(path, options) {
  options = options || {};
  var url = /^https?:/i.test(path) ? path : zohoApi_() + path;
  var headers = options.headers || {};
  headers.Authorization = 'Zoho-oauthtoken ' + zohoToken_();
  var req = {
    method: options.method || 'get',
    headers: headers,
    muteHttpExceptions: true
  };
  if (options.payload != null) req.payload = options.payload;
  if (options.contentType) req.contentType = options.contentType;
  var resp = UrlFetchApp.fetch(url, req);
  var code = resp.getResponseCode();
  var json = parseJson_(resp.getContentText());
  if (code === 204) return { code: 204, data: [] };
  if (code >= 300) {
    var msg = json.message || json.error || json.code || resp.getContentText() || 'Zoho error';
    var err = new Error('Zoho ' + code + ' ' + String(msg).slice(0, 240));
    err.status = code;
    throw err;
  }
  json.code = code;
  return json;
}

function zohoSearchAll_(module, criteria, fields) {
  var rows = [];
  var page = 1;
  while (page <= 4) {
    var path = '/crm/v6/' + module + '/search?criteria=' + encodeURIComponent(criteria) +
      '&per_page=200&page=' + page + '&fields=' + encodeURIComponent(fields);
    var res = zohoFetch_(path);
    rows = rows.concat(res.data || []);
    if (!res.info || !res.info.more_records) break;
    page++;
  }
  return rows;
}

function resolveTenantStage_() {
  var props = PropertiesService.getScriptProperties();
  var cached = props.getProperty('CHECKIN_TENANT_STAGE');
  if (cached) return cached;
  var res = zohoFetch_('/crm/v6/settings/fields?module=Deals');
  var fields = res.fields || [];
  var stage = null;
  for (var i = 0; i < fields.length; i++) {
    if (fields[i].api_name === 'Stage') stage = fields[i];
  }
  if (!stage) throw new Error('Deals has no Stage field.');
  var values = stage.pick_list_values || [];
  var match = null;
  var seen = [];
  for (var j = 0; j < values.length; j++) {
    var actual = String(values[j].actual_value || '');
    var display = String(values[j].display_value || '');
    seen.push(display || actual);
    var actualHit = actual.trim().toLowerCase() === 'tenant';
    var displayHit = display.trim().toLowerCase() === 'tenant';
    if (actualHit || displayHit) {
      match = { actual: actual || display, display: display || actual };
      if (displayHit) break;
    }
  }
  if (!match) {
    throw new Error('No Deal Stage picklist value equals "Tenant". Values: ' + seen.join(', '));
  }
  props.setProperty('CHECKIN_TENANT_STAGE', match.actual);
  props.setProperty('CHECKIN_TENANT_STAGE_LABEL', match.display);
  props.setProperty('CHECKIN_TENANT_STAGE_CHOICES', seen.join(' | ').slice(0, 450));
  return match.actual;
}

function resolveMoveInField_() {
  var props = PropertiesService.getScriptProperties();
  var cached = props.getProperty('CHECKIN_MOVEIN_FIELD');
  if (cached) return cached;
  var res = zohoFetch_('/crm/v6/settings/fields?module=Events');
  var fields = res.fields || [];
  var found = '';
  var foundValue = 'Move In Day';
  for (var i = 0; i < fields.length; i++) {
    var values = fields[i].pick_list_values || [];
    for (var j = 0; j < values.length; j++) {
      var display = String(values[j].display_value || '').trim().toLowerCase();
      var actual = String(values[j].actual_value || '').trim().toLowerCase();
      if (display === 'move in day' || actual === 'move in day') {
        found = fields[i].api_name;
        foundValue = values[j].actual_value || values[j].display_value || 'Move In Day';
        break;
      }
    }
    if (found) break;
  }
  if (!found) {
    for (var k = 0; k < fields.length; k++) {
      if (fields[k].api_name === 'Tenant_Sales_Appointments') found = fields[k].api_name;
    }
  }
  if (!found) {
    throw new Error('No Events picklist contains "Move In Day", and Tenant_Sales_Appointments was not found.');
  }
  props.setProperty('CHECKIN_MOVEIN_FIELD', found);
  props.setProperty('CHECKIN_MOVEIN_VALUE', foundValue);
  return found;
}

function etOffset_(date) {
  try {
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'longOffset'
    });
    var parts = fmt.formatToParts(date || new Date());
    var tz = '';
    parts.forEach(function (p) { if (p.type === 'timeZoneName') tz = p.value; });
    var m = /([+-]\d{2}:\d{2})/.exec(tz);
    if (m) return m[1];
  } catch (err) {}
  return '-05:00';
}

function lookupId_(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.id ? String(value.id) : '';
}

function lookupName_(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.name ? String(value.name) : '';
}

function locationOf_(value) {
  if (!value) return '';
  return CheckinLogic.locationFromZoho(lookupId_(value), lookupName_(value));
}

function listMoveInEvents_() {
  var field = resolveMoveInField_();
  var choice = PropertiesService.getScriptProperties().getProperty('CHECKIN_MOVEIN_VALUE') || 'Move In Day';
  var today = CheckinLogic.todayIso(new Date());
  var startDay = CheckinLogic.addDaysIso(today, -CheckinLogic.MOVEIN_LOOKBACK_DAYS);
  var endDay = CheckinLogic.addDaysIso(today, CheckinLogic.MOVEIN_WINDOW_DAYS);
  var off = etOffset_();
  var criteria = '((' + field + ':equals:' + choice + ')and(Start_DateTime:greater_equal:' + startDay +
    'T00:00:00' + off + ')and(Start_DateTime:less_equal:' + endDay + 'T23:59:59' + off + '))';
  var events = zohoSearchAll_('Events', criteria, 'id,Event_Title,Start_DateTime,Who_Id,What_Id,' + field);
  return events.map(function (ev) {
    return {
      eventId: ev.id,
      dealId: lookupId_(ev.What_Id),
      contactId: lookupId_(ev.Who_Id),
      name: lookupName_(ev.Who_Id),
      start: ev.Start_DateTime || '',
      title: ev.Event_Title || ''
    };
  });
}

function searchDeals_(criteria) {
  try {
    return zohoSearchAll_('Deals', criteria, 'id,Deal_Name,Stage,Modified_Time,Contact_Name,Location');
  } catch (err) {
    return zohoSearchAll_('Deals', criteria, 'id,Deal_Name,Stage,Modified_Time,Contact_Name');
  }
}

/* "New tenant" cards: Deals whose current Stage is Tenant AND whose Zoho stage
   history shows they moved into Tenant within the last 30 days.
   Stage history is the DealHistory module (Deals related list "Stage History").
   A row with Moved_To__s = Tenant is a transition into Tenant; its Modified_Time
   is when that happened. Rows with Stage = Tenant are later edits while in
   Tenant and are ignored. Deal Modified_Time is never used. */
function listTenantDeals_() {
  var stage = resolveTenantStage_();
  var today = CheckinLogic.todayIso(new Date());
  var since = CheckinLogic.addDaysIso(today, -CheckinLogic.TENANT_WINDOW_DAYS);
  var entered = tenantEnteredSince_(stage, since);
  var ids = Object.keys(entered);
  if (!ids.length) return [];
  var deals = fetchRecords_('Deals', ids, 'Deal_Name,Stage,Contact_Name,Location');
  if (!Object.keys(deals).length) deals = fetchRecords_('Deals', ids, 'Deal_Name,Stage,Contact_Name');
  var done = doneSet_();
  var rows = [];
  ids.forEach(function (id) {
    var deal = deals[id];
    if (!deal) return;
    if (String(deal.Stage || '').trim().toLowerCase() !== String(stage).trim().toLowerCase()) return;
    if (done[String(id)]) return;
    if (!CheckinLogic.includeTenantDeal({ today: today, stageEntered: entered[id], done: false }, CheckinLogic.TENANT_WINDOW_DAYS)) return;
    rows.push({
      dealId: String(id),
      contactId: lookupId_(deal.Contact_Name),
      name: lookupName_(deal.Contact_Name) || String(deal.Deal_Name || ''),
      location: locationOf_(deal.Location),
      studio: '',
      tenantEntered: entered[id]
    });
  });
  return rows;
}

function coqlAll_(query) {
  var rows = [];
  var offset = 0;
  for (var page = 0; page < 10; page++) {
    var res = zohoFetch_('/crm/v6/coql', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ select_query: query + ' limit ' + offset + ', 2000' })
    });
    rows = rows.concat(res.data || []);
    if (!res.info || !res.info.more_records) break;
    offset += 2000;
  }
  return rows;
}

/* Returns { dealId: latest date (ISO datetime) the Deal moved into the stage },
   only for transitions on or after sinceIso (yyyy-mm-dd). */
function tenantEnteredSince_(stageName, sinceIso) {
  var safeStage = String(stageName || 'Tenant').replace(/'/g, "\\'");
  var query = "select Potential_Name, Stage, Moved_To__s, Modified_Time from DealHistory" +
    " where Moved_To__s = '" + safeStage + "'" +
    " and Modified_Time >= '" + sinceIso + 'T00:00:00' + etOffset_() + "'" +
    ' order by Modified_Time desc';
  var rows = coqlAll_(query);
  var map = {};
  rows.forEach(function (row) {
    var id = lookupId_(row.Potential_Name);
    if (!id) return;
    if (String(row.Moved_To__s || '').trim().toLowerCase() !== String(stageName).trim().toLowerCase()) return;
    var when = String(row.Modified_Time || '');
    if (!when) return;
    if (!map[id] || when > map[id]) map[id] = when;
  });
  return map;
}

function hydrate_(rows) {
  var dealIds = [];
  var contactIds = [];
  rows.forEach(function (row) {
    if (row.dealId && dealIds.indexOf(row.dealId) === -1) dealIds.push(row.dealId);
    if (row.contactId && contactIds.indexOf(row.contactId) === -1) contactIds.push(row.contactId);
  });
  var deals = fetchRecords_('Deals', dealIds, 'Deal_Name,Contact_Name,Location,Stage');
  deals = Object.keys(deals).length ? deals : fetchRecords_('Deals', dealIds, 'Deal_Name,Contact_Name,Stage');
  rows.forEach(function (row) {
    var deal = deals[row.dealId];
    if (!deal) return;
    if (!row.contactId) row.contactId = lookupId_(deal.Contact_Name);
    if (!row.name) row.name = lookupName_(deal.Contact_Name);
    if (!row.name && deal.Deal_Name) row.name = String(deal.Deal_Name);
    if (!row.location) row.location = locationOf_(deal.Location);
    if (row.contactId && contactIds.indexOf(row.contactId) === -1) contactIds.push(row.contactId);
  });
  var contacts = fetchRecords_('Contacts', contactIds, 'First_Name,Last_Name,Full_Name,Location');
  if (!Object.keys(contacts).length) {
    contacts = fetchRecords_('Contacts', contactIds, 'First_Name,Last_Name,Full_Name');
  }
  var studios = fetchStudios_(dealIds);
  rows.forEach(function (row) {
    var contact = contacts[row.contactId] || {};
    if (contact.Full_Name && !row.name) row.name = contact.Full_Name;
    if (contact.First_Name) row.firstName = contact.First_Name;
    if (contact.Last_Name) row.lastName = contact.Last_Name;
    if ((!row.firstName || !row.lastName) && row.name) {
      var parts = CheckinLogic.splitName(row.name);
      if (!row.firstName) row.firstName = parts.first;
      if (!row.lastName) row.lastName = parts.last;
    }
    if (!row.location) row.location = locationOf_(contact.Location);
    var studio = studios[row.dealId];
    if (studio) {
      if (!row.studio) row.studio = CheckinLogic.studioText(studio.studio);
      if (!row.location) row.location = locationOf_(studio.location);
    }
  });
  attachProTypes_(rows);
}

function proTypeFromRecord_(record) {
  if (!record) return '';
  var pattern = /profession|service_type|type_of_service|pro_type|specialty|occupation/i;
  var keys = Object.keys(record);
  for (var i = 0; i < keys.length; i++) {
    if (!pattern.test(keys[i])) continue;
    var value = record[keys[i]];
    if (value && typeof value === 'object') value = value.name || value.display_value || '';
    var typed = CheckinLogic.proTypeFromText(value);
    if (typed) return typed;
  }
  return '';
}

function attachProTypes_(rows) {
  var contactIds = [];
  var dealIds = [];
  rows.forEach(function (row) {
    if (row.contactId && contactIds.indexOf(row.contactId) === -1) contactIds.push(row.contactId);
    if (row.dealId && dealIds.indexOf(row.dealId) === -1) dealIds.push(row.dealId);
  });
  var fields = 'Profession,Service_Type,Type_of_Service,Pro_Type,Specialty,Occupation';
  var contacts = fetchRecords_('Contacts', contactIds, fields);
  var deals = fetchRecords_('Deals', dealIds, fields);
  rows.forEach(function (row) {
    var typed = proTypeFromRecord_(contacts[row.contactId]) || proTypeFromRecord_(deals[row.dealId]);
    if (typed) row.proType = typed;
  });
}

function fetchRecords_(module, ids, fields) {
  var map = {};
  if (!ids.length) return map;
  var token = zohoToken_();
  var api = zohoApi_();
  var reqs = ids.slice(0, 40).map(function (id) {
    return {
      url: api + '/crm/v6/' + module + '/' + id + '?fields=' + encodeURIComponent(fields),
      method: 'get',
      headers: { Authorization: 'Zoho-oauthtoken ' + token },
      muteHttpExceptions: true
    };
  });
  var responses = UrlFetchApp.fetchAll(reqs);
  responses.forEach(function (resp, i) {
    if (resp.getResponseCode() >= 300) return;
    var json = parseJson_(resp.getContentText());
    var row = json.data && json.data[0];
    if (row) map[ids[i]] = row;
  });
  return map;
}

function fetchStudios_(dealIds) {
  var map = {};
  if (!dealIds.length) return map;
  var token = zohoToken_();
  var api = zohoApi_();
  function requests(fields) {
    return dealIds.slice(0, 40).map(function (id) {
      var criteria = '(Tenant_Sale:equals:' + id + ')';
      return {
        url: api + '/crm/v6/Tenant_Onboarding/search?criteria=' + encodeURIComponent(criteria) +
          '&fields=' + encodeURIComponent(fields) + '&per_page=5',
        method: 'get',
        headers: { Authorization: 'Zoho-oauthtoken ' + token },
        muteHttpExceptions: true
      };
    });
  }
  var responses = UrlFetchApp.fetchAll(requests('Studio_Number,Tenant_Sale,Location'));
  var bad = 0;
  responses.forEach(function (resp) { if (resp.getResponseCode() >= 300 && resp.getResponseCode() !== 204) bad++; });
  if (bad === responses.length) {
    responses = UrlFetchApp.fetchAll(requests('Studio_Number,Tenant_Sale'));
  }
  responses.forEach(function (resp, i) {
    if (resp.getResponseCode() >= 300) return;
    var json = parseJson_(resp.getContentText());
    var rows = json.data || [];
    var picked = null;
    for (var r = 0; r < rows.length; r++) {
      if (rows[r].Studio_Number != null && String(rows[r].Studio_Number) !== '') { picked = rows[r]; break; }
    }
    if (!picked && rows.length) picked = rows[0];
    if (!picked) return;
    map[dealIds[i]] = { studio: picked.Studio_Number, location: picked.Location || null };
  });
  return map;
}

function noteDoneIds_(ids) {
  var found = [];
  if (!ids.length) return found;
  var token = zohoToken_();
  var api = zohoApi_();
  var slice = ids.slice(0, 30);
  var reqs = slice.map(function (id) {
    return {
      url: api + '/crm/v6/Deals/' + id + '/Notes?fields=Note_Title&per_page=20',
      method: 'get',
      headers: { Authorization: 'Zoho-oauthtoken ' + token },
      muteHttpExceptions: true
    };
  });
  var responses = UrlFetchApp.fetchAll(reqs);
  responses.forEach(function (resp, i) {
    if (resp.getResponseCode() >= 300) return;
    var notes = parseJson_(resp.getContentText()).data || [];
    for (var n = 0; n < notes.length; n++) {
      if (String(notes[n].Note_Title || '').trim().toLowerCase() === CheckinLogic.NOTE_TITLE.toLowerCase()) {
        found.push(String(slice[i]));
        break;
      }
    }
  });
  return found;
}

function zohoRecordCheckin_(dealId, contactId, pdfBlob, folderUrl, pdfUrl, noteTitle, equipmentSummary, extra) {
  if (!zohoConfigured_()) return { ok: false, connected: false, notice: 'Zoho not connected' };
  var module = dealId ? 'Deals' : (contactId ? 'Contacts' : '');
  var id = dealId || contactId;
  if (!module) return { ok: false, connected: true, notice: 'No Deal or Contact id, so nothing was attached in Zoho.' };
  var label = module === 'Deals' ? 'Deal' : 'Contact';
  try {
    zohoAttach_(module, id, pdfBlob);
    zohoNote_(module, id, folderUrl, pdfUrl, noteTitle, equipmentSummary, extra);
    return { ok: true, connected: true, record: label, id: String(id) };
  } catch (err) {
    return { ok: false, connected: true, record: label, notice: publicError_(err) };
  }
}

function zohoAttach_(module, id, blob) {
  var boundary = '----checkin' + new Date().getTime();
  var name = String(blob.getName() || 'checklist.pdf').replace(/"/g, '');
  var head = '--' + boundary + '\r\n' +
    'Content-Disposition: form-data; name="file"; filename="' + name + '"\r\n' +
    'Content-Type: ' + (blob.getContentType() || 'application/pdf') + '\r\n\r\n';
  var tail = '\r\n--' + boundary + '--';
  var payload = concatBlobs_([Utilities.newBlob(head), blob, Utilities.newBlob(tail)]);
  zohoFetch_('/crm/v6/' + module + '/' + id + '/Attachments', {
    method: 'post',
    contentType: 'multipart/form-data; boundary=' + boundary,
    payload: payload
  });
}

function zohoNote_(module, id, folderUrl, pdfUrl, noteTitle, equipmentSummary, extra) {
  var title = noteTitle || CheckinLogic.NOTE_TITLE;
  var content = title + '\nFolder: ' + (folderUrl || '') + '\nPDF: ' + (pdfUrl || '');
  if (equipmentSummary) content += '\nEquipment: ' + equipmentSummary;
  if (extra) content += '\n' + extra;
  var body = { Note_Title: title, Note_Content: content };
  try {
    zohoFetch_('/crm/v6/' + module + '/' + id + '/Notes', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ data: [body] })
    });
  } catch (err) {
    zohoFetch_('/crm/v6/Notes', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        data: [{
          Note_Title: body.Note_Title,
          Note_Content: body.Note_Content,
          Parent_Id: id,
          se_module: module
        }]
      })
    });
  }
}

function zohoAuthUrl_() {
  var id = PropertiesService.getScriptProperties().getProperty('ZOHO_CLIENT_ID') || '';
  if (!id) return '';
  var redirect = ScriptApp.getService().getUrl();
  return 'https://accounts.zoho.' + zohoDc_() + '/oauth/v2/auth?scope=' + encodeURIComponent(ZOHO_SCOPES.join(',')) +
    '&client_id=' + encodeURIComponent(id) +
    '&response_type=code&access_type=offline&prompt=consent&redirect_uri=' + encodeURIComponent(redirect);
}

/* Run once from the editor if the browser redirect does not land on the web app.
   Paste only the code, never the client secret, into the argument. */
function saveZohoRefreshFromCode(code) {
  var html = exchangeZohoCode_(String(code || '').trim());
  Logger.log(html.replace(/<[^>]+>/g, ' '));
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function exchangeZohoCode_(code) {
  var p = PropertiesService.getScriptProperties();
  var id = p.getProperty('ZOHO_CLIENT_ID');
  var secret = p.getProperty('ZOHO_CLIENT_SECRET');
  if (!id || !secret) {
    return '<p>Set ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in Script Properties, then authorize again. Nothing was saved.</p>';
  }
  var redirect = ScriptApp.getService().getUrl();
  var resp = UrlFetchApp.fetch('https://accounts.zoho.' + zohoDc_() + '/oauth/v2/token', {
    method: 'post',
    payload: {
      grant_type: 'authorization_code',
      client_id: id,
      client_secret: secret,
      redirect_uri: redirect,
      code: code
    },
    muteHttpExceptions: true
  });
  var json = parseJson_(resp.getContentText());
  if (!json.refresh_token) {
    return '<p>Zoho did not return a refresh token (' + escHtml_(resp.getResponseCode() + ' ' + (json.error || '')) + ').</p>' +
      '<p>Redirect URI sent: ' + escHtml_(redirect) + '</p>' +
      '<p>That URI has to match the Zoho client exactly. If this client already has a token, revoke it in Zoho and authorize again.</p>';
  }
  p.setProperty('ZOHO_REFRESH_TOKEN', json.refresh_token);
  CacheService.getScriptCache().remove('zoho_access_token');
  return '<p>Zoho is connected. The refresh token is stored in Script Properties. You can close this page.</p>';
}
