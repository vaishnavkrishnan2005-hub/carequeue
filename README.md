# CareQueue · Smart Hospital Queue Management System

[Patient](https://vaishnavkrishnan2005-hub.github.io/carequeue/) · [Staff](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff) · [Kiosk](https://vaishnavkrishnan2005-hub.github.io/carequeue/#kiosk) · [Waiting room](https://vaishnavkrishnan2005-hub.github.io/carequeue/#display) · [Insights](https://vaishnavkrishnan2005-hub.github.io/carequeue/#admin)

An SRP prototype using simulated tokens only. No names, contact information or medical details are needed. Each browser has its own queue. Use two tabs of the **same browser profile on the same device** to keep views synchronized. A phone can demonstrate every view independently.

## Two-minute presentation

1. Select **Reset demo**. Room 04 is serving A012. The patient with A016 has four people ahead and a 20-minute estimate.
2. In **Staff**, select **Issue token**. Show A019 on screen or say the number aloud. Printing is optional. The QR code contains the token number only.
3. Select **Open kiosk**. Press **A**, **0**, **1**, **9**, **OK**. The OLED simulation shows Room 04, A012, seven people ahead and 35 minutes. Try Malayalam or Hindi and **Read aloud**. English and Hindi speech depend on installed voices. QR scanning requires camera access and a token issued in this browser.
4. Return to **Staff**. Start a 10-minute break. Check the kiosk again for 45 minutes. Resume, mark A012 absent, then select **Rejoin queue**. A012 returns behind A013 and A014. Staff can also prioritize a waiting token or move it between General Medicine rooms with the patient's agreement.
5. Select **Auto average**, set **Visit length** to 9 and call the next token. The last five visits now average 6 minutes. Check **Insights** for simulated wait errors and recovery counts.
6. Reset again. In two tabs, open Patient and Staff. Call the next token four times. A016 reaches zero and the patient sees a turn alert. Advance once more to rate the completed visit.

## How timing works

The queue counts active people ahead in service order, including the current patient. The wait equals this count times the average visit duration, less elapsed consultation time up to one average visit, plus the remaining break. Completed visits show zero. Missed tokens have no estimate until restored.

Time advances through staff actions. Each room has its own simulated clock. Use **+1 min** to advance one minute, or complete a visit to record its length. The starting five durations are illustrative. Automatic mode uses a rolling mean of five visits rounded to whole minutes. Manual mode accepts 1 to 30 minutes. Insights compares the initial prediction with simulated waiting time at service, including missed periods. These are demonstration figures.

## Prototype and code

- [Optional ESP32 keypad and OLED setup](hardware/README.md)
- [Queue logic](src/queue.ts) and [tests](test.mjs)
- [Patient, staff, kiosk and display screens](src/page.tsx)
- [Browser storage](src/local.ts) and [USB connection](src/serial.tsx)

GitHub Pages serves the bundled index.html. To rebuild with Node.js 24, run `npm install`, `npm test` and `npm run build`. The page includes its font, illustration, JavaScript and third-party licenses. This is a demonstration, with no production access controls.

## Malayalam announcements

Select മലയാളം in Patient, Display or Kiosk. The site plays a bundled synthetic voice generated with eSpeak NG. It requires no installed Malayalam voice and makes no audio requests. Select the floating Stop button to interrupt playback. English and Hindi use device voices. To regenerate the Malayalam clips, install numpy, espeakng-loader 0.2.4 and FFmpeg, run `python make-voice.py` and rebuild.
