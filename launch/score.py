"""Press • 18 bars at 120 bpm. Write an interleaved stereo mix to stdout."""
import math
import sys
import wave
import numpy as np

rate = 48000
rng = np.random.default_rng(17)
bus = np.zeros((36 * rate, 2))
tau = 2 * math.pi


def mix(at, signal, gain, pan=0):
    p = round(at * rate)
    count = min(len(bus) - p, len(signal))
    if count > 0:
        angle = (pan + 1) * math.pi / 4
        bus[p:p+count] += gain * signal[:count, None] * [math.cos(angle), math.sin(angle)]


def seconds(duration):
    return np.arange(round(duration * rate)) / rate


def play(at, note, duration, voice, gain, pan=0):
    t = seconds(duration)
    f = 440 * 2 ** ((note - 69) / 12)
    phase = tau * f * t
    if voice == 'keys':
        # A struck tine and a softer vibrating pickup.
        signal = np.sin(phase + 1.22 * np.sin(phase * 2.003) * np.exp(-9*t))
        signal += .34 * np.sin(phase * 1.002 + .2) + .08 * np.sin(phase * 3)
        signal *= (1 - np.exp(-270*t)) * np.exp(-3*t)
    elif voice == 'bass':
        signal = np.tanh(1.7*np.sin(phase) + .4*np.sin(phase*2) + .28*np.sin(phase*3)*np.exp(-12*t))
        signal *= np.exp(-1.7*t) * (1-np.exp(-180*t))
    else:
        # Plucked string, with higher partials muted faster than the fundamental.
        signal = sum(np.sin(phase*k*(1+.000039*k*k)) * np.exp(-(3+k*1.4)*t)
                     * np.sin(k*.82)/k for k in range(1, 12))
        signal *= 1 - np.exp(-800*t)
        mix(at+.375, signal, gain*.23, -.55)
        mix(at+.75, signal, gain*.105, .63)
    signal *= np.minimum(1, (duration-t)*27)
    mix(at, signal, gain, pan)


def beat(at, kind, g=1, pan=0):
    t = seconds(.54)
    noise = rng.normal(size=len(t))
    metal = np.diff(noise, prepend=0)
    if kind == 'kick':
        signal = np.sin(tau*(50*t+3.35*(1-np.exp(-42*t))))*np.exp(-8.4*t)
        signal += .18*noise*np.exp(-250*t)
        mix(at, signal, g*.65)
    elif kind == 'clap':
        body = np.sin(tau*(177*t+.93*(1-np.exp(-85*t))))*np.exp(-25*t)
        tail = np.convolve(noise, [.3,.4,.3], 'same')*np.exp(-17*t)
        snap = np.sum([metal*np.exp(-110*np.maximum(0,t-offset))*(t>=offset)
                       for offset in [0,.009,.021]], axis=0)
        mix(at, body+.56*tail+.17*snap, .28*g, pan)
    elif kind == 'hat':
        mix(at, metal*np.exp(-66*t), g*.064, pan)
    else:
        mix(at, metal*np.exp(-20*t), g*.042, pan)


chords = [(38, [53,57,60,64]), (34, [53,57,60,62]), (41, [53,57,60,67]), (36, [52,55,59,62])]
hook = [(0,74), (.375,77), (.75,81), (1.25,79), (1.625,76), (2,74),
        (2.625,72), (3,69), (3.25,72), (3.75,74)]
for bar in range(18):
    start = 2*bar
    root, notes = chords[(bar-2)%4 if 2 <= bar <= 15 else 0]
    if bar in [0,1]:
        for step in range(8 if not bar else 4):
            beat(start+step*.25, 'hat', .64 if step%2==0 else .3, .18)
            play(start+step*.25, notes[step%4]+12, .38, 'keys', .125, -.22+.06*step)
        for step in ([0,.75,1.5] if not bar else [0]):
            beat(start+step,'kick',.9)
            play(start+step, root, .45, 'bass', .22)
        if bar:
            beat(start,'clap',1)
        continue
    if bar >= 16:
        if bar == 16:
            beat(start,'kick')
            play(start,38,1.65,'bass',.32)
            for i,n in enumerate(notes):
                play(start+i*.038,n,1.86,'keys',.107,(i-2)*.3)
            for i,n in enumerate([69,74,77,81,86]):
                play(start+i*.245,n,1.4,'pick',.255)
        else:
            for i,n in enumerate([50,57,64,69,74]):
                play(start+i*.026,n,1.84,'keys',.085,(i-2)*.23)
        continue
    light = bar in [10,11,12]
    for step in ([0,1.25] if light else [0,.75,1.25,1.875] if bar%2 else [0,.75,1.5]):
        beat(start+step,'kick',.93)
    for step in [.5,1.5]:
        beat(start+step,'clap',.78 if light else .94,.06)
    for step in range(16):
        if light and step%2:
            continue
        beat(start+.125*step+.011*(step%2),'hat',[.48,.2,.75,.34][step%4],.24 if step%2 else -.25)
    if bar%2:
        beat(start+1.75,'open',.77,.17)
    for step,offset,d in [(0,0,.44),(.625,12,.215),(.875,0,.31),(1.25,7,.18),(1.5,0,.32)]:
        play(start+step,root+offset,d,'bass',.22 if light else .31)
    for step,d in [(0,.57),(.75,.32),(1.375,.51)]:
        for i,n in enumerate(notes):
            play(start+step+i*.009,n,d,'keys',.072 if light else .084,(i-1.5)*.32)
    if bar in [2,6,8,14]:
        for step,n in hook:
            play(start+step,n,.6,'pick',.265,-.09)
    if bar in [4,12]:
        for step,n in [(0,69),(.5,72),(1.5,76),(2,74),(2.75,72),(3.5,67)]:
            play(start+step,n,.54,'pick',.21,.12)

for accent in [2,4,8,12,16,21,23.5,27,29.5,32]:
    beat(accent+.02,'open',1.32,-.22)
    if accent in [23.5,29.5]:
        beat(accent+.028,'clap',.72,.22)
for end in [4,12,21,27,32]:
    t = seconds(.515)
    sweep = np.convolve(rng.normal(size=len(t)),np.ones(13)/13,'same')
    mix(end-.515, sweep*(t/.515)**2, .21,-.21)
    mix(end-.502, sweep*(t/.515)**2, .21,.21)

bus[-rate:] *= np.linspace(1,0,rate)[:,None]
with wave.open(sys.stdout.buffer,'wb') as output:
    output.setparams((2,2,rate,0,'NONE','NONE'))
    output.writeframes((np.tanh(bus*1.6)*30300).astype('<i2').tobytes())
