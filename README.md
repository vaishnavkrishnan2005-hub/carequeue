# CareQueue · Smart Hospital Queue Management System

[Patient and booking](https://vaishnavkrishnan2005-hub.github.io/carequeue/#patient) · [Staff sign-in](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) · [Kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) · [Waiting room](https://vaishnavkrishnan2005-hub.github.io/carequeue/#display) · [Hardware guide](hardware/README.md)

This SRP prototype uses simulated tokens only. All visitors share one demo queue across phones, laptops and compatible boards. Never enter names, contact information or medical data. The service is intended for demonstrations. Public booking is anonymous and simulated feedback can be entered for completed tokens.

## How to present it

1. On a laptop select **Staff sign in** and enter the code from your private sheet. Keep this screen separate from the patient device. **Staff** and **Insights** require the staff code. Reset is available only in desk mode and affects everyone using the demo.
2. Select **Reset demo**. Open the patient view on a phone. In Room 04, A012 is being seen. A016 has four people ahead, including the current consultation. Four visits at five minutes each give a 20-minute wait.
3. Tap **Book token**, select Room 04 and confirm. At the same time have someone select **Issue token** on the desk, or press the physical Walk-in button if hardware is in control. A walk-in and online booking arriving together get A019 and A020 respectively. The staff service order shows the source of new tokens. The patient can track the new number or print the QR slip.
4. On the kiosk enter A, 0, 2, 0, OK to look up A020. With A012 still current the wait is 40 minutes. Try Malayalam and **Read aloud**. Change the average on the desk and watch the updated estimate on the phone.
5. Mark A012 absent. A013 becomes current. **Repeat** announces A013 again. **Recall** puts A012 immediately after A013. **Rejoin queue** retains the original gentler placement behind up to two active tokens. A separate Display tab with sound enabled can play calls, or use the ESP32 speaker.
6. If the boards are installed, select **Switch to hardware**. The desk becomes a live monitor. Advance with the doctor’s button. Use **Take over at desk** if equipment fails. The same queue, missed list, estimates and any emergency halt survive. The boards can still display updates. A control change invalidates older commands. Never reset during a handover.
7. Reset in desk mode. Track A016 and advance four times to demonstrate 20, 15, 10, 5 and 0 minutes, then the turn alert. End the consultation, rate the visit on the phone and view **Insights** on the laptop. Sign out before handing over the device.

## Booking and timing

Each room has an independent service order. The service assigns a walk-in number immediately. An online request stays provisional for one second from its first successful server submission. Requests that reach the server during this window at the same counter take priority. A walk-in arriving just before an online request has already been assigned a number. Once finalized, numbers are never changed. An idempotency key prevents retries of the same request from creating a second token. A conditional database update serializes competing changes. Short bursts of anonymous traffic are limited.

“Offline” means a person walking up to the counter. This prototype requires internet for both methods. Taking over at the desk covers a board failure. If the shared service or internet is unavailable the controls pause to avoid two independent queues. Each screen shows the latest response and checks again about every 1.2 seconds while visible. Actual sync time includes network latency. Booking joins the current queue and does not schedule a future appointment.

**Estimated wait = people ahead × average visit length − elapsed time on the current visit + remaining break.**

Elapsed time is capped at one average and is subtracted only when someone is ahead. Staff advance the simulation clock with +1 min or a completed visit. Automatic mode uses the rounded mean of the last five durations, starting with example values. Manual mode accepts 1 to 30 minutes. Completed visits show zero. Missed and halted tokens have no active estimate. Waiting time recorded in Insights excludes time on the missed list. The display is an estimate for a demonstration.

## Hardware and software

- [Three modules and wiring](hardware/README.md), [two-board Arduino sketch](hardware/CareQueueUnits/CareQueueUnits.ino), [speaker microSD files](hardware/CareQueue-Voice.zip), [optional USB kiosk](hardware/KIOSK.md).
- [Views](src/page.tsx), [queue rules](src/queue.ts), [sync client](src/local.ts), [server handler](src/service.ts), [service tests](service.test.mjs) and [calculation tests](test.mjs).
- The patient screen remembers the selected number on that device. The shared queue is stored in the hosted service. A browser refresh, leaving the staff screens, signing out or 15 minutes of inactivity locks the desk. Keep the private access sheet separate from GitHub and the presentation.
- Malayalam uses embedded eSpeak NG speech. English and Hindi use installed device voices on the website. To regenerate web clips, install NumPy, espeakng-loader 0.2.4 and FFmpeg, run `python make-voice.py` and rebuild. Physical speaker files are generated separately.

## Development

GitHub Pages serves the built index.html. With Node.js 24 run `npm ci`, `npm test` and `npm run build`. Tests use in-memory SQLite and disposable credentials. The public front end points to the shared demo. Use an isolated service when experimenting.

The deployed server is separate from Pages. The Worker routes /api/queue to handle(request, env) in src/service.ts with a copy of src/queue.ts. Its DB binding has one table created by the migration in [schema.sql](server/schema.sql). The three secret bindings STAFF_HASH, DOCTOR_HASH and COUNTER_HASH hold lowercase SHA-256 hex digests of independent high-entropy random codes. Changing the bindings requires redeployment. Supply codes only through the operator form or the corresponding private board configuration over HTTPS. No codes are distributed with this repository.

The server checks caller permissions and control mode on changes. Public responses exclude staff visits, device health, feedback data, booking references and command history. Doctor and counter responses contain a compact room snapshot. See [the Worker adapter](server/worker.ts). When self-hosting, change the allowed Pages origin and endpoints in both clients, initialize a new DB and provision your own keys. Updating GitHub alone does not redeploy the server.
