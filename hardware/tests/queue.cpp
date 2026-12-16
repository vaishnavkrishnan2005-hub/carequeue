// Desktop test of the production ESP32 transition rules, without a Wi-Fi board.
#include "../CareQueueUnits/QueueCore.h"
#include <assert.h>
#include <iostream>
using namespace cq;
int main(){
  State w={}; w.active=true;
  assert(w.accept(0,Walk)&&w.accept(0,Online,1));
  assert(w.withdraw(0,2,2)&&w.rooms[0].n==1&&w.log[2].op==Cancel);
  assert(!w.withdraw(0,2,2));
  assert(w.withdraw(0,1,3)&&w.log[3].op==Kept);
  assert(w.accept(0,Miss)&&w.withdraw(0,1,4)&&!w.rooms[0].m);
  assert(w.accept(0,Walk)&&w.rooms[0].at(0)==3);
  State s={};
  assert(!s.accept(0,Next));
  s.active=true;
  for(int r=0;r<3;r++){
    Room &l=s.rooms[r];
    int start=r==0?12:r==1?8:4;l.n=r==0?7:r==1?3:5;
    for(int i=0;i<l.n;i++)l.list[i]=r*1000+start+i;
    l.last=start+l.n-1;
  }
  assert(parse("C009")==2009 && parse("D023")==0);
  assert(!s.accept(0,Walk,0,true)); // primary power lost
  assert(s.accept(0,Walk)&&s.log[0].token==19);
  assert(s.accept(0,Online,1)&&s.log[1].token==20);
  assert(!s.accept(0,Online,1));
  assert(s.accept(1,Miss)&&s.rooms[1].at(0)==1009);
  assert(s.accept(1,Recall)&&s.rooms[1].at(1)==1008);
  assert(s.accept(2,Halt)&&!s.accept(2,Next));
  assert(s.accept(0,Repeat)&&s.rooms[0].at(0)==12);
  assert(s.accept(0,Next)&&s.rooms[0].at(0)==13);
  assert(s.accept(2,Unhalt)&&s.accept(2,Next));
  assert(s.rooms[2].at(0)==2005&&s.rooms[1].at(0)==1009);
  State restored;memcpy(&restored,&s,sizeof(s));
  assert(!restored.acknowledge(12));
  assert(restored.acknowledge(2)&&restored.log[0].op==Miss);
  assert(restored.acknowledge(2)&&restored.count==7);
  assert(restored.acknowledge(9)&&restored.count==0);
  restored.releasing=true;assert(!restored.accept(1,Next));
  restored.releasing=false;
  for(int i=0;i<MAX_EVENTS;i++)assert(restored.accept(i%3,Repeat));
  assert(!restored.accept(0,Walk)&&restored.rooms[0].last==20);
  assert(restored.acknowledge(9+MAX_EVENTS));
  while(!restored.rooms[2].full())assert(restored.accept(2,Walk));
  assert(!restored.accept(2,Walk));
  assert(restored.accept(2,Online,4)&&restored.log[restored.count-1].op==Full);
  for(int i=0;i<10;i++)assert(restored.accept(2,Miss)&&restored.accept(2,Recall));
  std::cout<<"Local transitions, restart image, capacity, power and journal passed. "<<sizeof(State)<<" bytes per image.\n";
}
