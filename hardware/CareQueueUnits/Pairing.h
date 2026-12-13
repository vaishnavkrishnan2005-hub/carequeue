#pragma once
// WPA2 plus room-specific HMAC. Fresh challenge for every response.
// Commands also carry the observed epoch and per-room revision.
String macHex(const String& text,const char *key){
  uint8_t out[32];
#ifdef ESP8266
  experimental::crypto::SHA256::hmac(text.c_str(),text.length(),key,strlen(key),out,sizeof(out));
#else
  const auto *md=mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  if(!md || mbedtls_md_hmac(md,(const unsigned char*)key,strlen(key),
             (const unsigned char*)text.c_str(),text.length(),out))return "";
#endif
  char hex[65];
  for(int i=0;i<32;i++)sprintf(hex+2*i,"%02x",out[i]);
  return String(hex);
}
bool sameMac(const String &a,const String &b){
  if(a.length()!=64||b.length()!=64)return false;
  byte diff=0;
  for(int i=0;i<64;i++)diff|=a[i]^b[i];
  return diff==0;
}
String signedFields(int room,const String &op,int epoch,int revision,const String &nonce){
  return String(room)+":"+op+":"+epoch+":"+revision+":"+nonce;
}
