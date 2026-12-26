# 2026-12-26 capture coverage audit

## Database verification on 2026-12-27 (JST)

156 scheduled, 12 cancelled, 144 non-cancelled, 136 pre-deadline observations, 133 ordinary observations with matching deadlines, two observed excluded results, one observed deadline mismatch. Seven ordinary races lack a pre-deadline observation; one additional excluded-result race (22/6) lacks a pre-deadline observation. Do not confuse the eight absent observations with the seven missing rows in the coverage display plus one deadline mismatch: 03/11 was actually saved.

| Venue/race | Result deadline JST | Capture | Actual ST / result |
|---|---|---|---|
| 05/2 | 10:57 | absent | saved |
| 08/3 | 11:12 | absent | saved |
| 08/9 | 14:11 | absent | saved |
| 13/2 | 11:10 | absent | saved |
| 17/2 | 10:38 | absent | saved |
| 18/12 | 14:13 | absent | saved |
| 24/4 | 18:03 | absent | saved |
| 03/11 | 15:39 | saved 15:24:17, old deadline 15:29 | actual ST saved, ordinary result |
| 22/6 | 13:22 | absent | excluded category, no actual ST / order / payout in pilot tables |
| 24/6 | 18:47 | saved 18:43:13, matching deadline | excluded category, no actual ST / order / payout in pilot tables |
| 24/9 | 19:47 | saved 19:43:19, matching deadline | excluded category, no actual ST / order / payout in pilot tables |

Excluded category is grouped refund/cancel/dead heat, not confirmed flying for each race. Daily source backup exists (one 128736-byte compressed object saved 2026-12-27 04:47 JST); individual contents not verified. Archive presence does not prove completeness. The seven ordinary missing races have result and actual ST data; this does not substitute for missing pre-deadline forecasts.

## Capture diagnostics

The six non-Omura missing races each have seven exhibition_time_missing diagnostic entries. Omura 4R has 24 entries between 17:29:15 and 18:01:05, all today-primary; coverage display shows only seven attempts. Edogawa 11R returned ten candidates between 15:24:14 and 15:38:15, demonstrating later capture candidates but the saved initial observation retained its earlier deadline. Do not overwrite the frozen first observation or retroactively relabel it. Investigate separate revision snapshots only if necessary. The fallback reads a second endpoint of the same provider, and none of these missing diagnostic entries identifies a successful fallback. This does not establish whether missing data arose from official omission, delay or upstream ingestion.

## Decisions and boundaries

Do not change the reviewed UI deadline fixes. Omura 6R/9R show matching revised deadlines in the database; verify continued operation on subsequent schedule changes. Distinguish actual-result archive, pre-deadline capture, and settlement/validation coverage. Preserve exclusions in evaluation. Do not backfill post-deadline data as a pre-deadline observation. No production changes; only research documentation.
