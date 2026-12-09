# Pro Check-In

Mobile checklist Elizabeth fills out while walking a studio with a new IMAGE Pro. It replaces the Zoho Studio Condition Checklist form.

This is a **new Apps Script project**. Do not paste it into **IMAGE Studios Studio Check + Mileage** (`1NsYxqdlWQfNESsTGkhx5z3Xs2GTeKzPn1i4u2iu6O9m4qILaEEyLsGA_`). That Drive project still has that title. The phone app it serves is labeled **Stock Check**. Stock Check, Mileage, and IMAGE Tools keep that deployment. Pro Check-In gets its own web app URL so a bad deploy cannot take the other apps down.

Until that URL is pasted into `config.js`, the home screen opens **demo mode**. Demo mode uses sample move-ins, compresses photos, writes captions locally, and builds the PDF preview. It does not call Drive, Zoho, or Gemini.

Home screen, after GitHub Pages publishes this folder:

`https://paulcassutti.github.io/studio-check/checkin/`

Add that page to the iPhone home screen. The icon stays on this page, including from the home screen, and loads the app in the frame. Opening the Apps Script URL itself shows Google's "This application was created by a Google Apps Script user" banner, which this page cannot close. A browser tab already used the frame. The home screen does too.

## What a submit does

1. Reuses or creates `{JAX|STJ} Suite {studio} - {LASTNAME}` inside a **Pro Check-In Photos** folder under that location's 03 Operations folder.
   - STJ parent `1jdsEVt3gVcIwtQg89JCG31o4bZD0wuZS`
   - JAX parent `1Hxe81DlrYrcDlfNIpINS6sdkHSraFW-n`
2. Photos are named so they sort by item (`03 Millwork 01.jpg`). The caption is the Drive file description.
3. Builds a PDF titled **Studio Condition Checklist**, with each item's photos and captions, both signatures, and the names, and saves it in that folder.
4. Writes a `HYPERLINK` to the PDF in the Pro's column on the onboarding tracker, row **Check-In Checklist**. The same submit writes the walkthrough's move-in date (the date printed on the PDF) into that column's **Move-In Date** row, which sits under **Rent Start Date**. A blank cell is filled. A matching date is left alone. A different date is never overwritten: the confirmation screen shows a warning, and the Check-In Log row records it in `moveInTracker`. Updates after move-in do not touch this cell. Rows are found by their column-B label, so inserting rows does not break this. That row is added at the bottom of the sheet the first time, so the rent formulas are not shifted. If the name and studio do not match one column, or two columns match equally, nothing is written.
5. Attaches the PDF to the **Deal** and adds a note titled **Pro Check-In** with the folder link. The Contact is used only when the walk started without a Deal id.
6. Appends a row to the spreadsheet **IMAGE Pro Check-In Log** (created on first submit; its id is stored in `CHECKIN_LOG_SHEET_ID`).

A Pro drops off the upcoming list when that log has their Deal ID, or the Deal already has a **Pro Check-In** note.

The first submit also writes `checklist.json` in the Pro’s folder. Later updates do not change that file.

## Equipment provided with the suite

Before the signatures, Elizabeth picks **Hair Stylist** or **Esthetician/Other**. That label is what the PDF, the check-in log, and the Zoho Deal note use.

Hair Stylist starts with the styling chair, mirror, shampoo bowl, and color bar checked. The rolling cart is checked too, and only at JAX. It is not on the list at STJ. Esthetician/Other starts with nothing checked. The space heater is on the list for both, unchecked, so it can be issued at move-in. Any usual item that is unchecked can have a note. Extra items can be typed in more than once. The cabinet with hand sink is not on the list.

**Equipment change** is an update type. Each item can be marked issued or removed / returned, and then a reason: chips such as “Pro requested to use their own”, “Moved to storage”, “Suite runs cold” for a heater, plus free text. The date stays at the top of the update. Elizabeth signs; the Pro’s signature is optional. The original move-in list stays as it was. The PDF Updates section and the Current equipment line include the action, date, and reason, for example “Styling chair removed 04/07/2027, Pro requested to use their own chair”. That same text is written on the Check-In Log row and on the Deal note.

## Updates after move-in

From **Completed Suite Check-In Forms**, a Pro who already has a check-in has an **Add update** button. Elizabeth uses it when IMAGE causes damage in an occupied suite, so the Pro is not charged at move-out.

An update has a date (today, editable), one of the 11 checklist items or Other, unlimited photos with the same captions, a note, the preset “Damage caused by IMAGE Studios — Pro not responsible”, Elizabeth’s signature, and an optional Pro signature. The original walkthrough is not edited.

Each update is a row on the **Updates** tab of IMAGE Pro Check-In Log, keyed by Deal ID, and a record in `updates.json` in the same Drive folder. Photos are named `Update 2026-12-07 01.jpg`, with the caption in the file description.

Saving an update rebuilds the PDF as the original checklist plus an **Updates** section. The previous PDF is renamed `… (original YYYY-MM-DD).pdf`. The new file keeps the usual checklist name. The tracker HYPERLINK is pointed at that file. The PDF is attached to the Deal, with a note titled **Pro Check-In Update 08-Dec-2026**.

## Move-out

From **Completed Suite Check-In Forms**, open a location, then a Pro. That screen has **View move-in PDF** (the latest file, including updates), **Add update**, and **Move out**. After a move-out is filed, the Pro shows a **Moved out &lt;date&gt;** badge and **View move-out PDF** in place of Move out.

Move out is the same phone-sized checklist. Every area from the move-in (doors, lock, millwork, switches, outlets, backwash, mirrors, chairs, floors, walls and ceilings, light fixtures) gets **Good**, **Needs cleaning**, **Damaged**, or **Missing**. A photo with a caption is required when it is not Good. Move-in photos for that area show as small thumbnails. **Everything in good condition** marks every area Good and still leaves room for photos. A few **360 of the suite** shots are encouraged and optional.

Equipment is whatever is currently issued: the move-in list plus later equipment changes. Each item is **Returned – good**, **Returned – damaged**, **Missing**, or **Pro removed (theirs)**. Damaged or missing needs a photo. Other items can be added. Keys are **Returned in hand**, **Left in suite (e.g. drawer)**, or **Not returned**. The move-out date defaults to today.

Elizabeth’s signature is required. The Pro either signs, or **PRO did not provide signature** is checked. One of those two is required. Checking the box hides the Pro’s pad. Reason chips are “Left key, moved out without walkthrough”, “Not present”, and “Declined to sign”, plus free text. On the PDF that signature spot is the bold line **PRO DID NOT PROVIDE SIGNATURE**, with the reason in small type under it.

The PDF is titled **Move-Out Checklist**. Where both a move-in photo and a move-out photo exist, they sit side by side. It includes the equipment table, the keys line, the signatures, and a summary: **No damage found** or **N issues found**.

Filing, without changing the Deal stage:

1. The PDF and photos go in the Pro’s existing Drive folder.
2. The PDF is attached to the Deal, with a note titled **Pro Move-Out &lt;date&gt;** and the folder link.
3. The onboarding tracker gets a **Move-Out Date** row immediately after **Move-In Date**, and a **Move-Out Checklist** link row immediately after **Check-In Checklist**, if those labels are missing. A blank cell is filled. A matching value is left alone. A different value is not overwritten. The confirmation screen shows the warning, and the log records it.
4. IMAGE Pro Check-In Log gets a row with type **move-out**.

The Pro’s folder is then moved to **Pro Check-In Photos / Former Pros / Suite {number} /**, keeping its name (`Suite 104`, `Suite 104A`, and so on). Creating that folder works for a Contributor. Moving an existing folder on the shared drive does not: **paulcassutti@gmail.com is only a Contributor, and Content manager access is required** for the move. If Drive refuses, the PDF, photos, Zoho note, tracker cells, and log row are still saved, the screen says **Saved. Couldn't move folder to Former Pros (needs Content manager access)**, and the log’s `folderMove` column records that.

## Upcoming cards

Two sources, one card per Deal:

- **Move-in scheduled &lt;date&gt;** — a Zoho Event in the next 14 days (plus yesterday, so a move-in that started this morning is still there) whose appointment type is **Move In Day**. The field API name is detected from the Events picklist and cached. Who_Id is the Contact. What_Id is the Deal.
- **New tenant** — a Deal whose Stage is the picklist value **Tenant** (matched on `settings/fields`, not guessed from a label in this repo) and that entered Tenant in the last 30 days. Stage history supplies that date. If stage history is unavailable, Modified_Time in the last 30 days is used instead, and only when no check-in is on file. An older Tenant whose deal was edited yesterday is not listed.

If both sources hit the same Deal, the card says **Move-in scheduled** and keeps the event date. Tapping a card prefills the name, JAX or STJ (Jacksonville `2829464000111194001`, St. Johns `2829464000279171001`), the studio number from `Tenant_Onboarding.Studio_Number` where `Tenant_Sale` is that Deal, and **today's** date. All of those stay editable. `104` in Zoho still matches tracker column `104A` when the name matches, and it will not match a different Pro in `104`.

## Tracker layout this was built against

Both sheets are transposed. Column B is the row labels. Each Pro is a column. Frozen rows include **Rented?**, **Studio #**, and **Name**.

- STJ: `1H2Agij4eypcqPYxBqSgxPdI-rIbtwpA4inMDFfngLDg`, tab **MAIN**
- JAX: `1kbjTA9Ypeo13L7SlVbv92UBtauXyQCH76aFNb4CILNc`, tab **Sheet1**

Studio cells look like `104`, `104A`, `102 (Double)`, `106/107`, and `116 (Triple)`. The directory lists every column with a studio number and a person's name. `Rented?` of 0 or false is skipped. Blank rented is kept, because a second Pro in a suite is often unmarked.

## Deploy the Apps Script

1. Sign in to [script.google.com](https://script.google.com) as **paulcassutti@gmail.com**.
2. New project. Name it **IMAGE Studios Pro Check-In**.
3. Enable the **Drive API** advanced service (Services → Drive API). The code uses it so shared-drive folders work. If it is off, file calls fall back to `DriveApp`.
4. Replace the default `Code.gs` and add these files from `checkin/apps-script/`:
   - `Code.gs`
   - `Zoho.gs`
   - `DrivePhotos.gs`
   - `Gemini.gs`
   - `Pdf.gs`
   - `Tracker.gs`
   - `Logic.gs`
   - `Index.html`
5. `Logic.gs` and `Index.html` are generated from `checkin/logic.js`, `app.js`, and `app.css`. After editing those, run `node checkin/tools/pack.js` and copy the generated files again.
6. Deploy → New deployment → Web app.
   - Execute as: **Me** (paulcassutti@gmail.com)
   - Who has access: **Anyone**
   The `/exec` link is the access control, same as Stock Check. The page sends `noindex`.
7. Copy the `/exec` URL into `checkin/config.js`:

```js
window.CHECKIN_EXEC_URL = "https://script.google.com/macros/s/…/exec";
```

8. Commit and push `config.js` so GitHub Pages picks it up. Do that when you are ready for Elizabeth to leave demo mode. This pull request leaves the URL empty on purpose.

The script owner's Google account must be able to edit both tracker sheets and both 03 Operations folders.

## Script Properties

Project Settings → Script properties. Never commit these.

| Property | Value |
| --- | --- |
| `GEMINI_API_KEY` | Google AI Studio key for photo captions |
| `ZOHO_CLIENT_ID` | Zoho API client id |
| `ZOHO_CLIENT_SECRET` | Zoho API client secret |
| `ZOHO_REFRESH_TOKEN` | Filled by the setup page below |
| `ZOHO_DC` | `com` |
| `CHECKIN_LOG_SHEET_ID` | Written automatically on first submit |
| `CHECKIN_TENANT_STAGE` | Written automatically after the first successful stage lookup |
| `CHECKIN_MOVEIN_FIELD` | Written automatically after the Events field lookup |

If Gemini or Zoho is missing, the walk still saves to Drive. Captions stay blank for Elizabeth to type. The home screen says **Zoho not connected** and the upcoming list is empty until Zoho works. Submit then says the same on the confirmation screen.

## Gemini key

1. Open [Google AI Studio](https://aistudio.google.com/apikey) as the same Google account, or any account, and create an API key.
2. Paste it into `GEMINI_API_KEY`.
3. The script calls `gemini-3.5-flash-lite` first. If that model returns 404 or another error, it tries `gemini-2.5-flash`, then `gemini-2.0-flash`. The key is sent as the `x-goog-api-key` header. A response part may include `thoughtSignature`; only text parts become the caption. The prompt asks for one short factual line, such as "2-inch scratch on lower left of cabinet door".
4. A failure, or no key, leaves the caption empty. The photo upload does not wait on it.

## Zoho client and refresh token

Elizabeth has to approve this once, with the Zoho user that can read Deals, Contacts, Events, and Tenant_Onboarding.

1. Open the [Zoho API Console](https://api-console.zoho.com/) and add a **Server-based** client.
2. Deploy the web app first. Open `YOUR_EXEC_URL?page=setup`. The page prints the **redirect URI**. Put that exact URL on the Zoho client. No `?app=checkin` and no trailing path.
3. Copy the client id and secret into `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET`. Set `ZOHO_DC` to `com`.
4. Reload `?page=setup` and tap **Authorize Zoho as Elizabeth**. Sign in as Elizabeth and accept the scopes:
   - `ZohoCRM.modules.ALL`
   - `ZohoCRM.settings.fields.READ`
   - `ZohoCRM.settings.ALL`
   - `ZohoCRM.modules.notes.ALL`
   - `ZohoCRM.modules.attachments.ALL`
   - `ZohoCRM.coql.READ`
5. Zoho sends the browser back to the web app with a `code`. The script exchanges it and stores `ZOHO_REFRESH_TOKEN`. The page does not show the token.
6. Open `YOUR_EXEC_URL?page=setup&verify=1`. It should print the Deal Stage actual value it will search for (expected: **Tenant**) and the Events field it found for **Move In Day** (expected API name `Tenant_Sales_Appointments`, if that field still has that choice).
7. If the redirect never reaches the script, copy the `code` query value and run `saveZohoRefreshFromCode('the-code')` in the Apps Script editor. Pass the code only, not the client secret.
8. `?page=setup&reset=1` forgets the cached stage name so the next verify reads the picklist again.

From the editor, `checkinDoctor()` logs which properties are set and, when Zoho is connected, the stage value. It does not print secrets.

## Phone UI

- Upcoming cards, then **JAX** and **STJ**. An empty week says none are coming up and offers **Start one manually**.
- Each checklist row has large **No Issues / Issues / N/A** buttons and a progress count. **Issues** outlines the photo button.
- Photos: Google's sandbox frame does not delegate the camera, so `getUserMedia` does not start the in-app preview. Library, and the shutter when that preview is empty, open a file input (`accept="image/*"` `capture="environment"`) so the phone camera or library still takes the picture. Leave that input in place. Photos are resized to 1600px JPEG on the phone, uploaded with retries, and show Waiting / Uploading / Saved / Retry.
- Two signature pads on the same phone. A draft is stored in the phone so a refresh keeps the walk.
- **Preview PDF** shows the checklist before or after submit. The file Elizabeth keeps is the PDF in the Pro's Drive folder.

## Checks you can run without credentials

```bash
node checkin/logic.test.js
node checkin/tools/pack.js --check
node --check checkin/app.js
```

The logic tests cover studio matching (`104` / `104A` / `102 (Double)` / `106/107`), the Mirabela-versus-Joey case, deduping a move-in event with a Tenant-stage deal, hiding a submitted Deal, folder names (`STJ Suite 102 - EASON`), caption rollup, and the tracker row labels.

Open `checkin/app.html` or the GitHub Pages URL while `config.js` is empty to click through demo mode.
