/* Captions are best-effort. A missing key or a failed call returns a blank
   caption and never blocks the photo, the draft, or submit. */

var GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

function captionPhoto(payload) {
  try {
    payload = payload || {};
    var caption = geminiCaption_(payload.base64, payload.mime || 'image/jpeg', payload.itemTitle || 'studio photo');
    return { ok: true, caption: caption || '' };
  } catch (err) {
    return { ok: true, caption: '' };
  }
}

function geminiCaption_(base64, mime, itemTitle) {
  if (!base64) return '';
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) return '';
  var prompt = 'You inspect one photo from a salon-studio move-in. Item: ' + itemTitle + '. ' +
    'Reply with one short factual caption a property manager can file, for example "2-inch scratch on lower left of cabinet door". ' +
    'Describe only visible damage, dirt, stains, or missing parts. If you see no damage, reply exactly: No visible damage. ' +
    'No preamble, no quotes, one sentence, under 20 words.';
  var lastError = '';
  for (var i = 0; i < GEMINI_MODELS.length; i++) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODELS[i] + ':generateContent?key=' + encodeURIComponent(key);
    var body = {
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mime, data: base64 } }
        ]
      }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 80 }
    };
    var resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });
    var code = resp.getResponseCode();
    if (code >= 300) {
      lastError = 'Gemini ' + code;
      continue;
    }
    var json = parseJson_(resp.getContentText());
    var parts = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
    var text = '';
    if (parts) {
      parts.forEach(function (part) { if (part.text) text += part.text; });
    }
    text = String(text || '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ').trim();
    if (text.length > 180) text = text.slice(0, 177) + '...';
    return text;
  }
  if (lastError) return '';
  return '';
}
