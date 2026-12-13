# CareQueue

[Open the patient view](https://vaishnavkrishnan2005-hub.github.io/carequeue/) · [Open the staff view](https://vaishnavkrishnan2005-hub.github.io/carequeue/#staff)

CareQueue is a Smart Hospital Queue Management System demonstration for a Socially Relevant Project (SRP). It uses seven simulated tokens, A012 to A018. It accepts no patient names, contact details or medical information.

## Try the demo

1. Open the patient and staff links in two tabs of the same browser on one device. You can also switch between views on one screen.
2. Select **Reset demo**. The doctor is seeing A012 and the patient is A016.
3. In **Staff view**, change the consultation time from five minutes to six. The predicted wait increases from 20 to 24 minutes.
4. Select **Call next token** four times. The estimate drops to 18, 12, 6 and finally 0 minutes. At A016 the patient is directed to Room 04.
5. Advance once more to show a completed visit, or reset to repeat the demo.

## How the estimate works

**People ahead** is the difference between the patient’s token number and the current token number, with a minimum of zero. **Estimated wait** is the number of people ahead multiplied by the average consultation time.

For A016 while A012 is being served, the four people ahead are A012, A013, A014 and A015. At five minutes each, the estimate is 20 minutes. The calculation assumes a single doctor, sequential tokens and a full consultation for the person being seen. Real consultation times vary.

## How it runs

GitHub Pages serves a self-contained [index.html](index.html). Each browser keeps its own simulation. Tabs share updates on the same device and browser profile. A visitor on another device can try the demo independently.

- [Queue logic](src/queue.ts) contains the token sequence, calculation and reset rules.
- [Browser state](src/local.ts) keeps the two views synchronized.
- [User interface](src/page.tsx) contains the patient and staff screens.
- [Tests](test.mjs) check every position and consultation duration, including arrival and completion.

To rebuild from source, use Node.js 24, run `npm install`, then `npm test` and `npm run build`. The generated page includes its illustrations, font, scripts and third-party notices.
