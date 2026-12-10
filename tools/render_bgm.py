"""Render original scene scores using FluidR3 GM (MIT); no external compositions."""
import os, math, random, subprocess, tempfile, pathlib, shutil
from mido import MidiFile, MidiTrack, Message, MetaMessage, bpm2tempo
OUT=pathlib.Path('bgm'); OUT.mkdir(exist_ok=True)
# name, tempo, tonic, mood, lead, accompaniment, bass, bars
scenes=[
('town',88,60,'major',73,46,42,32),('castle',76,60,'major',60,19,42,32),
('training',112,62,'minor',60,48,42,32),('tavern',116,67,'major',74,24,43,32),
('inn',64,60,'major',46,48,42,24),('temple',58,57,'minor',19,52,42,24),
('shop',100,60,'major',68,46,43,32),('entrance',64,57,'minor',71,52,42,24),
('dungeon1',66,50,'minor',42,48,43,24),('dungeon2',56,52,'minor',14,52,42,24),
('dungeon3',76,57,'minor',19,46,42,32),('dungeon4',62,48,'minor',70,48,43,24),
('dungeon5',78,53,'minor',40,19,42,32),('dungeon6',98,50,'minor',60,48,43,32),
('dungeon7',58,55,'minor',8,52,42,24),('dungeon8',82,49,'minor',61,52,43,32),
('dungeon9',70,47,'minor',42,19,43,24),('dungeon10',64,50,'minor',19,52,43,24),
('battle',144,57,'minor',60,48,42,48),('battle2',152,50,'minor',61,45,43,48),
('boss',150,50,'minor',61,52,43,48),('finalboss',132,47,'minor',19,52,43,48),
('victory',116,60,'major',56,48,42,8),('chest',70,57,'minor',46,48,42,16),
('loot',92,60,'major',14,46,42,16),('puzzle',72,57,'minor',73,46,42,24),
('defeat',58,57,'minor',42,52,43,16)]
def render(scene):
 name,bpm,tonic,mood,lead,pad,bass,bars=scene
 rng=random.Random(name); fast=name in ('battle','battle2','boss','finalboss','training'); dark=mood=='minor'
 scale=[0,2,3,5,7,8,10] if dark else [0,2,4,5,7,9,11]
 prog=[0,5,2,6,0,3,5,4] if dark else [0,4,5,3,0,2,3,4]
 if name in ('dungeon8','dungeon9','dungeon10','finalboss'): prog=[0,1,5,4,0,6,3,4]
 mf=MidiFile(ticks_per_beat=480); meta=MidiTrack();mf.tracks.append(meta);meta.append(MetaMessage('set_tempo',tempo=bpm2tempo(bpm)))
 events=[[] for _ in range(5)]
 def note(ch,p,t,d,v):
  p=max(0,min(127,p));start=round(t*480);end=round((t+d)*480)
  events[ch].extend([(start,1,Message('note_on',channel=ch,note=p,velocity=max(1,min(110,v)))),(end,0,Message('note_off',channel=ch,note=p,velocity=0))])
 def pitch(deg):return tonic+scale[deg%7]+12*(deg//7)
 motifs=[[0,2,4,5,4,2,1,0],[4,2,0,1,3,2,1,0],[0,1,3,4,6,4,2,1],[4,5,4,2,0,2,1,0]]
 for bar in range(bars):
  t=bar*4; degree=prog[bar%8]; chord=[pitch(degree+k) for k in (0,2,4)]; root=chord[0]
  if bar==bars-1: chord=[pitch(k) for k in (4,6,8)];root=chord[0]
  for i,p in enumerate(chord):note(1,p-12 if p>76 else p,t+.025*i,3.75,46+(8 if fast else 0))
  if fast:
   for i in range(8):
    note(2,root-12 if i%4!=3 else chord[2]-12,t+i*.5,.40,70 if i%2==0 else 50)
    note(3,chord[i%3]+12,t+i*.5,.34,49 if i%2 else 62)
   for i in (0,2,3.5):note(4,root-12,t+i,.35,76 if i==0 else 53)
  else:
   note(2,root-12,t,3.6,53)
   for i in range(4):note(3,chord[(i+bar)%3]+12,t+i+.04,.75,43+rng.randrange(8))
  motif=motifs[(bar//4+bar%2)%4]
  rhythm=[.5]*8 if fast else ([1,1,.5,.5,1] if bar%2==0 else [1.5,.5,1,1])
  if name=='victory':rhythm=[.5,.5,.5,.5,2]
  pos=0
  for i,d in enumerate(rhythm):
   step=degree+motif[i]
   if bar==bars-1 and i==len(rhythm)-1:step=4
   if not fast and dark and (bar+i)%5==2:pos+=d;continue
   note(0,pitch(step)+12,t+pos,d*(.88 if fast else .94), (76 if fast else 63)+rng.randrange(-5,6));pos+=d
 for ch,program in enumerate([lead,pad,bass,45 if fast else 46,47]):
  tr=MidiTrack();mf.tracks.append(tr);tr.append(Message('program_change',channel=ch,program=program));tr.append(Message('control_change',channel=ch,control=10,value=[72,45,64,88,60][ch]));last=0
  for tick,order,msg in sorted(events[ch],key=lambda x:(x[0],x[1])):
   msg.time=tick-last;tr.append(msg);last=tick
  tr.append(MetaMessage('end_of_track',time=max(0,bars*1920-last)))
 with tempfile.TemporaryDirectory() as tmp:
  midi=pathlib.Path(tmp)/'score.mid';wav=pathlib.Path(tmp)/'score.wav';mf.save(midi)
  subprocess.run(['fluidsynth','-ni','-g','0.65','-r','44100','-F',str(wav),'/usr/share/sounds/sf2/FluidR3_GM.sf2',str(midi)],check=True,stdout=subprocess.DEVNULL)
  duration=bars*4*60/bpm
  subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(wav),'-t',str(duration),'-af','afade=t=in:d=0.035,afade=t=out:st='+str(duration-.12)+':d=0.12','-c:a','libmp3lame','-b:a','96k',str(OUT/(name+'.mp3'))],check=True)
for scene in scenes:render(scene)
shutil.copy('/usr/share/doc/fluid-soundfont-gm/copyright',OUT/'SOUNDFONT-LICENSE.txt')
(OUT/'README.txt').write_text('Original algorithmic orchestral compositions for Abyss Labyrinth. Rendered using FluidR3 GM by Frank Wen; see SOUNDFONT-LICENSE.txt. No third-party compositions used.\n',encoding='utf8')
