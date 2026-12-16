#pragma once
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Ticker.h>
Adafruit_SSD1306 oled(128,64,&Wire,-1);
// Active low. GPIO16 needs an external pull-up. Release GPIO0 at boot.
enum Key { ADVANCE, REPEAT_CALL, ABSENT, RECALL, HALT };
const byte pins[]={12,13,0,16,14};
Ticker keys;
volatile uint8_t pending=0;
volatile bool accepting=false;
// Sample even during a local request. Never queue multiple
// advances behind a pending action. Emergency halt has priority.
void sampleKeys(){
  static uint8_t count[5]={};
  for(byte i=0;i<5;i++){
    if(digitalRead(pins[i])==HIGH){count[i]=0;continue;}
    if(count[i]>=220)continue;
    uint8_t n=++count[i];
    if(i==HALT&&n==5)pending=5;
    if(i==HALT&&n==205&&accepting)pending=6;
    if(i!=HALT&&n==5&&accepting&&!pending)pending=i+1;
  }
}
void redraw(){
  oled.clearDisplay();oled.setCursor(0,0);oled.setTextSize(1);oled.setTextColor(SSD1306_WHITE);
  oled.printf("ROOM 0%d   %s\n",4+CQ_ROOM,synced?(state.hardware?(state.cloud?"HARDWARE":"LOCAL"):"LOCKED"):"OFFLINE");
  if(!synced){
    oled.setCursor(0,23);
    oled.println(lastStatus==403?"Check room key":lastStatus==409?"Check desk / retry":"Waiting for sync");
    oled.println("Buttons locked");oled.display();return;
  }
  oled.setCursor(0,13);oled.setTextSize(2);
  oled.println(state.halted?"HALTED":state.delayMin?"BREAK":String("Now  ")+(state.current.length()?state.current:"----"));
  oled.setCursor(0,32);oled.println(String("Next ")+(state.next.length()?state.next:"----"));
  oled.setCursor(0,54);oled.setTextSize(1);
  if(!state.hardware)oled.print("Controls locked");
  else if(state.halted)oled.print("Hold HALT to resume");
  else oled.print(String("Missed: ")+(state.missed.length()?state.missed:"none"));
  oled.display();
}
void setupUnit(){
  Wire.begin(4,5);
  if(!oled.begin(SSD1306_SWITCHCAPVCC,0x3C,true,false)){
    Serial.println("Check OLED");while(true)delay(1000);
  }
  for(byte pin:pins)pinMode(pin,pin==16?INPUT:INPUT_PULLUP);
  if(strlen(CQ_ROOM_KEY)<16){Serial.println("Missing room key");while(true)delay(1000);}
  WiFi.mode(WIFI_STA);WiFi.setAutoReconnect(true);WiFi.begin(CQ_AP_NAME,CQ_AP_PASS);
  redraw();keys.attach_ms(10,sampleKeys);
}
void runUnit(){
  static bool releaseRequired=false;
  if(digitalRead(pins[HALT])==HIGH)releaseRequired=false;
  uint8_t key=pending;pending=0;
  const char *op="state";
  if(synced&&state.hardware&&millis()-lastRefresh<5000){
    if(key==5&&!state.halted){op="halt";releaseRequired=true;}
    else if(key==6&&state.halted&&!releaseRequired)op="unhalt";
    else if(!state.halted&&key>0&&key<=4){
      const char *names[]={"next","repeat","miss","recall"};
      if(key!=4||state.missed.length())op=names[key-1];
    }
  }
  if(!strcmp(op,"state")&&millis()-lastRefresh<400)return;
  // During a poll only accept keys if the observed room hasn't changed.
  int old=state.changes,epoch=state.epoch;
  if(strcmp(op,"state"))accepting=false;
  refreshQueue(op);
  // Preserve a halt pressed during a valid poll even when the display
  // revision changes. Never replay a button across controller sessions.
  if(!synced||!state.hardware||epoch!=state.epoch)pending=0;
  else if(old!=state.changes&&pending!=5)pending=0;
  accepting=synced&&state.hardware;
  redraw();
}
