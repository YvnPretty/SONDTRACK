"""Genera el acompañamiento original de City Lights a 120 bpm."""
import math, array, wave, random
from pathlib import Path
rate=22050
mix=[0.]*(rate*44)
rng=random.Random(23)
def note(start,midi,duration,level,decay):
    begin=int(start*rate)
    w=math.tau*440*2**((midi-69)/12)/rate
    for i in range(min(int(rate*duration),len(mix)-begin)):
        env=min(1,i/240,(duration*rate-i)/1200)*math.exp(-decay*i/rate)
        mix[begin+i]+=level*env*(math.sin(w*i)+.21*math.sin(2.002*w*i))
for bar,root in enumerate([48,55,57,53]*5+[48,48]):
    t=bar*2
    chord=[root,root+(3 if root==57 else 4),root+7,root+12]
    for j in (0,1,1.5): note(t+j,root-12,.65,.19,3)
    for j in range(8):
        a=t+j/4
        note(a,chord[[0,2,1,2,3,2,1,2][j]]+12,.88,.107,4)
        for i in range(1900):
            x=i/rate
            mix[int(a*rate)+i]+=math.exp(-55*x)*rng.uniform(-1,1)*(.14 if j in (2,6) else .031)
        if j in (0,4):
            for i in range(4400):
                x=i/rate
                mix[int(a*rate)+i]+=.31*math.sin(math.tau*(51*x+2*(1-math.exp(-35*x))))*math.exp(-19*x)
    for j,k in enumerate([2,3,2,1] if bar%2==0 else [1,2,1,0]):
        note(t+j*.5,chord[k]+12,.58,.10,2)
with wave.open(str(Path(__file__).with_name('City Lights.wav')),'wb') as f:
    f.setparams((1,2,rate,0,'NONE',''))
    f.writeframes(array.array('h',(int(30000*math.tanh(x)*min(1,(len(mix)-i)/rate)) for i,x in enumerate(mix))).tobytes())
