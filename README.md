# CareQueue · Smart Hospital Queue Management System

[Patient and booking](https://vaishnavkrishnan2005-hub.github.io/carequeue/#patient) · [Staff sign-in](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) · [Kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) · [Waiting room](https://vaishnavkrishnan2005-hub.github.io/carequeue/#display) · [Hardware guide](hardware/README.md)

**Building the prototype?** [Start with the file guide and upload order](hardware/BUILD.md) · [Wiring and outage test](hardware/README.md) · [Download project ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip)

This SRP prototype uses simulated tokens only. All visitors share one demo queue across phones, laptops and compatible boards. Never enter names, contact information or medical data. The service is intended for demonstrations. Public booking is anonymous and simulated feedback can be entered for completed tokens.

## How to present it

1. Sign in as staff. **Start new day** clears all three rooms after confirmation. Use it only when everyone has finished. Opening a browser or restarting a board preserves the shared queue.
2. The waiting-room screen shows A000, B000 and C000 until each doctor presses Next. In Room 04 issue a walk-in for A001, book online with No preference for A002 and confirm arrival on the booking device.
3. Start consultation opens the room without calling or skipping anyone. Press Call next token to call A001. On a connected doctor board, press Next once to start, then again to call. An online patient can check in even after the call. Staff can also confirm presence. Mark absent or advance past an unanswered call to mark it missed. Advancing after check-in completes the visit. Test automatic announcements on Display, using Test sound once if the browser requires a gesture. Manual Announce remains available.
4. Connect the updated ESP32 and ESP8266. Try pressing Next at the desk and on the board together. Confirm that the queue advances once. Disconnect the ESP8266 and wait about 12–16 seconds. The desk should now skip the one-second wait.
5. To demonstrate local operation, choose **Prepare for offline use** while online. Wait for the ESP32 to sync before disconnecting the internet. Restore connectivity, let it sync and select **Resume automatic control**.

## Booking and timing

Same-day online booking runs from 8 AM to 8 PM IST, subject to remaining slots. The connected queue starts a fresh day on the first request after midnight IST, even if patients were still waiting. Staff settings and emergency halts carry over. The first Next from 9 AM onward records the actual start separately for each room. The preferred list and No preference both skip past slots and slots that would finish after 8 PM. Closing online intake does not interrupt ongoing consultations.

Each room numbers confirmed bookings in issue order. The first booking in Room 04 gets A001 even at noon. A cancellation leaves its number retired. Before opening, two flexible patients at a five-minute average see 9:00 and 9:05 AM respectively. Recommended arrival is 15 minutes earlier. A preferred appointment can cause a higher-numbered patient to be called first.

The initial split reserves alternating time slots for walk-ins and online patients, starting with a walk-in slot at 9 AM. Staff can change the walk-in share per room in 10% steps from 10% to 90%. Existing tokens keep their numbers. Unfilled reservations never block the doctor. No preference picks the first available online slot. A preferred time holds that slot and prevents an early call. A late start can shift the estimated visit. The service checks occupancy again at booking. Simultaneous requests are resolved using server arrival time.

For online bookings keep the patient page open. The reminder appears 15 minutes before the estimate. Confirm arrival, give a 5, 10, 15 or 30 minute ETA up to twice, or cancel. The doctor can pass over held patients. Missed patients can confirm arrival and rejoin with the same number. A walk-in is already present. Only the booking browser or staff can confirm arrival.

Offline protection uses the existing sequential on-device queue. Finish preferred visits and confirm outstanding arrivals before entering that mode. Scheduled slots, online arrival controls and the automatic doctor-start workflow require normal connected operation.

During **automatic operation**, both doctor and desk controls are available. Next, Repeat, Mark absent, Recall and Resume calls from the desk wait one second when the room board is reporting. A hardware action reaching the service in that window cancels the pending desk action. Queue revisions prevent stale commands. Emergency halt bypasses this delay on both sides. The shared service needs internet. After 12 seconds without a signal, the corresponding desk controls skip the wait. With **offline protection**, the ESP32 manages the queue locally and the desk is read-only until handover.

Only with offline protection enabled, if the ESP32 loses internet after activation, local buttons keep working while it stays powered and has log space. The website warns about stale data and pauses new online bookings when the connection expires. Patient notices are available in English, Malayalam and Hindi. The ESP32 sends saved actions in order on reconnection. After a restart the master needs internet to verify ownership again. See the [offline limits and recovery procedure](hardware/README.md#operation-during-an-outage) before changing control.

**Estimated wait = people ahead × average visit length − elapsed time on the current visit + remaining break.**

Elapsed time is capped at one average and is subtracted only when someone is ahead. The connected visit timer measures whole minutes while a checked-in token is being served, excluding breaks and halts. The test clock can simulate elapsed time. Automatic mode uses the configured estimate until the first completion, then averages up to five recent completed visits in that room, rounded to minutes. Each visit counts for 1 to 30 minutes. Missed calls are excluded. Manual mode accepts 1 to 30 minutes. Completed visits show zero. Missed and halted tokens have no active estimate. Waiting time recorded in Insights excludes time on the missed list. The display is an estimate for a demonstration.

## Hardware and software

- [Three modules and wiring](hardware/README.md), [shared Arduino sketch](hardware/CareQueueUnits/CareQueueUnits.ino), [speaker microSD files](hardware/CareQueue-Voice.zip), [optional USB kiosk](hardware/KIOSK.md).
- [Views](src/page.tsx), [queue rules](src/queue.ts), [sync client](src/local.ts), [server handler](src/service.ts), [ESP32 sync and handover](src/hub.ts), [service tests](service.test.mjs) and [calculation tests](test.mjs).
- The patient screen remembers the selected number on that device. The shared queue is stored in the hosted service. Signed-in staff see only Staff and Insights. Sign out to return to Patient. A refresh or 15 minutes of inactivity also locks the desk.
- Choose **Cancel token** and confirm for a waiting or missed online token booked in this browser. The private receipt stays in browser storage. Tracking a number does not grant cancellation. For walk-ins, older bookings or lost receipts, ask staff to cancel in desk mode. Cancelled numbers stay retired until reset.
- For hardware cancellation, reflash the ESP32 master with the updated Master.h and QueueCore.h. The ESP8266 units need no change. In offline protection the master confirms removal through its journal. If the token is called first it stays in service. Keep the private access sheet separate from GitHub and the presentation.
- Malayalam uses embedded eSpeak NG speech. English and Hindi use installed device voices on the website. To regenerate web clips, install NumPy, espeakng-loader 0.2.4 and FFmpeg, run `python make-voice.py` and rebuild. Physical speaker files are generated separately.

## Development

GitHub Pages serves the built index.html. With Node.js 24 run `npm ci`, `npm test` and `npm run build`. Tests use in-memory SQLite and disposable credentials. The public front end points to the shared demo. Use an isolated service when experimenting.

Run the local queue test from the repository root with a C++17 compiler.

```sh
g++ -std=c++17 -Wall -Wextra -Werror hardware/tests/queue.cpp -o queue-test
./queue-test
```

The server runs separately from GitHub Pages. The [Worker adapter](server/worker.ts) routes /api/queue to [service.ts](src/service.ts), which imports [queue.ts](src/queue.ts) and [hub.ts](src/hub.ts). Its DB binding uses [schema.sql](server/schema.sql). STAFF_HASH and COUNTER_HASH are SHA-256 hex digests of separate private codes for the staff form and ESP32 sync respectively. The legacy DOCTOR_HASH grants no queue access. Room keys stay on the paired boards. Never put real credentials into the public site or repository.

Staff authorization and control mode are checked on the server. Public responses exclude visit history, device details, feedback, other booking references and command history. Conditional writes check the database revision. The service tracks the owning ESP32, control session and last acknowledged action to avoid duplicate changes. For self-hosting, update the allowed origin in service.ts and the service addresses in local.ts and Master.h, create the database, provision your own keys and deploy the server separately. Publishing to GitHub alone only updates the frontend.

### Test bookings after hours

Sign in to Staff, choose a time in **Test clock** and press **Start new test**. This resets the shared test queue only. Open **Open test patient view** on a second tab or share that link with your phone. Try booking at 8 AM, confirming arrival at 8:45 and calling the first patient at 9. The clock runs normally between changes. **Set time** keeps existing bookings and does not undo past actions. The visit timer still simulates consultation length separately.

**Return to real time** switches that tab back to the regular queue. Test links continue using the separate rehearsal queue. The test clock affects all rooms on test links, never the ESP boards or the normal patient URL.
