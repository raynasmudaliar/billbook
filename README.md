# Bill Book: offline billing for a small shop

## Put it on your phone (one time, needs internet)
A phone only installs a web app from an https:// address. Opening index.html from the zip will NOT install it.

1. Unzip on a computer.
2. On github.com, create a new **public** repository called `billbook`.
3. Choose "uploading an existing file". Drag in everything INSIDE the billbook folder, including the `icons` folder. Commit.
4. Repository Settings > Pages > Source: "Deploy from a branch" > branch `main`, folder `/ (root)` > Save.
5. After a few minutes, open `https://YOUR-USERNAME.github.io/billbook/`
6. Android (Chrome): menu ⋮ > "Add to Home screen" > "Install".
   iPhone (Safari): Share > "Add to Home Screen".
7. Open Bill Book from the new icon while still online. In the Shop tab, wait for "✓ Ready to work without internet".

Your UPI ID and bills are typed on the phone and stay there. They are not in the uploaded files.
Do the setup and billing inside the installed app (on iPhone, its data can be separate from Safari's).

## First-time setup
Shop tab: shop name, UPI ID, GST setting > Save. Tap "Show ₹1 test QR", scan it from another phone and check
the payee name. Do not pay. Then add your products in the Items tab.

## Daily use
- **New bill:** tap items, set quantity (0.25 = 250 g for a per-kg item), add a discount, then "Save & show QR".
- **Wrong bill?** Open it > "Cancel this bill", then "Copy into new bill" and fix it.
- **Yesterday's sales:** Sales tab > ‹
- **Backup:** Shop > Download backup, then copy the file to Drive or email. Do this every day or at least weekly.

## Your phone checklist
- [ ] Installed from the home-screen icon
- [ ] Flight mode on, app fully closed and reopened: old bills present, new bill saves
- [ ] Phone restarted: bills still present
- [ ] A UPI app scans a bill QR and shows the exact amount (do not pay)
- [ ] "Share on WhatsApp" attaches the bill picture
- [ ] Backup file downloads
- [ ] The 5 bills below match your own calculator

## 5 check bills
Items: Rice ₹60/kg (0%), Oil ₹165/L (0%), Sugar ₹44/kg (0%), Soap ₹35/pc (18%), Tea ₹140 (5%),
Biscuit ₹10 (5%), Dal ₹118.40/kg (5%). Bills 1-4: "GST added on top", rounding off.

| # | Bill | Discount | Working | Total |
|---|------|----------|---------|-------|
| 1 | Rice 2, Oil 1 | none | 120 + 165 | ₹285.00 |
| 2 | Sugar 1.5, Soap 3 | none | 66 + 105 + (18% of 105 = 18.90) | ₹189.90 |
| 3 | Tea 2, Biscuit 5 | 10% | 330 - 33 = 297; + 5% (14.85) | ₹311.85 |
| 4 | Rice 0.75, Soap 2, Tea 1 | ₹25.50 | 255 - 25.50 (10% off each); GST 11.34 + 6.30 | ₹247.14 |
| 5 | Soap 3, Dal 1.25. GST **included**, rounding **on** | ₹3.40 | 253 - 3.40 = 249.60, rounds to 250 | ₹250.00 |

All five together: ₹1,283.89

## How totals are worked out
Each line is rounded to the paisa. The bill discount is shared between GST rates in proportion to their value.
GST is calculated for each rate and rounded to the paisa. Rounding to a whole rupee (if on) happens last.

## Limits
- One phone only; there is no sync. Clearing site data or uninstalling can erase bills, so keep backups.
- The app cannot tell whether a customer has paid. Check your UPI app or bank.
- Printed bills are simple receipts, not checked for GST tax-invoice compliance. No stock or credit (udhaar) tracking.
- A QR picked from the gallery may be limited to ₹2,000 for personal UPI IDs. Scanning with the camera is a different method.

## Changing the code
Change `VERSION` in `sw.js` (for example billbook-v2) whenever you upload changes. Open the app online,
then close it fully and reopen. Bills are stored separately from the app files. Back up first.

QR encoder: Kazuhiko Arase, MIT licence (notice in qr.js).
