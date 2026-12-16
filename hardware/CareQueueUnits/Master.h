#pragma once
#include <WebServer.h>
#include <Preferences.h>
#include "QueueCore.h"
#include "DisplayCounter.h"

namespace master {
const char* roomKey[3]=CQ_ROOM_KEYS;
const char* endpoint="https://carequeue-srp-live.grainycurl9.chatgpt.site/api/queue";
constexpr uint32_t signature=0x43513202;
WebServer local(80);
Preferences nv;
cq::State data={},draft={};
bool verified=false,fault=false,connected=false;
uint32_t lastCloud=0,seen[3]={},lastSend=0,lastRotate=0;
int showing=0;
QueueHandle_t outgoing,incoming;
struct Reply {int status; String body;};
bool inFlight=false;
bool live(){return connected&&millis()-lastCloud<12000;}
// In automatic operation only server-confirmed snapshots affect the OLED,
 // announcements and printer. Each slot keeps its ID across HTTP retries.
bool automatic=false;
struct Input {String id; cq::Op op; int rev; uint32_t started;};
Input inputs[6];
bool working(){return verified&&!fault&&(automatic?(live()&&millis()-lastSend<6000):data.allowed());}
bool pendingInput(){for(auto &x:inputs)if(x.id.length())return true;return false;}
bool submit(int r,cq::Op op){
  auto &x=inputs[r+(op==cq::Walk?3:0)];
  if(x.id.length()&&op!=cq::Halt)return false;
  char id[25];
  for(int i=0;i<3;i++)snprintf(id+i*8,9,"%08lx",(unsigned long)esp_random());
  x={String(id),op,data.rooms[r].revision,millis()};
  return true;
}
String textOf(uint16_t n){char out[5];cq::format(n,out);return String(out);}
bool save(){
  // One atomic NVS blob holds both the queue and unsent operations.
  if(nv.putBytes("snapshot",&draft,sizeof(draft))!=sizeof(draft)){
    fault=true;Serial.println("Storage unavailable. Locked.");return false;
  }
  data=draft;return true;
}
void signalRoom(int r){
  const auto &l=data.rooms[r];
  showing=r;lastRotate=millis();
  enqueueAudio(r,l.halted||l.delay?String(""):textOf(l.at(0)));
}
bool record(int r,cq::Op op,uint32_t order=0){
  if(!working())return false;
  if(automatic)return submit(r,op);
  draft=data;
  if(!draft.accept(r,op,order,onBackup()))return false;
  bool signal=draft.rooms[r].call!=data.rooms[r].call||
    draft.rooms[r].halted!=data.rooms[r].halted||draft.rooms[r].at(0)!=data.rooms[r].at(0);
  if(!save())return false;
  if(signal)signalRoom(r);
  if(op==cq::Walk){
    String t=textOf(data.log[data.count-1].token);
    Serial.printf("Walk-in %s, room 0%d\n",t.c_str(),4+r);
    if(!onBackup())printTicket(r,t);
  }
  return true;
}
bool readImage(JsonDocument &d){
  if(data.count||d["rooms"].size()!=3||!d["epoch"].is<int>())return false;
  const bool hw=d["mode"]=="hardware";
  if(!hw&&data.active&&!data.releasing)return false;
  if(hw&&d["epoch"].as<int>()<=data.epoch)return false;
  const bool persist=hw||data.active||data.releasing;
  draft={};draft.magic=signature;
  memcpy(draft.uid,data.uid,sizeof(draft.uid));
  draft.epoch=d["epoch"];draft.active=hw;
  for(int i=0;i<3;i++){
    JsonObject room=d["rooms"][i].as<JsonObject>();
    auto &l=draft.rooms[i];
    if(!room["list"].is<JsonArray>()||!room["missed"].is<JsonArray>()||
       room["list"].size()>cq::CAP||room["missed"].size()>cq::CAP||
       (hw&&room["list"].size()+room["missed"].size()>cq::CAP))return false;
    for(JsonVariant v:room["list"].as<JsonArray>()){
      uint16_t t=cq::parse(v|"");if(!t)return false;l.list[l.n++]=t;
    }
    for(JsonVariant v:room["missed"].as<JsonArray>()){
      uint16_t t=cq::parse(v|"");if(!t)return false;l.missed[l.m++]=t;
    }
    l.last=room["last"];l.call=room["call"];l.halted=room["halted"];
    l.revision=room["changes"];l.delay=room["delay"];
  }
  bool announce[3];
  for(int i=0;i<3;i++){
    auto &l=draft.rooms[i];auto &old=data.rooms[i];
    announce[i]=verified&&(l.call!=old.call||l.at(0)!=old.at(0)||l.halted!=old.halted||l.delay!=old.delay);
  }
  if(persist){if(!save())return false;}else data=draft;
  automatic=!hw&&d["autoV1"]==true;
  for(int i=0;i<6;i++){
    auto &x=inputs[i];
    if(!x.id.length())continue;
    if(!automatic){x.id="";continue;}
    const char *result=d["results"][x.id]|"";
    if(!*result)continue;
    if(x.op==cq::Walk&&cq::parse(result)&&!onBackup())printTicket(i%3,String(result));
    if(!strcmp(result,"expired")||!strcmp(result,"rejected"))Serial.println("Check queue before retrying");
    x.id="";
  }
  verified=true;
  for(int i=0;i<3;i++)if(announce[i])signalRoom(i);
  return true;
}
bool handleCloud(const String &payload){
  JsonDocument d;
  if(deserializeJson(d,payload))return false;
  if(d["rooms"].is<JsonArray>())return readImage(d);
  if(!data.active||d["mode"]!="hardware"||d["epoch"].as<int>()!=data.epoch||!d["ack"].is<uint32_t>())return false;
  draft=data;
  if(!draft.acknowledge(d["ack"].as<uint32_t>()))return false;
  // Button events may have been recorded while the HTTPS request was in flight.
  // Freeze only when all of those events have also been acknowledged.
  if(d["drain"]==true&&!draft.count)draft.releasing=true;
  if((draft.base!=data.base||draft.releasing!=data.releasing)&&!save())return false;
  verified=true;
  for(JsonVariant item:d["withdraw"].as<JsonArray>()){
    if(!working())break;
    draft=data;
    if(draft.withdraw(item[0]|-1,cq::parse(item[2]|""),item[1]|0U)&&!save())return false;
  }
  for(JsonVariant item:d["orders"].as<JsonArray>()){
    int room=item[0]|-1;
    uint32_t order=item[1]|0U;
    if(room>=0&&room<3&&order)record(room,cq::Online,order);
  }
  return true;
}
// Only this task touches TLS. Neither a slow handshake nor an absent router
// blocks the local doctor server, buttons, display or speaker.
void uplink(void*){
  WiFiClientSecure tls;tls.setCACert(CA_ROOTS);tls.setHandshakeTimeout(8);
  HTTPClient http;
  for(;;){
    String *body=nullptr;
    if(xQueueReceive(outgoing,&body,portMAX_DELAY)!=pdTRUE)continue;
    Reply *res=new Reply{0,""};
    if(WiFi.status()==WL_CONNECTED&&time(nullptr)>1700000000&&http.begin(tls,endpoint)){
      http.setConnectTimeout(4500);http.setTimeout(5500);http.setReuse(true);
      http.addHeader("Content-Type","application/json");
      res->status=http.POST(*body);
      if(res->status==200)res->body=http.getString();
      http.end();
    }
    delete body;xQueueSend(incoming,&res,portMAX_DELAY);
  }
}
void pump(){
  if(fault)return;
  Reply *res=nullptr;
  if(xQueueReceive(incoming,&res,0)==pdTRUE){
    inFlight=false;
    if(res->status==200&&handleCloud(res->body)){
      lastCloud=millis();connected=true;
    }else{
      connected=false;
      if(res->status==409||res->status==403||res->status==200){
        verified=false;
        Serial.printf("Hub sync rejected (%d). Check keys, ownership and journal.\n",res->status);
      }
    }
    delete res;
  }
  if(WiFi.status()!=WL_CONNECTED){connected=false;return;}
  // Send button events on the next available HTTPS request without
  // waiting for the normal heartbeat. Retries retain the same input IDs.
  if(inFlight||time(nullptr)<1700000000)return;
  if(!(automatic&&live()&&pendingInput())&&
     millis()-lastSend<(live()?(data.count||data.releasing?180U:1100U):2500U))return;
  JsonDocument b;
  b["key"]=CQ_DEVICE_KEY;b["op"]="sync";b["uid"]=data.uid;
  b["epoch"]=data.epoch;b["base"]=data.base;b["left"]=data.count;
  b["autoV1"]=true;
  auto commands=b["commands"].to<JsonArray>();
  if(automatic)for(int i=0;i<6;i++){
    auto &x=inputs[i];
    if(!x.id.length())continue;
    if(millis()-x.started>=6000){x.id="";Serial.println("Input timed out. Verify queue.");continue;}
    auto c=commands.add<JsonArray>();
    c.add(i%3);c.add(cq::names[x.op]);c.add(x.rev);c.add(x.id);
  }
  b["cancelV1"]=true;b["release"]=data.releasing;b["backup"]=onBackup();
  int mask=0;
  for(int i=0;i<3;i++)if(seen[i]&&millis()-seen[i]<2000)mask|=1<<i;
  b["doctors"]=mask;
  auto events=b["events"].to<JsonArray>();
  for(int i=0;i<data.count&&i<12;i++){
    const auto &e=data.log[i];auto j=events.add<JsonArray>();
    j.add(e.room);j.add(cq::names[e.op]);j.add(textOf(e.token));j.add(e.order);
  }
  String *body=new String();serializeJson(b,*body);
  if(xQueueSend(outgoing,&body,0)==pdTRUE)inFlight=true;else delete body;
  lastSend=millis();
}
void doctor(){
  if(local.client().localIP()!=WiFi.softAPIP()){
    local.send(403);return;
  }
  JsonDocument b;
  if(local.arg("plain").length()>500||deserializeJson(b,local.arg("plain"))){local.send(400);return;}
  int r=b["r"]|-1,epoch=b["epoch"]|-1,rev=b["rev"]|-1;
  String op=b["op"]|"",nonce=b["nonce"]|"";
  if(r<0||r>2||nonce.length()!=24||!sameMac(b["mac"]|"",macHex(signedFields(r,op,epoch,rev,nonce),roomKey[r]))){
    local.send(403);return;
  }
  seen[r]=millis();
  auto &l=data.rooms[r];
  if(op!="state"){
    cq::Op cmd=cq::Invalid;
    for(int i=cq::Next;i<=cq::Unhalt;i++)if(op==cq::names[i])cmd=(cq::Op)i;
    if(!working()||epoch!=data.epoch||rev!=l.revision||cmd==cq::Invalid||!record(r,cmd)){
      local.send(409);return;
    }
  }
  JsonDocument d;
  d["r"]=r;d["epoch"]=data.epoch;d["rev"]=l.revision;
  d["cloud"]=live();d["active"]=working();
  d["now"]=textOf(l.at(0));d["next"]=textOf(l.at(1));d["halted"]=l.halted;d["delay"]=l.delay;
  d["missed"]=textOf(l.m?l.missed[0]:0);
  String payload;serializeJson(d,payload);
  local.send(200,"text/plain",macHex(nonce+":"+payload,roomKey[r])+payload);
}
void monitor(){
  if(local.client().localIP()!=WiFi.softAPIP()){local.send(403);return;}
  String html=F("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><meta http-equiv=refresh content=3><title>CareQueue local</title><style>body{font:18px system-ui;color:#15364a;background:#f2f8f7;margin:6% auto;width:min(90%,520px)}section{padding:18px;margin:12px 0;background:white;border-radius:16px}strong{color:#007e73;font-size:1.6em}small{display:block;margin-top:8px}</style><h2>CareQueue · Local monitor</h2>");
  html+=working()?(live()?"Cloud connected":"Offline · Local operation active"):"Hardware controls locked";
  html+="<small>Pending sync · "+String(data.count)+"/128";
  html+=onBackup()?" · Backup power · Printer off</small>":" · Main power</small>";
  for(int i=0;i<3;i++){
    const auto &l=data.rooms[i];
    html+="<section>Room 0"+String(4+i)+" &nbsp; <strong>";
    html+=l.halted?"Halted":l.delay?"Break":l.n?textOf(l.at(0)):String("Idle");
    html+="</strong><small>Next "+textOf(l.at(1))+" · Waiting "+String(l.n?l.n-1:0)+" · Missed "+String(l.m)+"</small></section>";
  }
  local.sendHeader("Cache-Control","no-store");local.send(200,"text/html",html);
}
void begin(){
  setupDisplay();
  if(strlen(CQ_DEVICE_KEY)<16||!strlen(CQ_SSID)){fault=true;return;}
  for(int i=0;i<3;i++){
    if(strlen(roomKey[i])<16||!strcmp(roomKey[i],roomKey[(i+1)%3])){fault=true;return;}
  }
  if(!nv.begin("cq-master",false)){fault=true;return;}
  if(nv.isKey("snapshot")){
    if(nv.getBytes("snapshot",&data,sizeof(data))!=sizeof(data)||data.magic!=signature||
      data.count<0||data.count>cq::MAX_EVENTS){fault=true;return;}
  }else{
    draft.magic=signature;draft.epoch=-1;
    snprintf(draft.uid,sizeof(draft.uid),"%08lx%08lx",(unsigned long)esp_random(),(unsigned long)esp_random());
    if(!save())return;
  }
  WiFi.mode(WIFI_AP_STA);
  if(!WiFi.softAP(CQ_AP_NAME,CQ_AP_PASS,1,false,6)){fault=true;return;}
  local.on("/room",HTTP_POST,doctor);local.on("/",HTTP_GET,monitor);local.begin();
  WiFi.setAutoReconnect(true);WiFi.begin(CQ_SSID,CQ_PASS);
  configTime(0,0,"pool.ntp.org","time.google.com","time.cloudflare.com");
  outgoing=xQueueCreate(1,sizeof(String*));incoming=xQueueCreate(1,sizeof(Reply*));
  if(!incoming||!outgoing||xTaskCreate(uplink,"cloud",12288,nullptr,1,nullptr)!=pdPASS)fault=true;
}
void buttons(){
  static bool held[3]={true,true,true};
  static uint32_t changed[3]={};
  for(int i=0;i<3;i++){
    const bool down=digitalRead(ticketButtons[i])==LOW;
    if(down==held[i]){changed[i]=millis();continue;}
    if(millis()-changed[i]<50)continue;
    held[i]=down;changed[i]=millis();
    if(down&&working()&&!onBackup())record(i,cq::Walk);
  }
}
void run(){
  if(fault){digitalWrite(READY_LED,LOW);showToken(" OFF");delay(100);return;}
  buttons();local.handleClient();buttons();pump();
  digitalWrite(READY_LED,working()&&!onBackup()&&(!automatic||!pendingInput())?HIGH:LOW);
  if(millis()-lastRotate>3200){showing=(showing+1)%3;lastRotate=millis();}
  const auto &l=data.rooms[showing];
  String t=(!verified||(!data.active&&!live()))?" OFF":l.halted?"StoP":l.delay?"PA-S":l.n?textOf(l.at(0)):String("----");
  static String prev;
  if(prev!=t){showToken(t);prev=t;}
}
}
void setupUnit(){master::begin();if(master::fault)Serial.println("Check Config.h and NVS storage.");}
void runUnit(){master::run();}
