"""Generate the speaker SD card files. Run with espeakng-loader==0.2.4 and ffmpeg."""
import ctypes as c
from pathlib import Path
import subprocess, zipfile
import espeakng_loader as ng
lib = ng.load_library()
rate = lib.espeak_Initialize(2, 0, str(Path(ng.get_data_path()).parent).encode(), 0)
assert rate>0
chunks=[]
@c.CFUNCTYPE(c.c_int, c.c_void_p,c.c_int,c.c_void_p)
def collect(p,n,event):
    if p and n: chunks.append(c.string_at(p,n*2))
    return 0
lib.espeak_SetSynthCallback(collect)
lib.espeak_SetParameter(1,148,0)
vocab = {
    'en': ['Token number', 'A','B','C',*'zero one two three four five six seven eight nine'.split(), *[f'Please go to room {i}.' for i in (4,5,6)]],
    'ml': ['ടോക്കൺ നമ്പർ','ഏ','ബി','സി',*'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒൻപത്'.split(), 'നാലാം നമ്പർ മുറിയിലേക്ക് വരൂ.', 'അഞ്ചാം നമ്പർ മുറിയിലേക്ക് വരൂ.', 'ആറാം നമ്പർ മുറിയിലേക്ക് വരൂ.'],
    'hi': ['टोकन नंबर','ए','बी','सी',*'शून्य एक दो तीन चार पाँच छह सात आठ नौ'.split(),*[f'कृपया कमरा नंबर {i} में आएं।' for i in ('चार','पाँच','छह')]]
}
with zipfile.ZipFile(Path(__file__).parent/'CareQueue-Voice.zip','w') as archive:
    for lang,(tag,words) in enumerate(vocab.items()):
        assert lib.espeak_SetVoiceByName(tag.encode())==0
        assert len(words)==17
        for off,text in enumerate(words):
            chunks.clear()
            b=text.encode()
            assert lib.espeak_Synth(b,len(b)+1,0,1,0,1,None,None)==0
            wav=b''.join(chunks)
            assert len(wav)>1000
            out=subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-f','s16le','-ar',str(rate),'-ac','1','-i','pipe:0','-af','silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.12','-ar','22050','-b:a','48k','-f','mp3','pipe:1'],input=wav,stdout=subprocess.PIPE,check=True).stdout
            assert len(out)>500
            archive.writestr(f'MP3/{lang*17+off+1:04d}.mp3',out)
