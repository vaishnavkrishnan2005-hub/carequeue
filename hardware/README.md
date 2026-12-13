# CareQueue hardware · Three modules, two Wi-Fi boards

Use [CareQueueUnits.ino](CareQueueUnits/CareQueueUnits.ino) for both boards. Selecting the board in Arduino IDE selects the code it runs. [Doctor.h](CareQueueUnits/Doctor.h) runs on an ESP8266. [DisplayCounter.h](CareQueueUnits/DisplayCounter.h) runs the two patient-side modules on one classic ESP32. Each board talks directly to the same queue service as [the website](https://vaishnavkrishnan2005-hub.github.io/carequeue/). No USB browser bridge is needed for these three modules.

| Module | Equipment | What the teacher sees |
| --- | --- | --- |
| Doctor | ESP8266 D1 mini, 0.96-inch SSD1306 OLED and five momentary switches | Current, next, missed and controller status. Physical queue controls. |
| Waiting room | Classic ESP32 DevKit, four MAX7219 8×8 tiles, DFPlayer Mini, microSD and speaker | Four-character token and announcements in English, Malayalam and Hindi. |
| Counter | Same ESP32, walk-in button, availability LED, power status contact, QR204 58 mm serial thermal printer | One press requests a walk-in number. The printer receives the confirmed number and room. |

The [web kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) is a simulation of an optional patient lookup station. The older [USB keypad and OLED sketch](CareQueue/CareQueue.ino) still works for that station. See [KIOSK.md](KIOSK.md). You do not need to build a fourth module for the three-module presentation.

## Set up in Arduino IDE

1. [Download the project ZIP](https://github.com/vaishnavkrishnan2005-hub/carequeue/archive/refs/heads/main.zip) and extract it. Keep all the files in the CareQueueUnits folder together.
2. Install ESP8266 by ESP8266 Community and ESP32 by Espressif Systems through Boards Manager. Install ArduinoJson 7 on both, and Adafruit SSD1306, Adafruit GFX and Adafruit BusIO for the doctor unit.
3. Open CareQueueUnits/CareQueueUnits.ino. Copy [Config.example.h](CareQueueUnits/Config.example.h) to Config.h in the same folder. Replace the Wi-Fi details and enter the **doctor key** from the private access sheet. Use a 2.4 GHz network with internet and network time access. Keep the room setting at 0 for Room 04. Select the D1 mini ESP8266 board, choose its USB port and upload.
4. Change the device key in your local Config.h to the **display and counter key**. Leave the room the same. Select ESP32 Dev Module and the second USB port, then upload. Keep Config.h and compiled firmware with real keys private. The example values compile but cannot connect. The website staff code does not belong in either board.
5. Extract [CareQueue-Voice.zip](CareQueue-Voice.zip). Copy the MP3 folder directly to the root of a FAT32 microSD card and insert it in the DFPlayer before power-up. Set CQ_VOICE_MASK to 2 for Malayalam alone or 7 for all three. The web language selector controls only that browser.
6. Sign in at the [staff desk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff). With power on, look for Connected for each device in Room 04. Both should already show the current token. Press **Switch to hardware**, then **Enable hardware**. The switch covers all rooms together. For a single pair of boards demonstrate Room 04. Use matching pairs with room index 1 or 2 for extra rooms or take over at the desk to serve them.
7. Use Serial Monitor at 115200 baud for connection diagnostics. A 403 means to verify the correct key. A 409 usually means the controller or room has changed. On loss of sync, check the desk before trying another press. The read-only web display can mirror the ESP32. Keep web audio off if the DFPlayer is speaking.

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

The OLED shows **DESK LOCK** in software mode. Emergency halt pauses calls for the selected room indefinitely and hides estimates until resumed. It does not cancel bookings. It depends on a successful network request and is a queue control for a demonstration. It cannot serve as an electrical emergency stop.

### Display, speaker and counter

| ESP32 pin | Connection |
| --- | --- |
| 23, 18, 19 | MAX7219 DIN, CLK, CS through a suitable 3.3 V to 5 V logic buffer. Daisy chain four tiles. Use CQ_FLIP_MATRIX and CQ_ROTATE_MATRIX to match orientation. |
| 17 | UART1 TX to DFPlayer RX through a 1 kΩ series resistor. Use the module's SPK1 and SPK2 speaker outputs. |
| 32 | DFPlayer BUSY, low while playing. Ensure a 3.3 V compatible signal. |
| 25 | UART2 TX to compatible QR204 serial RX. Match CQ_PRINTER_BAUD to the printer test page. Check TTL versus RS-232 before connecting and use the matching interface. |
| 26 | Walk-in push-button to ground |
| 27 | Isolated dry contact to ground **only when primary power is available**. Open means backup. A disconnected input safely inhibits printing. |
| 33 | Counter ready LED through a series resistor to ground |
| 16, 34 | Reserved serial receive pins, leave free on the classic ESP32 DevKit |

For a bench demonstration use a switch from GPIO27 to ground to simulate normal and backup power. Never connect mains or a battery rail to a GPIO. On backup the counter blocks walk-in issuance and printing. The display and voice continue on their own supported supply. To issue a digital walk-in without printing, take over at the desk. Add a suitable hardware power cut-off for the printer if it must lose power automatically. Firmware cannot interrupt a slip already buffered inside the printer.

The QR204 prints a plain text token and room using ESC/POS. The web slip includes a scannable QR code. This is a transmit-only printer connection. If paper runs out or power changes after a booking, check **Service order** for the confirmed number and reprint its web slip instead of issuing a second token.

## Bench checklist

- Start in desk mode. Confirm button presses do not change the queue. Switch to hardware and make sure desk actions are disabled.
- With Room 04 at A012, press Repeat. Listen for A012 again. Press Absent, Recall and Next. The current token should become A013, stay A013 with A012 next, then become A012.
- Halt and verify that the board shows StoP, announcements stop and the patient estimate is suspended. Release and hold again to resume.
- Close the power contact, wait for ready, then press Walk-in once. Compare the physical slip with the website. Open the contact and verify that no second slip or number appears.
- With the queue reset, confirm a web booking and press Walk-in together for the same room. If the server receives them within the one-second window, the walk-in gets A019 and online gets A020.
- Take over at the desk. Press Next on the board. Verify the queue stays unchanged. Advance from the desk and confirm the boards follow. Disconnect a board and test takeover again.

The voltage levels, audio, printer, power switching, timing and button response require testing on physical equipment. The firmware uses TLS with public trust anchors in [Roots.h](CareQueueUnits/Roots.h) and network time. Update the applicable trust anchor if the service certificate chain changes. Never disable verification. To regenerate the 51 synthetic clips run [voice.py](voice.py) with espeakng-loader 0.2.4 and FFmpeg.
