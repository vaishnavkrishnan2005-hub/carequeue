# Regenerate the bundled Malayalam speech with espeakng-loader==0.2.4 and FFmpeg.
import espeakng_loader as ng,ctypes as c, numpy as np,subprocess,json,base64,pathlib
lib=ng.load_library()
rate=lib.espeak_Initialize(2,0,str(pathlib.Path(ng.get_data_path()).parent).encode(),0)
assert rate>0 and lib.espeak_SetVoiceByName(b'ml')==0
lib.espeak_SetParameter(1,145,0)
chunks=[]
@c.CFUNCTYPE(c.c_int,c.c_void_p,c.c_int,c.c_void_p)
def cb(p,n,event):
 if p and n:chunks.append(c.string_at(p,n*2))
 return 0
lib.espeak_SetSynthCallback(cb)
names='പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒൻപത് പത്ത് പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊൻപത് ഇരുപത്'.split()
words={str(i):word for i,word in enumerate(names)}
words.update({str(i):word for i,word in enumerate('ഇരുപത്തൊന്ന് ഇരുപത്തിരണ്ട് ഇരുപത്തിമൂന്ന് ഇരുപത്തിനാല് ഇരുപത്തഞ്ച് ഇരുപത്തിയാറ് ഇരുപത്തിയേഴ് ഇരുപത്തിയെട്ട് ഇരുപത്തിയൊൻപത് മുപ്പത് മുപ്പത്തൊന്ന് മുപ്പത്തിരണ്ട് മുപ്പത്തിമൂന്ന് മുപ്പത്തിനാല് മുപ്പത്തഞ്ച് മുപ്പത്തിയാറ് മുപ്പത്തിയേഴ് മുപ്പത്തിയെട്ട് മുപ്പത്തിയൊൻപത് നാൽപ്പത് നാൽപ്പത്തൊന്ന് നാൽപ്പത്തിരണ്ട് നാൽപ്പത്തിമൂന്ന് നാൽപ്പത്തിനാല് നാൽപ്പത്തഞ്ച് നാൽപ്പത്തിയാറ് നാൽപ്പത്തിയേഴ് നാൽപ്പത്തിയെട്ട് നാൽപ്പത്തിയൊൻപത് അൻപത് അൻപത്തൊന്ന് അൻപത്തിരണ്ട് അൻപത്തിമൂന്ന് അൻപത്തിനാല് അൻപത്തഞ്ച് അൻപത്തിയാറ് അൻപത്തിയേഴ് അൻപത്തിയെട്ട് അൻപത്തിയൊൻപത് അറുപത്'.split(),21)})
words.update(dict(A='ഏ',B='ബി',C='സി',token='ടോക്കൺ നമ്പർ',ahead='നിങ്ങളുടെ മുന്നിലുള്ളവരുടെ എണ്ണം',wait='കാത്തിരിപ്പ് സമയം ഏകദേശം',minutes='മിനിറ്റ്',turn='ഇപ്പോൾ നിങ്ങളുടെ ഊഴമാണ്.',room4='നാലാം നമ്പർ മുറിയിലേക്ക് വരൂ.',room5='അഞ്ചാം നമ്പർ മുറിയിലേക്ക് വരൂ.',room6='ആറാം നമ്പർ മുറിയിലേക്ക് വരൂ.',missed='നിങ്ങളുടെ ഊഴം കഴിഞ്ഞു. വീണ്ടും ചേരാൻ കൗണ്ടറിൽ അറിയിക്കുക.',done='പരിശോധന കഴിഞ്ഞു. നന്ദി.',pause='ഡോക്ടർ ഇടവേളയിലാണ്.',near='ദയവായി സമീപത്ത് കാത്തിരിക്കുക.',enabled='ശബ്ദ അറിയിപ്പുകൾ പ്രവർത്തിക്കുന്നു.'))
words['halt']='ക്യൂ താൽക്കാലികമായി നിർത്തിവച്ചു. അറിയിപ്പ് വരുന്നതുവരെ കാത്തിരിക്കുക.'
samples=bytearray(); offsets={}
for k,v in words.items():
 chunks.clear()
 b=v.encode()
 assert lib.espeak_Synth(b,len(b)+1,0,1,0,1,None,None)==0
 a=np.frombuffer(b''.join(chunks),dtype=np.int16).astype(float)
 idx=np.where(abs(a)>120)[0]
 assert len(idx)>20,k
 a=a[max(0,idx[0]-500):idx[-1]+1200]
 a=(a*26500/max(abs(a))).astype('<i2')
 samples.extend(bytes(int(rate*.09)*2))
 offsets[k]=[round(len(samples)/2/rate-.03,4),round(len(a)/rate+.066,4)]
 samples.extend(a.tobytes())
samples.extend(bytes(rate))
mp3=subprocess.run(['ffmpeg','-loglevel','error','-f','s16le','-ar',str(rate),'-i','pipe:0','-ar','22050','-b:a','32k','-y','../ml.mp3'],input=samples,check=True)
audio=pathlib.Path('../ml.mp3').read_bytes()
print(rate,len(audio),len(words),offsets['20'],offsets['60'])
pathlib.Path('src/ml.json').write_text(json.dumps(dict(offsets=offsets,mp3=base64.b64encode(audio).decode())))
