#pragma once
// Save a private copy as Config.h. Use the correct device key on each board.
// The keys are NOT the Staff sign-in code.
#define CQ_SSID "replace-with-wifi-name"
#define CQ_PASS "replace-with-wifi-password"
#define CQ_DEVICE_KEY "replace-with-own-device-key"
#define CQ_ROOM 0  // 0=04, 1=05, 2=06
#define CQ_PRINTER_BAUD 9600  // match printer self-test
#define CQ_VOICE_MASK 7       // English=1, Malayalam=2, Hindi=4, add choices
#define CQ_FLIP_MATRIX false  // reverse the order of the four modules
#define CQ_ROTATE_MATRIX 0    // quarter-turns per tile
