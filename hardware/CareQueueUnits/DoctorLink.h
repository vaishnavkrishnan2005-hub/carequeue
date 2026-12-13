#pragma once
static_assert(CQ_ROOM>=0&&CQ_ROOM<3,"Room must be 0, 1 or 2");
struct RoomView {
  int epoch=-1,changes=0,delayMin=0;
  bool hardware=false,halted=false,cloud=false;
  String current,next,missed;
};
RoomView state;
bool synced=false;
unsigned long lastRefresh=0;
int lastStatus=0;
void refreshQueue(const char *op){
  synced=false;lastStatus=0;
  if(WiFi.status()==WL_CONNECTED){
    char raw[25];
    for(int i=0;i<3;i++)sprintf(raw+i*8,"%08lx",(unsigned long)ESP.random());
    String nonce(raw);
    JsonDocument req;
    req["r"]=CQ_ROOM;req["op"]=op;req["epoch"]=state.epoch;req["rev"]=state.changes;
    req["nonce"]=nonce;
    req["mac"]=macHex(signedFields(CQ_ROOM,op,state.epoch,state.changes,nonce),CQ_ROOM_KEY);
    String body;serializeJson(req,body);
    WiFiClient socket;
    HTTPClient http;
    http.setTimeout(1300);
    if(http.begin(socket,"http://192.168.4.1/room")){
      http.addHeader("Content-Type","application/json");
      lastStatus=http.POST(body);
      if(lastStatus==200){
        String answer=http.getString();
        String payload=answer.substring(64);
        JsonDocument d;
        if(sameMac(answer.substring(0,64),macHex(nonce+":"+payload,CQ_ROOM_KEY))&&
           !deserializeJson(d,payload)&&d["r"].as<int>()==CQ_ROOM){
          state.epoch=d["epoch"];state.changes=d["rev"];
          state.halted=d["halted"];state.delayMin=d["delay"];
          state.hardware=d["active"];state.cloud=d["cloud"];
          state.current=d["now"]|"";state.next=d["next"]|"";state.missed=d["missed"]|"";
          synced=true;
        }
      }
      http.end();
    }
  }
  lastRefresh=millis();
}
