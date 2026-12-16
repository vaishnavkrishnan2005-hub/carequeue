# CareQueue · Start here at the workbench

[Download all files as a ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip) · [Pin tables and testing](README.md) · [Staff desk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff)

Start with **one classic ESP32 DevKit and one ESP8266 D1 mini for Room 04**. Once that works, add one D1 mini per extra room. The same ESP32 handles all three queues, the shared display, the voice player and the counter. No laptop connection is required between the main boards.

## Files to open in order

| Step | Open this | What you do |
| --- | --- | --- |
| 1 | [Hardware guide](README.md) | Check the board models, wire the pins with power disconnected and install the libraries. |
| 2 | [setup.html](setup.html) in the **extracted folder** | Open locally in a browser. Generate the private settings once. The online copy is disabled. |
| 3 | [CareQueueUnits.ino](CareQueueUnits/CareQueueUnits.ino) | Open this one sketch in Arduino IDE. Keep all headers in its folder. Only replace your local Config.h and select the right board and port between uploads. |
| 4 | [CareQueue-Voice.zip](CareQueue-Voice.zip) | Extract and copy the MP3 folder to the root of the DFPlayer microSD card. The GitHub project ZIP already contains this ZIP. |
| 5 | [Bench checklist](README.md#bench-checklist) | Check individual buttons, an outage, reconnection and control handover before the demo. |

### Pair and upload

1. Double-click **hardware/setup.html** on your computer. Enter the internet Wi-Fi name, its password and the **ESP32 display and counter key** from your private sheet. Use a 2.4 GHz network with an 8–63 byte password. The private staff code is only for the website. The old ESP8266 cloud key is retired.
2. Click **Create board files** once. Download all four headers to a private folder outside the extracted project. They belong together. A new set changes the pairing keys and requires every board to be uploaded again.
3. Enable filename extensions in your file manager. Copy just the first header into **hardware/CareQueueUnits** and rename the copy **Config.h**. Check it did not become Config.h.txt. Keep the four originals outside the project.
4. Connect the matching board by USB. Choose its board type and port in Arduino IDE. Upload **CareQueueUnits.ino** and label the board. Unplug that board from USB before switching to the next one. Repeat with the next header, replacing Config.h each time. Skip boards you do not have yet.

| Upload order | Copy as Config.h | Arduino board | Purpose | Walk-in input on the ESP32 |
| --- | --- | --- | --- | --- |
| 1 | ESP32-Master.h | ESP32 Dev Module | Shared controller, display, audio and printer | All three |
| 2 | Doctor-04.h | LOLIN(WEMOS) D1 R2 & mini | 04 · General Medicine · A | GPIO26 |
| 3 | Doctor-05.h | LOLIN(WEMOS) D1 R2 & mini | 05 · General Medicine · B | GPIO21 |
| 4 | Doctor-06.h | LOLIN(WEMOS) D1 R2 & mini | 06 · ENT · C | GPIO22 |

5. Flash the updated ESP32 master. Reflash the ESP8266 with its own room configuration to use the faster display refresh. Power the boards and connect to the internet. Open Staff and select the linked room. The OLED should say **HARDWARE** and Staff should say **Doctor board priority**. Other rooms use the desk until their boards join. There is no routine mode switch.
6. For your phone display, find CQ_AP_NAME and CQ_AP_PASS in the private ESP32 header. Join that Wi-Fi and choose to stay connected if the phone warns of no internet. Open **http://192.168.4.1/** in the browser. This local view is read-only and refreshes every three seconds. Keep a second phone on mobile data or use the laptop for the public website.

Keep all generated files and compiled binaries private. Never upload them to GitHub, show them on a projector or send them with your report. If you change the uplink, edit only CQ_SSID and CQ_PASS in your private ESP32 header, copy it as Config.h and upload the ESP32 again after syncing. Keep the pairing values unchanged.

## Where the logic lives

You only need this section to explain, troubleshoot or change the project.

| File | Contents |
| --- | --- |
| [Config.example.h](CareQueueUnits/Config.example.h) | Blank template for manual configuration. Voice language, printer baud rate, screen orientation and room selection. The generator fills in a separate Config.h for you. |
| [Master.h](CareQueueUnits/Master.h) | ESP32 Wi-Fi network, phone page, storage, walk-in buttons, internet sync and control handover. |
| [QueueCore.h](CareQueueUnits/QueueCore.h) | Local token allocation, per-room queues, missed list, Recall, Halt and saved actions. |
| [Doctor.h](CareQueueUnits/Doctor.h) | D1 mini buttons, OLED text, debounce and hold-to-resume. |
| [DoctorLink.h](CareQueueUnits/DoctorLink.h) and [Pairing.h](CareQueueUnits/Pairing.h) | Local requests, signed responses, room keys and checks for stale button presses. |
| [DisplayCounter.h](CareQueueUnits/DisplayCounter.h) | MAX7219 display, MP3 sequencing, QR204 text printing, power input and pin definitions. |
| [Roots.h](CareQueueUnits/Roots.h) | Public certificates used by the ESP32 to verify the cloud connection. |
| [platformio.ini](platformio.ini) and [tests/queue.cpp](tests/queue.cpp) | Alternative build configuration and desktop tests of the local queue code. |
| [voice.py](voice.py) | Regenerates the audio pack. Skip it if you have the ZIP. |
| [KIOSK.md](KIOSK.md), [CareQueue.ino](CareQueue/CareQueue.ino) and [serial.tsx](../src/serial.tsx) | Optional extra keypad and OLED over USB. Use only for the separate lookup station. |
| [queue.ts](../src/queue.ts) | Web queue order, estimated wait, transfer, missed tokens and feedback. |
| [hub.ts](../src/hub.ts) and [service.ts](../src/service.ts) | Server permissions, controller ownership, walk-in priority, pending bookings and replay of saved actions. |
| [local.ts](../src/local.ts), [page.tsx](../src/page.tsx) and [style.css](../src/style.css) | Website polling, booking confirmation, connection notices, language and layout. |
| [worker.ts](../server/worker.ts) and [schema.sql](../server/schema.sql) | Service entry point and database table. GitHub Pages hosts the interface. The queue service runs separately. |
| [test.mjs](../test.mjs) and [service.test.mjs](../service.test.mjs) | Calculation, API, booking, outage and handover tests. |
| [build.cjs](../build.cjs) and [index.html](../index.html) | Build tool and generated GitHub Pages site. Edit the source files, then run npm run build. |

## If the demo stops

| Symptom | First check |
| --- | --- |
| OLED says OFFLINE | Check ESP32 power, local AP name and password, room key and which header you flashed. |
| OLED says LOCKED | Wait for startup sync. Check control mode, pending handover and the local monitor. A full log also locks controls. |
| OLED says LOCAL | The doctor still has the ESP32 link. Check the phone monitor, leave the ESP32 powered and restore internet. |
| Nothing prints | Verify the counter LED, GPIO27, paper, printer supply, serial interface and baud. Check which token already exists before pressing again. |
| Web says ESP32 unreachable | Check the local monitor. Leave the staff desk locked if doctors are working. Reconnect the uplink and wait for Pending sync to reach zero. |
| Room 05 button changes Room 04 | Check the label and upload the matching Doctor-05.h as Config.h. Every room needs its own header. |
