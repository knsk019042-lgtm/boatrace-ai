# Prospective stabilizer observations — collection plan (2026-12-26)

Status: proposed research-only pilot. The 2020–2025 exploration and reserved 2026 independent evaluation remain separate. First prospective observation date is 2027-01-01. No production application or model changes.

## Fixed daily sampling policy for the initial pilot

- Use only a completed JST date, after final results become available. One archive retrieval per date, with existing fallback sources if necessary. Verify date and race identities.
- Record archive race count and eligibility reasons. Archive coverage is not proof of the complete official schedule.
- Within the settled and structurally valid 1800m races, choose up to 12 per day using an outcome-blind deterministic ordering: SHA-256 of the fixed string `stabilizer-prospective-pilot-v1|YYYY-MM-DD|venue|race`, sorted ascending, ties by venue and race. Do not use ST, winner, odds, or stabilizer labels in the selection. Structural eligibility exclusions (e.g. refund, incident, missing ST) must remain visible; this is conditional sampling, not a population census.
- Record the selection universe, sample count, exact chosen keys, and excluded/unsampled reasons. If there are fewer than 12 eligible races, use all. No replacement of failed official lookups with other races. Record failures as unknown.
- Use the existing bounded two-page official lookup, sequential requests, pauses, and timeout policy. Do not increase limits or bypass access restrictions. Store provenance and separate candidate states: present-candidate, absent-display-candidate, unknown. Absence of a display is not confirmed non-use.
- Compare official preview registration IDs, exhibition ST and courses with the archive; unverified or inconsistent preview fields remain null. Archive actual ST, identity, weather and other numeric data are not all independently verified by this check.
- Retain outputs in a separate research-only store keyed by completed race day and policy version. Preserve original input hashes, chosen IDs and ledger. Do not overwrite a day without a versioned, explicit reconciliation. Temporary Actions artifacts alone are insufficient for long-term storage.
- Weekly descriptive quality checks: archive coverage, selected/attempted/unknown counts, official evidence success, preview six-boat verification, venue/weather coverage. Report counts rather than calling the sample nationwide coverage.
- Do not estimate player-specific variability until at least 30 starts and 10 distinct dates in each condition in comparable strata; report sparse counts, not effects. No predictions, model changes, or use of the reserved 2026 data.

## Activation gates

1. Integration test must pass (including live historical preview verification).
2. Deterministic selector and retention/duplicate tests must pass using synthetic or 2020–2025 historical fixtures. Never relabel historical data as prospective.
3. Confirm a durable research-only storage mechanism and execution budget.
4. Confirm a real scheduler that can target the isolated branch. GitHub scheduled workflows run on the default branch; merely adding a cron to this research branch is not activation. Do not modify the default branch to enable a schedule without an approved deployment approach.
5. First actual 2027 run must be checked end to end; report actual dates and counts, not assumed future success.

This is a bounded pilot (up to 12 selected races per completed day), not automatic nationwide census. A separate official source/permission and feasibility review is needed before expanding scope. No scheduled execution is created by this document.
