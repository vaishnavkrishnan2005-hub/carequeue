#pragma once
#include <HardwareSerial.h>
// One classic ESP32 DevKit drives two physical modules. Both UARTs are TX-only.
const byte DIN_PIN=23, CLOCK_PIN=18, CS_PIN=19, MP3_TX=17, MP3_BUSY=32;
const byte TICKET_TX=25, WALK_IN=26, POWER_OK=27, READY_LED=33;
HardwareSerial player(1),printer(2);
bool onBackup(){return digitalRead(POWER_OK)!=LOW;}
volatile bool pressed=false,enabled=false;
volatile uint32_t lastPress=0;
void IRAM_ATTR walkButton(){
  uint32_t t=millis();
  if(enabled&&t-lastPress>400){pressed=true;lastPress=t;}
}
// Each 5 x 7 glyph occupies one 8 x 8 MAX7219 tile.
const char chars[]="0123456789ABCHLPStroFO- ";
const byte glyph[][5]={
 {62,81,73,69,62},{0,66,127,64,0},{98,81,73,73,70},{34,65,73,73,54},
 {24,20,18,127,16},{39,69,69,69,57},{60,74,73,73,48},{1,113,9,5,3},
 {54,73,73,73,54},{6,73,73,41,30},{126,9,9,9,126},{127,73,73,73,54},
 {62,65,65,65,34},{127,8,8,8,127},{127,64,64,64,64},{127,9,9,9,6},
 {38,73,73,73,50},{4,63,68,64,32},{124,8,4,4,8},{56,68,68,68,56},
 {127,9,9,9,1},{62,65,65,65,62},{8,8,8,8,8},{0,0,0,0,0}
};
void writeRow(byte address,byte a,byte b,byte c,byte d){
  byte values[]={a,b,c,d};
  digitalWrite(CS_PIN,LOW);
  for(byte i=0;i<4;i++){
    shiftOut(DIN_PIN,CLOCK_PIN,MSBFIRST,address);
    shiftOut(DIN_PIN,CLOCK_PIN,MSBFIRST,values[CQ_FLIP_MATRIX?3-i:i]);
  }
  digitalWrite(CS_PIN,HIGH);
}
void allTiles(byte reg,byte val){writeRow(reg,val,val,val,val);}
void showToken(String t){
  byte tiles[4][8]={};
  for(int j=0;j<4;j++){
    char ch=j<(int)t.length()?t[j]:' ';
    const char *glyphPtr=strchr(chars,ch);
    if(!glyphPtr)continue;
    for(int x=0;x<5;x++)for(int y=0;y<7;y++){
      if(!(glyph[glyphPtr-chars][x]&(1<<y)))continue;
      int dx=x+1,dy=y;
      for(int k=0;k<CQ_ROTATE_MATRIX;k++){int tmp=dx;dx=7-dy;dy=tmp;}
      tiles[j][dy]|=1<<(7-dx);
    }
  }
  for(int i=0;i<8;i++)writeRow(i+1,tiles[0][i],tiles[1][i],tiles[2][i],tiles[3][i]);
}
// DFPlayer Mini serial protocol, no acknowledgment. BUSY is low during playback.
void mp3Command(byte command,uint16_t param){
  byte frame[]={0x7e,0xff,6,command,0,byte(param>>8),byte(param),0,0,0xef};
  uint16_t checksum=0;
  for(int i=1;i<=6;i++)checksum-=frame[i];
  frame[7]=checksum>>8;frame[8]=checksum;
  player.write(frame,sizeof(frame));
}
struct CallAudio{char token[5];};
QueueHandle_t calls;
void enqueueAudio(const String &id){
  CallAudio a={};
  id.toCharArray(a.token,sizeof(a.token));
  xQueueOverwrite(calls,&a);
}
bool waitForBusy(bool low,int ms){
  while(ms>0){
    if(uxQueueMessagesWaiting(calls))return false;
    if((digitalRead(MP3_BUSY)==LOW)==low)return true;
    delay(10);ms-=10;
  }
  return false;
}
void speakerTask(void*){
  delay(1400);mp3Command(6,18);delay(150);
  for(;;){
    CallAudio a;
    if(xQueueReceive(calls,&a,portMAX_DELAY)!=pdTRUE)continue;
    mp3Command(0x16,0);delay(110);
    if(strlen(a.token)!=4)continue;
    int clips[]={1,a.token[0]-'A'+2,a.token[1]-'0'+5,a.token[2]-'0'+5,a.token[3]-'0'+5,15+CQ_ROOM};
    bool ok=true;
    for(int lang=0;ok&&lang<3;lang++){
      if(!(CQ_VOICE_MASK&(1<<lang)))continue;
      for(int clip:clips){
        if(uxQueueMessagesWaiting(calls)){ok=false;break;}
        mp3Command(0x12,17*lang+clip);
        if(!waitForBusy(true,1600)||!waitForBusy(false,5500)){ok=false;break;}
        delay(110);
      }
    }
  }
}
void printTicket(const String &id){
  if(id.length()!=4||onBackup())return;
  const byte init[]={27,64,27,97,1};
  const byte big[]={29,33,17},normal[]={29,33,0};
  printer.write(init,sizeof(init));
  printer.println("CareQueue - SRP DEMO");
  printer.printf("Room 0%d\n\n",4+CQ_ROOM);
  printer.write(big,sizeof(big));printer.println(id);printer.write(normal,sizeof(normal));
  printer.println("\nWalk-in token\nCheck the waiting display\n\n\n");
  printer.flush();
}
int priorCall=-1,priorRound=-1;
bool stopped=true;
void setupUnit(){
  pinMode(READY_LED,OUTPUT);digitalWrite(READY_LED,LOW);
  pinMode(POWER_OK,INPUT_PULLUP);pinMode(WALK_IN,INPUT_PULLUP);pinMode(MP3_BUSY,INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(WALK_IN),walkButton,FALLING);
  pinMode(CS_PIN,OUTPUT);pinMode(DIN_PIN,OUTPUT);pinMode(CLOCK_PIN,OUTPUT);
  digitalWrite(CS_PIN,HIGH);
  allTiles(15,0);allTiles(9,0);allTiles(11,7);allTiles(10,1);allTiles(12,1);
  showToken("----");
  // Explicit unused RX pins leave both TX paths independent.
  player.begin(9600,SERIAL_8N1,16,MP3_TX);
  printer.begin(CQ_PRINTER_BAUD,SERIAL_8N1,34,TICKET_TX);
  calls=xQueueCreate(1,sizeof(CallAudio));
  if(calls)xTaskCreate(speakerTask,"voice",4096,nullptr,1,nullptr);
}
void runUnit(){
  static bool backup=true;
  const bool powerChanged=backup!=onBackup();
  backup=onBackup();
  if(backup){enabled=false;pressed=false;digitalWrite(READY_LED,LOW);}
  bool issue=pressed&&enabled&&!backup&&synced&&state.hardware&&millis()-lastRefresh<5000;
  if(!issue&&!powerChanged&&millis()-lastRefresh<1100)return;
  if(issue){enabled=false;pressed=false;digitalWrite(READY_LED,LOW);}
  int seenEpoch=state.epoch;
  refreshQueue(issue?"issue":"state",backup);
  if(!synced||!state.hardware||state.epoch!=seenEpoch)pressed=false;
  if(synced&&issue&&state.ticket.length()){
    Serial.printf("Confirmed walk-in %s\n",state.ticket.c_str());
    if(!onBackup())printTicket(state.ticket);
    else Serial.println("Power changed. Use staff desk to recover the confirmed number.");
  }
  const bool paused=!synced||state.halted||state.delayMin||!state.current.length();
  String display=!synced?" OFF":state.halted?"StoP":state.delayMin?"PA-S":state.current.length()?state.current:"----";
  showToken(display);
  if(calls){
    if(paused&&!stopped)enqueueAudio("");
    else if(!paused&&(priorCall!=state.call||priorRound!=state.round||stopped))enqueueAudio(state.current);
  }
  stopped=paused;
  if(synced){priorCall=state.call;priorRound=state.round;}
  enabled=synced&&state.hardware&&!onBackup();
  digitalWrite(READY_LED,enabled?HIGH:LOW);
}
