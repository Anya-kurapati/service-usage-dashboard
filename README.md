# Service Usage · Opsboard

A one-command operations dashboard and small JSON API for 30 days of service usage across eight services.

## Run

Requires Node.js 18 or later. No dependency installation is needed.

```sh
npm start
```

Open `http://localhost:3000`. Run the data and export checks with `npm test`.

## API

- `GET /api/usage` returns cleaned usage records and service/date metadata. Optional query parameters: `service`, `from`, `to`, and `q`.
- `GET /api/anomalies` returns flagged source rows with reasons and the original field values. Optional query parameter: `service`.
- `GET /api/report.xlsx` downloads the current usage report. It accepts the same service, date, and search filters as `/api/usage`.

## Data handling

The source has 241 rows. The API keeps 239 usable records. It normalizes service names and corrects the gateway-shaped Oct 19 row labeled `Payments-API` to `web-gateway`; drops the exact duplicate payments-api row on Oct 12; and excludes the negative-cost search row on Oct 9 from normal usage totals. Two rows with missing p95 latency remain in usage because their request, error, and cost fields are usable; the anomaly view calls out the missing latency. The anomalies endpoint preserves each original source row for review. It also validates real calendar dates, rejects invalid numeric fields, and flags duplicates. The report is generated as an `.xlsx` workbook with dates stored as text, explicit column widths, capitalized headers, and one row per service/date.

Metrics sum request, error, and cost fields. Error rate is weighted by request volume. Period comparisons use the latest seven available dates against the preceding seven dates.

## Future improvement

For operational alerting, I would replace the fixed trend threshold with a baseline-aware rule that accounts for each service's normal variance and request volume.
