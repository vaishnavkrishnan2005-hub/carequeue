// Select ESP8266 for the doctor's desk or classic ESP32 for display + counter.
// Only upload with your own Config.h. Neither device needs a browser.
#include <Arduino.h>
#if __has_include("Config.h")
#include "Config.h"
#else
#include "Config.example.h"
#endif
#include "Roots.h"
#include <ArduinoJson.h>
#include <time.h>
#if defined(ESP8266)
#include <ESP8266WiFi.h>
#include <WiFiClientSecureBearSSL.h>
#include <ESP8266HTTPClient.h>
BearSSL::WiFiClientSecure tls;
BearSSL::X509List trusted(CA_ROOTS);
#elif defined(ESP32)
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
WiFiClientSecure tls;
#else
#error Select ESP8266 or ESP32
#endif
static_assert(CQ_ROOM>=0 && CQ_ROOM<3,"Choose a room index from 0 to 2");
const char *endpoint="https://carequeue-srp-live.grainycurl9.chatgpt.site/api/queue";
struct Snapshot {
  int epoch=0, round=0, changes=0, call=0, delayMin=0;
  bool hardware=false, halted=false;
  String current, next, missed, ticket;
};
Snapshot state;
bool synced=false;
unsigned long lastRefresh=0;
int lastStatus=0;
HTTPClient http;
String requestId(){
  char id[33];
  for(int i=0;i<4;i++){
#if defined(ESP8266)
    uint32_t x=ESP.random();
#else
    uint32_t x=esp_random();
#endif
    snprintf(id+i*8,9,"%08lx",(unsigned long)x);
  }
  return String(id);
}
bool exchange(const char *op, const String &id, bool backup){
  if(WiFi.status()!=WL_CONNECTED || time(nullptr)<1700000000){lastStatus=0;return false;}
  JsonDocument b;
  b["op"]=op; b["key"]=CQ_DEVICE_KEY; b["r"]=CQ_ROOM;
  b["epoch"]=state.epoch; b["round"]=state.round; b["changes"]=state.changes;
  b["id"]=id; b["backup"]=backup;
  if(!strcmp(op,"recall")) b["value"]=state.missed;
  String payload;serializeJson(b,payload);
  if(!http.begin(tls,endpoint)){lastStatus=-1;return false;}
  http.setReuse(true);http.setTimeout(5000);
  http.addHeader("Content-Type","application/json");
  lastStatus=http.POST(payload);
  String answer;
  if(lastStatus==200)answer=http.getString();
  http.end();
  if(lastStatus!=200)return false;
  JsonDocument result;
  if(deserializeJson(result,answer)||!result["changes"].is<int>()||!result["epoch"].is<int>())return false;
  state.epoch=result["epoch"];state.round=result["round"];state.changes=result["changes"];
  state.hardware=!strcmp(result["mode"]|"","hardware");
  state.halted=result["halted"]|false; state.delayMin=result["delay"]|0;
  state.current=result["current"]|"";state.next=result["next"]|"";
  state.missed=result["missed"]|"";state.call=result["call"]|0;
  state.ticket=result["ticket"]|"";
  return true;
}
bool refreshQueue(const char *op="state",bool backup=false){
  const String id=requestId();
  synced=exchange(op,id,backup);
  // Lost response? Replay exactly the same command once with its original epoch.
  if(!synced && lastStatus<=0 && strcmp(op,"state") && WiFi.status()==WL_CONNECTED)
    synced=exchange(op,id,backup);
  lastRefresh=millis();
  if(!synced)Serial.printf("Queue unavailable or command rejected (%d). Check the desk.\n",lastStatus);
  return synced;
}
#if defined(ESP8266)
#include "Doctor.h"
#else
#include "DisplayCounter.h"
#endif
void setup(){
  Serial.begin(115200);
  WiFi.persistent(false);WiFi.mode(WIFI_STA);WiFi.setAutoReconnect(true);
  WiFi.begin(CQ_SSID,CQ_PASS);
  configTime(0,0,"pool.ntp.org","time.google.com","time.cloudflare.com");
#if defined(ESP8266)
  tls.setTrustAnchors(&trusted);
#else
  tls.setCACert(CA_ROOTS);
#endif
  setupUnit();
}
void loop(){
  runUnit();
  delay(5);
}
