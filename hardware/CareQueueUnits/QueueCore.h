#pragma once
#include <stdint.h>
#include <string.h>
#include <stdio.h>
// Independent of Arduino so exactly these rules can also run on the test host.
namespace cq {
constexpr int ROOMS=3,CAP=64,MAX_EVENTS=128;
enum Op:uint8_t {Walk,Online,Next,Miss,Repeat,Recall,Halt,Unhalt,Full,Cancel,Kept,Invalid};
static const char *const names[]={"walk","online","next","miss","repeat","recall","halt","unhalt","full","cancel","kept"};
inline uint16_t parse(const char *s){
  if(!s||strlen(s)!=4||s[0]<'A'||s[0]>'C')return 0;
  int v=0;
  for(int i=1;i<4;i++){if(s[i]<'0'||s[i]>'9')return 0;v=v*10+s[i]-'0';}
  return v?(s[0]-'A')*1000+v:0;
}
inline void format(uint16_t token,char out[5]){
  if(!token||token>=3000){out[0]=0;return;}
  out[0]='A'+token/1000;out[1]='0'+token/100%10;
  out[2]='0'+token/10%10;out[3]='0'+token%10;out[4]=0;
}
struct Room {
  uint16_t list[CAP],missed[CAP],last;
  uint8_t n,m,delay;
  bool halted;
  int revision,call;
  uint16_t at(int i)const{return i<n?list[i]:0;}
  bool full()const{return last>=999||n+m>=CAP;}
};
struct Event{uint32_t order;uint16_t token;uint8_t room;Op op;};
struct State{
  uint32_t magic;
  char uid[17];
  int epoch;
  bool active,releasing;
  Room rooms[ROOMS];
  uint32_t base;
  int count;
  Event log[MAX_EVENTS];
  bool allowed()const{return active&&!releasing&&count<MAX_EVENTS;}
  bool accept(int r,Op op,uint32_t order=0,bool backup=false){
    if(!allowed()||r<0||r>=ROOMS||op>=Full)return false;
    Room &l=rooms[r];
    uint16_t token=l.at(0);
    if(op==Walk||op==Online){
      if(op==Walk&&(backup||order))return false;
      if(op==Online){
        if(!order)return false;
        for(int i=0;i<count;i++)if(log[i].order==order)return false;
      }
      if(l.full()){
        if(op==Walk)return false;
        op=Full;token=0;
      }else{
        token=r*1000+ ++l.last;
        l.list[l.n++]=token;
        if(l.n==1){l.revision++;if(!l.halted)l.call++;}
      }
    }else{
      if(l.halted!=(op==Unhalt))return false;
      if(op==Halt||op==Unhalt){
        l.halted=op==Halt;
        if(!l.halted&&l.n)l.call++;
      }else if(op==Recall){
        if(!l.m)return false;
        token=l.missed[0];
        --l.m;memmove(l.missed,l.missed+1,l.m*sizeof(uint16_t));
        if(l.n>1)memmove(l.list+2,l.list+1,(l.n-1)*sizeof(uint16_t));
        l.list[l.n?1:0]=token;
        if(!l.n)l.call++;
        l.n++;
      }else{
        if(!l.n)return false;
        if(op!=Repeat){
          if(op==Miss)l.missed[l.m++]=token;
          --l.n;memmove(l.list,l.list+1,l.n*sizeof(uint16_t));
        }
        if(l.n)l.call++;
      }
      l.revision++;
    }
    log[count++]={order,token,(uint8_t)r,op};
    return true;
  }
  bool withdraw(int r,uint16_t token,uint32_t order){
    if(!allowed()||r<0||r>=ROOMS||!token||!order)return false;
    for(int i=0;i<count;i++)if(log[i].order==order)return false;
    Room &l=rooms[r];
    auto remove=[token](uint16_t *a,uint8_t &n,int start){
      for(int i=start;i<n;i++)if(a[i]==token){
        --n;memmove(a+i,a+i+1,(n-i)*sizeof(uint16_t));return true;
      }
      return false;
    };
    bool removed=remove(l.list,l.n,1)||remove(l.missed,l.m,0);
    if(removed)l.revision++;
    log[count++]={order,token,(uint8_t)r,removed?Cancel:Kept};
    return true;
  }
  bool acknowledge(uint32_t next){
    if(next<base||next>base+(uint32_t)count)return false;
    count-=next-base;
    memmove(log,log+(next-base),count*sizeof(Event));base=next;
    return true;
  }
};
static_assert(sizeof(State)<2450,"Keep snapshot small enough for NVS");
}
