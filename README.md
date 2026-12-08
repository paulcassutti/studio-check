# IMAGE Studios phone apps

GitHub Pages serves this repo at `https://paulcassutti.github.io/studio-check/`. That path stays `/studio-check/` so home-screen icons that already point here keep opening.

| App | Page | Home-screen name |
| --- | --- | --- |
| Stock Check | `/` | Stock Check |
| Mileage | `/mileage/` | Mileage |
| IMAGE Tools | `/tools/` | IMAGE Tools |
| Pro Check-In | `/checkin/` | Pro Check-In |

Stock Check used to be labeled Studio Check. The page title, manifest name, and Apple home-screen title are Stock Check. `STUDIO_CHECK_EXEC_URL` and the `studio-check-ready` message are unchanged, so the current web app deployment still connects.

An iPhone or Android icon that was added while the name was Studio Check keeps that label until that icon is removed and the page is added to the home screen again.

## Sheet tab

The stock sheet tab is still named **Studio Checks**. Leave it. The deployed web app says “Saved to the Studio Checks tab” and “Check the Studio Checks tab before you submit again,” and the script opens that tab by name (`getStudioCheckSnapshot` and `submitCheck` stay as they are).

Renaming the tab to Stock Checks is optional, and only if these change in the same edit:

- the Apps Script lookup that opens the tab (it is not in this repo)
- those two sentences in the web app

## Labels still inside the deployed web app

The Apps Script project **IMAGE Studios Studio Check + Mileage** is not in this repo, and Drive cannot export the script files. These labels are still in the deployed UI until they are edited there and the web app is redeployed:

- the header `headerHtml('Supply check', …)` → `headerHtml('Stock Check', …)`
- “Turn it on to record a supply check.” → “Turn it on to record a stock check.”
- `var bits = ['Studio Check', …]` → `var bits = ['Stock Check', …]`

Do not rename `doGet`, `submitCheck`, `getStudioCheckSnapshot`, or `submitMileage`.
