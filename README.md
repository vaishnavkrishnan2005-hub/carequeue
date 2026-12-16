# CareQueue · Smart Hospital Queue Management System

[Patient and booking](https://vaishnavkrishnan2005-hub.github.io/carequeue/#patient) · [Staff sign-in](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) · [Kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) · [Waiting room](https://vaishnavkrishnan2005-hub.github.io/carequeue/#display) · [Hardware guide](hardware/README.md)

**Building the prototype?** [Start with the file guide and upload order](hardware/BUILD.md) · [Wiring and outage test](hardware/README.md) · [Download project ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip)

This SRP prototype uses simulated tokens only. All visitors share one demo queue across phones, laptops and compatible boards. Never enter names, contact information or medical data. The service is intended for demonstrations. Public booking is anonymous and simulated feedback can be entered for completed tokens.

## How to present it

1. On a laptop select **Staff sign in** and enter the code from your private sheet. Keep this screen separate from the patient device. **Staff** and **Insights** require the staff code. Reset is available only in desk mode and affects everyone using the demo.
2. Select **Reset demo**. Open the patient view on a phone. The patient view starts with no personal token. Select **Track existing token** and choose A016. In Room 04, A012 is being seen. A016 has four people ahead, including the current consultation. Four visits at five minutes each give a 20-minute wait.
3. Tap **Book token**, select Room 04 and confirm. At the same time have someone select **Issue token** on the desk, or press the physical Walk-in button if hardware is in control. A walk-in and online booking arriving together get A019 and A020 respectively. The staff service order shows the source of new tokens. The patient can track the new number or print the QR slip.
4. On the kiosk enter A, 0, 2, 0, OK to look up A020. With A012 still current the wait is 40 minutes. Try Malayalam and **Read aloud**. Change the average on the desk and watch the updated estimate on the phone.
5. Mark A012 absent. A013 becomes current. **Repeat** announces A013 again. **Recall** puts A012 immediately after A013. **Rejoin queue** retains the original gentler placement behind up to two active tokens. A separate Display tab with sound enabled can play calls, or use the ESP32 speaker.
6. With the boards installed, select **Switch to hardware**. Wait for the master to join. The desk becomes a monitor. Advance a room with its doctor button. For an outage demo disconnect only the internet uplink, keep the boards on and show the ESP32’s local phone display. Reconnect and wait for the pending count to reach zero. Choose **Take over at desk** and wait for the master to lock and release control.
7. Reset in desk mode. Track A016 and advance four times to demonstrate 20, 15, 10, 5 and 0 minutes, then the turn alert. End the consultation, rate the visit on the phone and view **Insights** on the laptop. Sign out before handing over the device.

## Booking and timing

Each room has its own service order. A walk-in receives a number immediately from the active controller. An online request stays provisional for at least one second after submission. A walk-in reaching the controller in that window gets priority in the same room. The number is final once confirmed. Network delays affect arrival order. This books a place in the current queue. It does not schedule a future appointment.

In **desk mode**, the server assigns numbers. In **hardware mode**, a single ESP32 assigns both online and walk-in numbers. It receives online requests from the server and returns confirmed numbers. One ESP8266 per doctor connects to the ESP32 over local Wi-Fi. The site polls about every 1.2 seconds while visible. A booking reference helps the same browser recover a lost reply.

If the ESP32 loses internet after activation, local buttons keep working while it stays powered and has log space. The website warns about stale data and pauses new online bookings when the connection expires. Patient notices are available in English, Malayalam and Hindi. The ESP32 sends saved actions in order on reconnection. After a restart the master needs internet to verify ownership again. See the [offline limits and recovery procedure](hardware/README.md#operation-during-an-outage) before changing control.

**Estimated wait = people ahead × average visit length − elapsed time on the current visit + remaining break.**

Elapsed time is capped at one average and is subtracted only when someone is ahead. Staff advance the simulation clock with +1 min or a completed visit. Automatic mode uses the rounded mean of the last five durations, starting with example values. Manual mode accepts 1 to 30 minutes. Completed visits show zero. Missed and halted tokens have no active estimate. Waiting time recorded in Insights excludes time on the missed list. The display is an estimate for a demonstration.

## Hardware and software

- [Three modules and wiring](hardware/README.md), [shared Arduino sketch](hardware/CareQueueUnits/CareQueueUnits.ino), [speaker microSD files](hardware/CareQueue-Voice.zip), [optional USB kiosk](hardware/KIOSK.md).
- [Views](src/page.tsx), [queue rules](src/queue.ts), [sync client](src/local.ts), [server handler](src/service.ts), [ESP32 sync and handover](src/hub.ts), [service tests](service.test.mjs) and [calculation tests](test.mjs).
- The patient screen remembers the selected number on that device. The shared queue is stored in the hosted service. Signed-in staff see only Staff and Insights. Sign out to return to Patient. A refresh or 15 minutes of inactivity also locks the desk.
- Choose **Cancel token** and confirm for a waiting or missed online token booked in this browser. The private receipt stays in browser storage. Tracking a number does not grant cancellation. For walk-ins, older bookings or lost receipts, ask staff to cancel in desk mode. Cancelled numbers stay retired until reset.
- For hardware cancellation, reflash the ESP32 master with the updated Master.h and QueueCore.h. The ESP8266 units need no change. The master confirms removal through its journal. If the token is called first it stays in service. Keep the private access sheet separate from GitHub and the presentation.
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
