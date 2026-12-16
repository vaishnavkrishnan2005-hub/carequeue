# CareQueue · Smart Hospital Queue Management System

[Patient and booking](https://vaishnavkrishnan2005-hub.github.io/carequeue/#patient) · [Staff sign-in](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) · [Kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) · [Waiting room](https://vaishnavkrishnan2005-hub.github.io/carequeue/#display) · [Hardware guide](hardware/README.md)

**Building the prototype?** [Start with the file guide and upload order](hardware/BUILD.md) · [Wiring and outage test](hardware/README.md) · [Download project ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip)

This SRP prototype uses simulated tokens only. All visitors share one demo queue across phones, laptops and compatible boards. Never enter names, contact information or medical data. The service is intended for demonstrations. Public booking is anonymous and simulated feedback can be entered for completed tokens.

## How to present it

1. Sign in as staff. **Start new day** clears all three rooms after confirmation. Use it only when everyone has finished. Opening a browser or restarting a board preserves the shared queue.
2. On the Display screen check that all rooms are empty. Book a token in Room 04. A001 is immediately called. A002 waits five minutes at the default average. Rooms 05 and 06 start with B001 and C001.
3. Advance once to call A002. Try Repeat, Mark absent and Recall. Check an issued number on the kiosk. Add further bookings to demonstrate cancellation and changing estimates.
4. Connect the updated ESP32 and one ESP8266. Shared actions in the linked room move to the doctor board automatically. Disconnect that ESP8266 and wait about 12–16 seconds. Advance at the desk and reconnect the board. Check that it shows the new token.
5. To demonstrate local operation, choose **Prepare for offline use** while online. Wait for the ESP32 to sync before disconnecting the internet. Restore connectivity, let it sync and select **Resume automatic control**.

## Booking and timing

Each room has its own service order. A walk-in receives a number immediately from the active controller. An online request stays provisional for at least one second after submission. A walk-in reaching the controller in that window gets priority in the same room. The number is final once confirmed. Network delays affect arrival order. This books a place in the current queue. It does not schedule a future appointment.

In **automatic operation**, the server confirms numbers and commands, giving connected hardware priority. The desk needs internet. A missing heartbeat enables the corresponding web controls after 12 seconds plus polling. A faulty switch on a board that keeps reporting cannot be detected this way. With **offline protection**, a single ESP32 assigns both online and walk-in numbers. It receives online requests from the server and returns confirmed numbers. One ESP8266 per doctor connects to the ESP32 over local Wi-Fi. The site polls about every 1.2 seconds while visible. A booking reference helps the same browser recover a lost reply.

Only with offline protection enabled, if the ESP32 loses internet after activation, local buttons keep working while it stays powered and has log space. The website warns about stale data and pauses new online bookings when the connection expires. Patient notices are available in English, Malayalam and Hindi. The ESP32 sends saved actions in order on reconnection. After a restart the master needs internet to verify ownership again. See the [offline limits and recovery procedure](hardware/README.md#operation-during-an-outage) before changing control.

**Estimated wait = people ahead × average visit length − elapsed time on the current visit + remaining break.**

Elapsed time is capped at one average and is subtracted only when someone is ahead. Staff advance the simulation clock with +1 min or a completed visit. Automatic mode uses the rounded mean of the last five durations, starting with example values. Manual mode accepts 1 to 30 minutes. Completed visits show zero. Missed and halted tokens have no active estimate. Waiting time recorded in Insights excludes time on the missed list. The display is an estimate for a demonstration.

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
