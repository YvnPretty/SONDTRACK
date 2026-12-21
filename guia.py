"""Guía hablada local a partir de una letra LRC. Solo Windows."""
import json, math, os, re, subprocess, tempfile, wave, io
from pathlib import Path

# El texto se lee como datos y se sintetiza como texto plano, sin SSML.
ENGINE = r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$sp=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices=@($sp.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'en'})
if(!$voices.Count){exit 5}
$sp.SelectVoice($voices[0].VoiceInfo.Name)
$fmt=New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
$lines=Get-Content -Raw -Encoding UTF8 -LiteralPath 'texto.json' | ConvertFrom-Json
$i=0
foreach($line in $lines){
 $path=Join-Path (Get-Location) ("v$i.wav")
 $rate=[int]$line.rate
 for($j=0;$j -lt 4;$j++){
   $sp.Rate=$rate
   $sp.SetOutputToWaveFile($path,$fmt)
   $sp.Speak([string]$line.words)
   $sp.SetOutputToNull()
   $seconds=((Get-Item -LiteralPath $path).Length-44)/44100
   if($seconds -lt ($line.slot+0.15) -or $rate -ge 10){break}
   $rate=[Math]::Min(10,[int]($rate+[Math]::Max(1,[Math]::Ceiling(5*($seconds/$line.slot-1)))))
 }
 $i++
}
$sp.Dispose()
"""
RATE=22050
def render(lyrics,duration):
    if not 1<duration<=900: raise ValueError('La guía admite pistas de hasta 15 minutos.')
    offset=re.search(r'\[offset:\s*([+-]?\d+)\]',lyrics,re.I)
    shift=float(offset[1])/1000 if offset else 0
    entries={}
    for row in lyrics.splitlines():
        text=re.sub(r'\[[^\]]*\]|<[^>]*>|[()♪♫]','',row).strip()
        for m,s,f in re.findall(r'\[(\d+):([0-5]?\d)(?:[.:](\d{1,3}))?\]',row):
            at=max(0,60*int(m)+int(s)+float('0.'+f)-shift)
            if at<duration and (text or at not in entries): entries[at]=text
    marks=sorted(entries)
    pieces=[]
    for start,end in zip(marks,marks[1:]+[duration]):
        words=entries[start]
        if not re.search('[a-zA-Z]',words) or end-start<.22: continue
        slot=min(end-start-.05,12)
        speed=len(words.split())/slot
        pieces.append(dict(start=start,slot=slot,words=words,rate=max(-3,min(6,round((speed-2.85)*2.4)))))
    if not pieces:raise ValueError('Necesitas una letra en inglés con tiempos LRC.')
    if len(pieces)>400 or sum(len(x['words']) for x in pieces)>14000:raise ValueError('Letra demasiado larga.')
    with tempfile.TemporaryDirectory(prefix='brisa-') as tmp:
        root=Path(tmp)
        (root/'texto.json').write_text(json.dumps(pieces),'utf8')
        exe=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        result=subprocess.run([str(exe),'-NoProfile','-NonInteractive','-Command',ENGINE],
            cwd=tmp,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW,timeout=180)
        if result.returncode:
            raise ValueError('Se necesita una voz en inglés de Windows.' if result.returncode==5 else 'Windows no pudo sintetizar la guía.')
        samples=bytearray(2*int(RATE*duration))
        for i,p in enumerate(pieces):
            with wave.open(str(root/f'v{i}.wav')) as src:
                assert src.getparams()[:3]==(1,2,RATE)
                data=bytearray(src.readframes(src.getnframes()))
            buf=memoryview(data).cast('h')
            lo=next((k for k,n in enumerate(buf) if abs(n)>160),0)
            lo=max(0,lo-330)
            buf=buf[lo:lo+int(p['slot']*RATE)]
            for k in range(min(400,len(buf))):
                buf[-1-k]=int(buf[-1-k]*k/400)
            start=2*int(p['start']*RATE)
            samples[start:start+len(buf)*2]=buf.cast('B')
        out=io.BytesIO()
        with wave.open(out,'wb') as dest:
            dest.setparams((1,2,RATE,0,'NONE',''))
            dest.writeframes(samples)
        return out.getvalue()
