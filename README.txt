IPO Pulse – Mainboard Card Edition (Cloudflare Pages)

Original, responsive card-based IPO interface. Mainboard only.
The previous table view is available using the display switch.
IPO cards show price band, subscription, issue size, lot, live GMP,
estimated listing/profit and IPO milestones. Click details or subscription
for the existing source-backed detail panel.

SME issues are excluded from active quotes, monthly report history, directory,
listing performance, watchlist view and calendar. The SME market route is
disabled. The previous application tracker and share buyback pages have been removed. Previously saved local tracker entries are not erased.

Deploy:
1. Extract everything and upload public/ and functions/ to your GitHub root
   (replace the old copies; keep the folder structure).
2. Cloudflare Pages > import Git repository. If already connected, commit
   changes to the existing repo to trigger a new deploy.
3. Production branch: main | framework: None | root: blank |
   build command: exit 0 | build output directory: public.
4. No Chrome extension, Python or Render required.

Data:
GMP: user-provided InvestorGain API + public report for missing quote/lot data
Subscription: Chittorgarh
Retail application estimates and actual listing prices: IPO Ji
Source checks occur each minute on visible active details; published figures
may lag. Estimates are marked and missing data is not fabricated.
Parser and view logic verified against public source data; visual browser and
Cloudflare production deployment remain to be tested.

New six-tab detail panel:
- Subscription: existing live share and application counts, retail estimate.
- IPO Details: timeline, refund estimate, offer facts, registrar link.
- Lot Size: market lot limits, category investment and GMP calculator.
- Reservation: published category-wise share allocation.
- Financials: published statement comparisons, in INR crore.
- Valuations: reported EPS, P/E, return ratios, debt/equity and peer data
  where available, based on published reporting periods.

The new functions/api/details.js reads published IPO Ji facts on demand.
Data is independently matched against the company, issue dates, upper
price and known lot size. Successful detail responses are cached for
30 minutes; failed calls are retried after 3 minutes. Financials are
reported period figures, not intraday quotes. Missing or unmatched
source data is explicitly unavailable, never estimated. Existing live
GMP and subscription sources remain unchanged.
Tested against Supreet Chemicals and Anjali Labtech public source HTML,
including URL/identity checks, tab switching and rendered values.
Cloudflare's production outbound access to sources is not yet verified.
