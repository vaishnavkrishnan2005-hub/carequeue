// CareQueue USB kiosk | Classic ESP32 DevKit, SSD1306 I2C, 4x4 keypad
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Keypad.h>

Adafruit_SSD1306 oled(128,64,&Wire,-1);
char keys[4][4]={{'1','2','3','A'},{'4','5','6','B'},{'7','8','9','C'},{'*','0','#','D'}};
byte rows[4]={13,14,25,26}, cols[4]={27,32,33,23};
Keypad pad(makeKeymap(keys),rows,cols,4,4);
char prefix='A';
String digits="",input="",prev="";
bool tracking=false;
unsigned long requested=0,lastReply=0;

void show(String msg){
 if(msg==prev)return;
 prev=msg;
 oled.clearDisplay();
 oled.setTextColor(SSD1306_WHITE);
 oled.setTextSize(1);
 oled.setTextWrap(false);
 for(int row=0;row<4;row++){
  int end=msg.indexOf('|');
  oled.setCursor(3,4+row*15);
  oled.print(end<0?msg:msg.substring(0,end));
  if(end<0)break;
  msg=msg.substring(end+1);
 }
 oled.display();
}
void prompt(){
 show(String("ENTER TOKEN|")+prefix+digits+"|A B C  Choose letter|* Clear    # Check");
}
String tokenID(){return String(prefix)+String("000").substring(digits.length())+digits;}
void request(){
 requested=millis();
 Serial.println("CQ:"+tokenID());
}
void setup(){
 Serial.begin(115200);
 Wire.begin(21,22);
 if(!oled.begin(SSD1306_SWITCHCAPVCC,0x3C))while(true)delay(500);
 prompt();
}
void loop(){
 char k=pad.getKey();
 if(k){
  if(k=='#'&&digits.length()){
   tracking=true;lastReply=millis();show("Checking...");request();
  }else if(k!='#'){
   if(tracking)digits="";
   tracking=false;
   if(k>='A'&&k<='C'){prefix=k;digits="";}
   if(k>='0'&&k<='9'&&digits.length()<3)digits+=k;
   if(k=='*')digits="";
   if(k=='D'&&digits.length())digits.remove(digits.length()-1);
   prompt();
  }
 }
 while(Serial.available()){
  char c=Serial.read();
  if(c=='\n'){
   if(tracking&&(input.startsWith("CQ:"+tokenID()+" ")||input.startsWith("CQ:TOKEN NOT FOUND|"))){
    show(input.substring(3));lastReply=millis();
   }
   input="";
  }else if(c!='\r'&&input.length()<100)input+=c;
 }
 if(tracking&&millis()-requested>1200)request();
 if(tracking&&millis()-lastReply>5000)show("No queue link|Check USB and kiosk|* Clear");
 delay(5);
}
