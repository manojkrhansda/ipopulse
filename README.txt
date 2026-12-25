# IPO Pulse

A responsive, Mainboard-only Indian IPO dashboard for tracking IPO schedules, grey market premium (GMP), subscriptions, estimated retail allotment chances and listing performance.

**Website:** [ipopulse.pages.dev](https://ipopulse.pages.dev/)  
**Hosting:** Cloudflare Pages · GitHub

## Features

- **Live IPO tracker:** Mainboard IPOs, status, issue price band, issue size, lot size and exchange information.
- **GMP and estimates:** reported or calculated grey market premium, GMP percentage, estimated listing price and estimated gross profit per lot.
- **Today's IPO activity:** IST-based opening, closing, allotment and listing counts, plus the next published schedule dates.
- **IPO calendar:** separate Today, Upcoming, Past and All Dates views, search and event filters. Duplicate issues are reconciled across the index and monthly report.
- **IPO timeline:** opening, closing, allotment, estimated refund and listing dates.
- **Subscription:** published QIB, NII/HNI, retail and total subscription data; application-wise estimates where validated counts are available.
- **Retail allotment chance:** estimated probability based on eligible retail lots and application counts, not share subscription alone.
- **IPO research:** detailed issue facts, lot limits, investor reservation, financial statements, valuation ratios and peer comparison where published.
- **Analyst reviews:** links to IPO Guru reports and its official live widget. Card ratings, when available, are clearly dated snapshots, not a live score feed.
- **Listing performance:** published actual listing prices separated from grey market estimates.
- **Personal watchlist:** saved locally in the browser, with responsive card/table views and light/dark themes.

SME IPOs are excluded. IPO Pulse does not submit applications, process payments, or request broker credentials.

## Technology

- HTML, CSS and vanilla JavaScript
- Cloudflare Pages Functions
- Browser local storage for preferences, watchlist and selected cache data
- GitHub for source control and deployment

## Project structure

```text
ipopulse/
├── public/
│   ├── index.html
│   └── _routes.json
├── functions/
│   └── api/
│       ├── details.js
│       ├── market.js
│       └── retail.js
└── README.md
```

## Deploy to Cloudflare Pages

1. Import this GitHub repository into **Workers & Pages → Continue to Pages → Import an existing Git repository**.
2. Set the following build settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | `exit 0` |
| Build output directory | `public` |
| Root directory | Repository root (leave blank) |
| Environment variables | None required for the current implementation |

3. Select **Save and Deploy**.
4. Open the assigned `pages.dev` URL.

When updating an existing deployment, commit the new files to the repository. Cloudflare Pages can then deploy the changes automatically. Keep the `functions/` directory at the repository root; it is required by the data features that use Pages Functions.

## Data sources

| Source | Used for |
| --- | --- |
| [InvestorGain](https://www.investorgain.com/) | Public IPO index, GMP, calculated GMP percentage, schedules and total subscription; monthly report for missing data and calendar coverage |
| [Chittorgarh](https://www.chittorgarh.com/) | Published category-wise subscription information |
| [IPO Ji](https://www.ipoji.com/) | Application count details, reported listing performance and other published IPO research facts, subject to matching and availability |
| [IPO Guru](https://www.ipoguru.in/) | Analyst opinions, source links and official live reviews widget |

Primary GMP and report checks run approximately once per minute while auto-refresh is enabled and the page is visible. Data may be delayed or temporarily unavailable. Source cases are labelled; saved data is not represented as live. Missing values are not replaced with fabricated figures. Schedule dates and refund estimates can change.

## Calculation notes

- **Estimated listing price:** upper issue price + GMP per share.
- **Estimated gross profit per lot:** GMP per share × shares per lot.
- **Estimated retail allotment chance:** reserved eligible retail lots divided by valid applications, capped at 100%; an actual application-based estimate depends on the final allocation method and data quality.
- **Estimated refund date:** allotment date + 1 calendar day. Actual refund/unblock dates can differ due to holidays, bank processing or the official offer schedule.

The calendar uses Indian Standard Time (IST) and date-only comparisons. Actual listing prices are sourced independently and should not be confused with GMP estimates.

## Data availability and privacy

The dashboard supports Mainboard IPO tracking without an account or extension. Watchlist and preferences are stored in the local browser. External source responses may be limited, delayed or unavailable; this can prevent some details from appearing. The dashboard does not access PAN, demat credentials, broker accounts or payment information.

IPO Pulse is an independent informational project, not affiliated with the named data providers. Third-party data and marks remain subject to their respective owners' terms. No open-source license for this repository has been specified.

## Disclaimer

IPO Pulse is for research and informational purposes only. Grey market prices are unofficial and volatile, and neither GMP nor analyst ratings guarantee returns or allotment. Estimates exclude fees, taxes and charges; always consult official offer documents and exchange/registrar announcements. Nothing on this dashboard constitutes personalized investment advice.
