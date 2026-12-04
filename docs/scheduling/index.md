# Scheduling and background execution

[Documentation index](../index.md)

## Create a schedule

1. Upload the workbook snapshots the workflow needs, if any.
2. Build and test the workflow manually. Save it.
3. Open Schedules and click New schedule.
4. Choose the workflow, frequency, local start date/time and starting HTTP(S) website (required for browser actions). Choose whether to close the dedicated tab after completion.
5. Enable and save. Grant all requested website permissions when prompted.
6. Review the next execution time. Use Edit, Disable/Enable, or Delete to manage future occurrences.

A schedule reads the latest **saved workflow** and latest locally stored workbook snapshot at execution start. Editing a scheduled workflow changes what will run next. Disable the schedule before making substantial changes and test them manually before enabling again.

## Frequencies

| Frequency | Meaning |
|---|---|
| One time | Run once at the selected time, then disable |
| Every N minutes | Fixed interval from the start time (1–43,200 minutes) |
| Daily | Same local time every day |
| Every weekday | Monday–Friday, same local time |
| Weekly | Same weekday and local time |
| Monthly | Same day of month and local time; clamp to last day for shorter months |

Times use the computer's local timezone. Chrome alarm delivery is best-effort, not real-time. On sleep, shutdown or Chrome restart, a due occurrence may be delivered later; missed repeats are coalesced into one run rather than replaying all missed occurrences.

## Runtime behavior

Manual runs use their chosen tab. Scheduled browser runs open an inactive dedicated tab; data-only runs need no website. Existing sessions/cookies apply. Expired login, inaccessible pages, revoked permissions, missing datasets/locators and ambiguous selectors cause errors. A hidden tab may be throttled by Chrome or the website. Keep Chrome open and the machine awake for best reliability.

The worker owns execution, independent of the sidebar. Chrome can stop workers unexpectedly. Active runs periodically use extension APIs to avoid the idle timeout; progress is checkpointed before actions. If Chrome interrupts a run, it is marked interrupted after recovery. No partially completed writes are automatically replayed. An interrupted dedicated tab may remain open for inspection.

Only one run executes at a time. If a schedule fires during a run, the occurrence is recorded as skipped, not queued or retried. Future occurrences remain scheduled. One-time occurrences disable when claimed, even if they fail. Removing or disabling a schedule does not stop a run already in progress. Use Run log to stop it.

Confirmation steps are forbidden in unattended schedules. Manual confirmation expires after two minutes if unanswered.

## Files and history

Workbooks remain in local IndexedDB. Reupload the same filename when source data changes. Exports use Chrome downloads; if Chrome requires a manual save prompt, unattended export may fail or wait until timeout. Run history retains the most recent 50 runs and up to 1,000 log entries per run. Large variables are summarized for history; workflow execution still uses the original values. Logs can contain data you explicitly log; avoid logging secrets.

No external server, debugger permission, credential storage, arbitrary scripts, or direct disk file synchronization. Chrome must be running (the side panel may be closed). The extension cannot execute while Chrome or the machine is shut down.
