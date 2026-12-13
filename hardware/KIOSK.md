# Optional physical kiosk

The [phone demo](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) works by itself. This optional sketch is an example for bench testing. It has not been tested on a physical board.

Use a classic ESP32 DevKit, a 3.3 V compatible 128 × 64 SSD1306 I²C OLED, a 4 × 4 matrix keypad and a USB data cable. Check the module pin labels with power disconnected. The example uses these connections.

| Part | ESP32 |
|---|---|
| OLED VCC and GND | 3V3 and GND |
| OLED SDA and SCL | GPIO 21 and 22 |
| Keypad rows 1 to 4 | GPIO 13, 14, 25, 26 |
| Keypad columns 1 to 4 | GPIO 27, 32, 33, 23 |

1. In Arduino IDE install the Espressif ESP32 board package, Adafruit SSD1306, Adafruit GFX and Keypad by Mark Stanley and Alexander Brevig. Select your board and USB port.
2. Open [CareQueue.ino](CareQueue/CareQueue.ino), confirm the keypad wiring and OLED address (0x3C by default), and upload. Close Serial Monitor.
3. Open the [kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) in desktop Chrome. Expand **Optional ESP32 connection**, click **Connect USB** and choose the board. Leave that tab open. Open [Staff](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) in a separate tab or on another device and sign in there.
4. On the physical keypad press A, 0, 1, 6 and #. Use * to clear or D to delete. The OLED refreshes about once per second while the token is selected.

The ESP32 sends a line such as `CQ:A016` over USB at 115200 baud. The browser responds with four text rows separated by pipes. The browser fetches the shared simulated queue. The USB board needs no Wi-Fi. The browser needs internet access. This optional accessory is separate from the main three modules.
