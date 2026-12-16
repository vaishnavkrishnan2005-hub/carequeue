# CareQueue hardware · One ESP32 and up to three doctor units

**[Start with the upload order and file guide](BUILD.md)** · [Download the project ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip)

The ESP32 creates a local Wi-Fi network. Each ESP8266 talks to it using its own room key. Only the ESP32 needs the internet link to the shared queue. All boards use [CareQueueUnits.ino](CareQueueUnits/CareQueueUnits.ino). Upgrade the master and all doctor units together. The old direct-to-cloud sketches cannot control this version.

| Module | Equipment | What the teacher sees |
| --- | --- | --- |
| Doctor | ESP8266 D1 mini, 0.96-inch SSD1306 OLED and five momentary switches | Current, next, missed and controller status. Physical queue controls. |
| Waiting room | Classic ESP32 DevKit, four MAX7219 8×8 tiles, DFPlayer Mini, microSD and speaker | Four-character token and announcements in English, Malayalam and Hindi. |
| Counter | Same ESP32, three walk-in buttons, availability LED, power status contact, QR204 58 mm serial thermal printer | One button per room. The printer receives the confirmed number and room. |

The [web kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) is a simulation of an optional patient lookup station. The older [USB keypad and OLED sketch](CareQueue/CareQueue.ino) still works for that station. See [KIOSK.md](KIOSK.md). You do not need to build a fourth module for the three-module presentation.

## Before uploading

- In Arduino IDE install **esp8266 by ESP8266 Community** and **esp32 by Espressif Systems** through Boards Manager. The build targets are D1 mini and classic ESP32 Dev Module. Install ArduinoJson 7, Adafruit SSD1306, Adafruit GFX and Adafruit BusIO. [platformio.ini](platformio.ini) lists the versions used with PlatformIO. Its environment names are doctor and counter. The latter builds the ESP32 master.
- Use a 2.4 GHz internet uplink with network time available. Avoid an upstream network already using 192.168.4.x because the local monitor is at 192.168.4.1. No router login is needed on any ESP8266.
- Follow the [pairing steps](BUILD.md#pair-and-upload). A blank Config.example.h compiles but cannot run the queue. The device keys go only into private local files.
- Unpack [CareQueue-Voice.zip](CareQueue-Voice.zip) and put the MP3 folder at the root of a FAT32 microSD card. Insert it into the DFPlayer before power-up. Set CQ_VOICE_MASK in your private master header to 2 for Malayalam alone or 7 for all three languages. The website language changes only that browser. Keep browser audio off when the DFPlayer is speaking.
- Open Serial Monitor at 115200 baud if startup stalls. A 403 suggests an incorrect key. A 409 indicates a state or ownership mismatch. Check the local monitor and staff desk before retrying. Do not erase an unsynced board.

## Wiring for this prototype

These are example GPIO numbers for the stated boards. Match your exact modules, pin markings, supply ratings and serial interfaces before wiring. Disconnect power first. Use compatible logic levels, a common signal ground where appropriate and independent regulated supplies sized for the printer and display. Keep printer current away from the development board and USB power.

### Doctor unit

| Pin | Connection | Action |
| --- | --- | --- |
| GPIO4 D2, GPIO5 D1 | 3.3 V compatible SSD1306 SDA, SCL, address 0x3C | 128×64 OLED |
| GPIO12 D6 | Next to ground | Finish current visit and call next |
| GPIO13 D7 | Repeat to ground | Announce again without advancing |
| GPIO0 D3 | Absent to ground | Move the current token to missed. Leave released during boot and reset. |
| GPIO16 D0 | Recall to ground with external 10 kΩ pull-up to 3.3 V | Put the oldest missed token next. An idle room calls it immediately. |
| GPIO14 D5 | Halt to ground | Press once to halt calls. Release, then hold again for about two seconds to resume. |

The OLED shows **LOCKED** while controls are unavailable. Emergency halt pauses calls for the selected room indefinitely and hides estimates until resumed. It does not cancel bookings. It depends on a successful local request to the ESP32 and is a queue control for a demonstration. It cannot serve as an electrical emergency stop.

### Display, speaker and counter

| ESP32 pin | Connection |
| --- | --- |
| 23, 18, 19 | MAX7219 DIN, CLK, CS through a suitable 3.3 V to 5 V logic buffer. Daisy chain four tiles. Use CQ_FLIP_MATRIX and CQ_ROTATE_MATRIX to match orientation. |
| 17 | UART1 TX to DFPlayer RX through a 1 kΩ series resistor. Use the module's SPK1 and SPK2 speaker outputs. |
| 32 | DFPlayer BUSY, low while playing. Ensure a 3.3 V compatible signal. |
| 25 | UART2 TX to compatible QR204 serial RX. Match CQ_PRINTER_BAUD to the printer test page. Check TTL versus RS-232 before connecting and use the matching interface. |
| 26, 21, 22 | Walk-in push-buttons to ground for rooms 04, 05 and 06 respectively. Use only GPIO26 for a one-room build. |
| 27 | Isolated dry contact to ground **only when primary power is available**. Open means backup. A disconnected input safely inhibits printing. |
| 33 | Counter enabled LED through a series resistor to ground |
| 16, 34 | Reserved serial receive pins, leave free on the classic ESP32 DevKit |

For a bench demonstration use a switch from GPIO27 to ground to simulate normal and backup power. Never connect mains or a battery rail to a GPIO. On backup the counter blocks walk-in issuance and printing. The display and voice continue on their own supported supply. To issue a digital walk-in without printing, complete a normal handover to the desk with internet available. Add a suitable hardware power cut-off for the printer if it must lose power automatically. Firmware cannot interrupt a slip already buffered inside the printer.

The QR204 prints a plain text token and room using ESC/POS. The web slip includes a scannable QR code. This is a transmit-only printer connection. If paper runs out or power changes after a booking, check **Service order** for the confirmed number and reprint its web slip instead of issuing a second token.

## Operation during an outage

- **Automatic control (default)** gives a connected doctor board priority for Next, Repeat, Absent, Recall and Resume in its own room. Both interfaces remain usable. The service holds a desk command for one second. A physical command in that window supersedes it. Emergency halt has no intentional delay. The physical counter gets priority over web bookings and desk walk-ins. Distinct booking requests receive distinct tokens. Online booking remains open. The master sends requests to the shared service and prints only after confirmation. Check the queue before retrying an unconfirmed action. Do not rely on this prototype as a safety interlock.
- **Automatic fallback** removes the one-second wait for matching desk buttons 12 seconds after the last reported signal. Allow about two extra seconds for local polling and a further browser refresh. The desk needs a working internet connection. A board reporting normally with a broken button is indistinguishable from a working board. Disconnect that board for the fallback test. Reconnection restores priority automatically.
- **Planned outage** requires selecting Prepare for offline use while online. Wait for a live sync. Without this step, disconnected boards cannot advance independently. This avoids two separate queues. The following rules apply during offline protection.
- **Offline protection** makes one ESP32 the only token allocator. Doctor units poll their own rooms locally. The MAX7219 cycles through the rooms and switches to a new call. A phone on the ESP32 network can open http://192.168.4.1/ for the actual local status, power source, current and next tokens, waiting and missed counts and pending changes.
- **Internet failure with the ESP32 still running** leaves the local network and buttons available. The ESP32 writes actions to flash before accepting them. It allows up to 64 active plus missed tokens per room and 128 unacknowledged actions across all rooms. The 128th fills the log. Controls then lock until synchronization frees space. There is no automatic desk takeover.
- **Power loss or restart** requires an internet check before the ESP32 unlocks again. A saved log survives an ordinary restart. Keep the master, doctor units and essential peripherals on suitable backup power for uninterrupted local operation. GPIO27 indicates power availability. It does not switch the power supply.
- **Website** marks the master unreachable after about 12 seconds without a recorded heartbeat, plus browser polling. This cannot distinguish a dead master from a broken internet link. Online booking pauses. During detection a request can remain provisional. Keep the same browser open and check the result before trying again.
- **Reconnection** sends the log in order, in batches of up to 12 actions. The server acknowledges only a contiguous sequence and ignores previously applied entries. The web queue catches up and online booking resumes when ready. Check the local pending count before a handover.

### Returning control to staff

Select **Resume automatic control**. If a master claimed the queue, the desk waits for outstanding bookings and local actions to sync. The ESP32 saves a locked state and acknowledges release. Only then can the desk issue or advance tokens. If no master ever joined, the desk can return immediately.

**Last resort for a failed controller only.** If the ESP32 is unreachable and cannot reconnect, physically disconnect both its main and backup supplies. Confirm it is off. In Staff expand **ESP32 has failed?** and follow recovery. The site cannot verify physical isolation. This abandons unsynced changes and skips up to 128 unused numbers per room, capped at 999. Check printed slips, missed calls, pending online requests and the current consultation manually. Keep the old master isolated. An unreconciled journal stays locked. Reconcile the records before re-provisioning a failed board or resetting the demo. Never force recovery for a temporary internet outage.

## Bench checklist

Use simulated tokens only. Select Start new day when nobody else is using the shared demo.

1. Confirm all rooms are empty. Connect the master and Room 04 doctor unit. Issue A001 as a walk-in, book A002 online and confirm arrival. Press Next to begin consultation. Confirm a one-second wait for desk commands in Room 04. Press Next at the desk and immediately on the board. Check for only one advance. Repeat that setup with a new day before step 2.
2. Press Repeat in 04. A001 should be called again. Press Absent, then Recall. A002 should stay current with A001 next. Press Next and verify A001 comes back. Rooms 05 and 06 should stay unchanged.
3. Press Halt, verify StoP on the matrix and check the patient estimate is suspended. Release, then hold Halt for about two seconds to resume.
4. Close the GPIO27 bench contact. With the counter enabled, confirm an online booking for 04 and press its walk-in button within one second. If the walk-in reaches the service before the online order matures it receives the lower number. Check the slip and the web service order. Open the contact and verify that the button issues no token and prints nothing.
5. Choose Prepare for offline use and confirm. Wait for sync. Close the contact again. Keep the ESP32 powered, disconnect just its internet uplink and leave a phone joined to the ESP32. Watch for LOCAL on the OLED. Try Next and a walk-in. Verify the phone shows the changes and a rising pending count. On a separate internet connection check that the website pauses booking and warns about the last known queue.
6. Restore internet. Wait for Pending sync to reach zero. Compare numbers and missed tokens on both screens. Verify online booking resumes and the same slip has only one entry.
7. Select Resume automatic control. Disconnect the doctor board, wait for desk control, then advance at the desk. Reconnect and verify that the board receives the updated token and the one-second wait resumes.

The voltage levels, speaker, printer, power switching, timing and button response still require physical tests. The ESP32 uses TLS with [Roots.h](CareQueueUnits/Roots.h) and network time. Update trust anchors if needed and keep verification enabled. [voice.py](voice.py) regenerates the 51 synthetic clips with espeakng-loader 0.2.4 and FFmpeg.
