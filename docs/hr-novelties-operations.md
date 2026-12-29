# HR novelties

Coordination informs Human Resources, the day after, which leaves and articles the agents took. The
screen is `/coordinacion/novedades-rrhh` ("Novedades para RRHH"). Only administrators can open it,
because it holds health data.

## Daily steps

1. Add each novelty: agent, motive, one day or a range, and an optional note.
2. Open the report and download the Excel. It has the same layout as the sheet HR already receives.
3. Send it from the official mailbox. The app does not send this email.
4. Mark it as sent.

## Rules

- A report closes the day before. It holds everything not informed yet that starts up to that day,
  so an unsent day rolls into the next report.
- A range of days is one row on its first day, with the period in the observations.
- "Sent" refers to the last downloaded file. Anything added or edited after that download stays
  open for the next report.
- A report downloaded on an earlier day and never marked can still be marked later.
- Only the latest report can be reopened, and only until the next one is due.
- Annual leave (LAO) and compensatory hours are not part of this report.
- An informed novelty cannot be edited. It can be voided with a reason; the sent report keeps its
  copy.
- Every download, sending and reopening is recorded with its author and time.

## Data

- `hr_novelty`, with its changes in `hr_novelty_audit`.
- `hr_report`: one row per day. `snapshot` is the JSON of the last downloaded content, frozen once
  sent. The Excel file is never stored: it is rebuilt from the JSON.
- `hr_report_event`: the tracking of each report.
- `hr_motive`: motives added by coordination.
- The articles of Decreto 1919/89 are in `src/lib/hr-novelty-catalog.ts`. Each one has a summary, not
  the legal text. Update that file if the decree changes.

## Agent record

- **Novedades**: calendar days by motive in the current year, and the whole history.
- **Resumen**: the latest events of the agent, ten at a time: novelties, compensatory requests, bank
  hours, shift changes, trips, events and replacement hours. Leaves loaded in the daily roster are
  not included.

## Release

Apply migration `0046_hr_novelties` before deploying the code. It only adds tables.
