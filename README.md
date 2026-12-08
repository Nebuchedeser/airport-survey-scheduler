# Airport Survey Scheduler

A portfolio demo for planning airport survey fieldwork. The scheduler chooses 18 flights across three six-hour interviewer shifts, satisfies separate route and carrier quotas, and checks spacing and time between shifts. The browser runs on fictional schedules, carriers, and destinations.

[Open the live demo](https://nebuchedeser.github.io/airport-survey-scheduler/)

## Try it

1. Select the middle shift and replace it with **Fri, 15 Jan**. The app keeps the other two shifts' flight assignments and validates the new plan against the same quotas.
2. Try replacing a shift with **Mon, 18 Jan**. The demo has only five eligible departures that day, so the existing plan stays active.
3. Use **Download CSV** to export the current schedule. Rebuild with a different minimum gap to see whether the same dates can still satisfy the constraints.

## How it works

The solver enumerates each shift's eligible flight combinations and keeps the earliest selection for each distinct quota contribution. It then finds combinations across shifts that match every quota. A separate validator verifies coverage, departure eligibility, spacing, rest between shifts, and quotas before the result is shown or exported.

During replacement, the other shifts are locked. The solver searches the new shift against the quota balance left by those fixed assignments. This small, deterministic search is sized for the demo fixture and runs entirely in the browser.

Run locally with `python3 -m http.server 8000` from the repository root, then open `http://localhost:8000`. The app uses plain HTML, CSS, and JavaScript with no dependencies.
