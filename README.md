# Airport Survey Scheduler

A portfolio demo for planning airport survey fieldwork. It chooses 18 flights across three six-hour interviewer shifts, satisfies traffic-group and carrier quotas, and checks blocked dates, spacing, rest between shifts, and how satellite departures are grouped. The browser uses fictional schedules, carriers, and destinations.

[Open the live demo](https://nebuchedeser.github.io/airport-survey-scheduler/)

## Try it

1. Select the middle shift and replace it with **Fri, 15 Jan**. The app keeps the other two shifts' flight assignments and validates the new plan against the same quotas.
2. Try **Mon, 18 Jan**, which has only five eligible departures, or **Tue, 19 Jan**, which is blocked for fieldwork. The existing plan stays active in both cases.
3. Use **Download CSV** to export the current schedule, including each flight’s traffic and gate areas. Rebuild with a different minimum gap to see whether the same dates can still satisfy the constraints.

## Workbook workflow

The Python project preflights an Excel flight schedule for flight eligibility, quota totals, available dates, and blocked dates. It optimizes shift dates and start times, then samples flights with a greedy heuristic or an OR-Tools CP-SAT solver. It validates the saved sample, writes a separate Excel workbook with shift drivers and sample marks, and reports quota deviations and rule violations.

The browser demo implements a small version of that planning problem with three predefined shift windows. It checks exact Domestic/International × Schengen group totals and carrier counts. It keeps satellite flights in runs of at least two, with at least two main-terminal flights between runs. Its gap settings apply to the fictional roster. The workbook project supports multiple presets and documents solver fallbacks and quota tolerances.

## How it works

The solver enumerates each shift's eligible flight combinations and keeps the earliest selection for each distinct quota contribution. It then finds combinations across shifts that match every quota. A separate validator verifies coverage, departure eligibility, spacing, rest between shifts, and quotas before the result is shown or exported.

During replacement, the other shifts are locked. The solver searches the new shift against the quota balance left by those fixed assignments. This small, deterministic search is sized for the demo fixture and runs entirely in the browser.

Run locally with `python3 -m http.server 8000` from the repository root, then open `http://localhost:8000`. The app uses plain HTML, CSS, and JavaScript with no dependencies.
