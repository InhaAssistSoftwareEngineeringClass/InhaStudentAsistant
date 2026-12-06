# Connect the student board (about 10 minutes)

The Board tab stores posts in a Google Sheet that the team owns. Until it is connected,
the board runs in **demo mode**: it shows three sample posts marked "(demo)", and new
posts stay only on the phone that wrote them.

You need a Google account. Use one the team shares, so both members can moderate.

## 1. Make the sheet and paste the script

1. Go to **sheets.google.com** and create a blank spreadsheet. Name it `InhaAssist board`.
2. Open **Extensions → Apps Script**.
3. Delete the code in the editor and paste the whole file `tools/board-apps-script.gs`.
4. Click **Save** (disk icon).

## 2. Deploy it as a web app

1. Click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy**. Google asks you to authorize: choose your account, then
   **Advanced → Go to InhaAssist board (unsafe) → Allow**. ("Unsafe" only means Google has
   not reviewed this small script; it only reads and writes this one sheet.)
5. Copy the **Web app URL**. It ends in `/exec`.

## 3. Put the URL in the app

Open `data/board-config.js` and paste the URL:

```js
url: "https://script.google.com/macros/s/AKfy.../exec",
```

Reload the app and open the **Board** tab: the status line says "Connected". Write a test
post; it appears in the app and as a new row in the sheet. A sheet tab called `Posts` is
created on the first post.

## Moderating

- **Take a post down:** delete its row, or type `TRUE` in the `hidden` column.
- **Reported posts:** each post has a Report button. After 3 reports a post is hidden
  automatically. Check it in the sheet: set `reports` back to `0` to show it again, or
  delete the row.
- Posts older than 60 days are no longer shown.
- The script limits the whole board to 30 new posts per hour, refuses posts with phone
  numbers or student IDs, and stores text so the sheet never runs it as a formula.

## Changing the script later

After editing the script, use **Deploy → Manage deployments → Edit (pencil) → Version: New
version → Deploy**. The URL stays the same.
