# 2026-12-26 capture coverage audit

Read-only daily summary: 156 scheduled, 12 cancelled, 136 observed, 133 settled, 7 missing, 16 excluded (12 cancelled, 3 refund/cancel/dead heat, 1 changed deadline). The non-cancelled gap is eight including the deadline-change exclusion.

Missing: 17/2, 05/2, 13/2, 08/3, 08/9, 18/12, 24/4. Each has seven successful request attempts and `exhibition_time_missing`. The code does not establish whether the exhibition was omitted, delayed, or absent in the upstream feed. The fallback reads another endpoint of the same provider. 03/11 was excluded for a changed deadline.

Official historical beforeinfo for 05/2 shows all six exhibition times and start exhibition. Weather shown is cloudy, 2 m/s, 2 cm waves (1R reference). Historical third-party page for 17/2 lists start exhibition, but timing of availability needs further verification.

Do not backfill any post-deadline data as a pre-deadline observation. Classify source availability and official schedule separately from raw historical completeness. No production changes in this branch.
