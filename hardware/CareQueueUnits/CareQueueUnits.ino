// One sketch, two targets. The ESP32 owns all rooms in hardware mode.
// The ESP8266 clients have no cloud credentials or internet dependency.
#include <Arduino.h>
#include <ArduinoJson.h>
#if __has_include("Config.h")
#include "Config.h"
#else
#include "Config.example.h"
#endif
#if defined(ESP8266)
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <Crypto.h>
#elif defined(ESP32)
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <mbedtls/md.h>
#include <time.h>
#include "Roots.h"
#else
#error Choose an ESP8266 D1 mini or classic ESP32 DevKit.
#endif
#include "Pairing.h"
#if defined(ESP8266)
#include "DoctorLink.h"
#include "Doctor.h"
#else
#include "Master.h"
#endif
void setup(){
  Serial.begin(115200);
  WiFi.persistent(false);
  if(strlen(CQ_AP_PASS)<12 || strlen(CQ_AP_PASS)>63 || !strlen(CQ_AP_NAME)){
    Serial.println("Configure Config.h before starting.");
    for(;;)delay(1000);
  }
  setupUnit();
}
void loop(){
  runUnit();
  delay(3);
}
