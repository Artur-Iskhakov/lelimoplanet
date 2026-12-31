#!/usr/bin/env python3
"""Cut one long ElevenLabs recording into one clip per line. Usage: cut.py lines.json recording.mp3
lines.json = [{"text": the exact line in the game, "say": the same line as it was sent to ElevenLabs}].
Needs ffmpeg and `pip install pocketsphinx` (an offline aligner, only used here, not in the game)."""
import hashlib, json, os, re, subprocess, sys
from pocketsphinx import Decoder

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'client/public/assets/voice')
CLIPS = os.path.join(ROOT, 'client/src/ui/voiceClips.json')
SAY = {'molly': 'M AA L IY', 'levi': 'L IY V AY', 'slimy': 'S L AY M IY', 'moonwalk': 'M UW N W AO K', 'yuck': 'Y AH K', 'yucky': 'Y AH K IY', 'colours': 'K AH L ER Z', 'antennae': 'AE N T EH N IY'}
NUMBERS = {'3026': 'three thousand twenty six', '100': 'a hundred', 'Dr.': 'doctor', '6': 'six', '5': 'five', '4': 'four', '3': 'three', '2': 'two', '1': 'one', '0': 'zero'}

lines, mp3 = json.load(open(sys.argv[1])), sys.argv[2]
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
total = len(raw) / 32000
d = Decoder(samprate=16000, loglevel='FATAL')
words, owner = [], []
for i, l in enumerate(lines):
    t = l['say']
    for k, v in NUMBERS.items(): t = t.replace(k, v)
    for w in re.findall(r"[a-z]+(?:'[a-z]+)?", t.lower()): words.append(w); owner.append(i)
for w in sorted(set(words)):
    if d.lookup_word(w) is None:
        if w not in SAY: sys.exit(f'no pronunciation for "{w}": add it to SAY')
        d.add_word(w, SAY[w], True)
d.set_align_text(' '.join(words)); d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
seg = [s for s in d.seg() if not re.match(r'<|\[|\+', s.word)]
if len(seg) != len(words): sys.exit(f'aligned {len(seg)} of {len(words)} words: the recording does not match the lines')
first, last = {}, {}
for s, i in zip(seg, owner): first.setdefault(i, s.start_frame / 100); last[i] = s.end_frame / 100
log = subprocess.run(['ffmpeg', '-hide_banner', '-i', mp3, '-af', 'silencedetect=n=-36dB:d=0.12', '-f', 'null', '-'], capture_output=True, text=True).stderr
gaps = [(float(e) - float(n), float(e)) for e, n in re.findall(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)', log)]
cuts = [(0.0, 0.0)]
for i in range(1, len(lines)):
    a, b = last[i - 1], first[i]
    near = [g for g in gaps if g[1] > a - 0.25 and g[0] < b + 0.25]
    if not near: sys.exit(f'no pause between "{lines[i-1]["text"]}" and "{lines[i]["text"]}"')
    cuts.append(max(near, key=lambda g: g[1] - g[0]))
cuts.append((total, total))
os.makedirs(OUT, exist_ok=True)
clips = json.load(open(CLIPS))
for i, l in enumerate(lines):
    a, b = max(0, cuts[i][1] - 0.05), min(total, cuts[i + 1][0] + 0.12)
    name = re.sub(r'[^a-z0-9]+', '-', l['text'].lower())[:32].strip('-') + '-' + hashlib.sha1(l['text'].encode()).hexdigest()[:6]
    n = b - a
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-t', f'{n:.3f}', '-i', mp3, '-af', f'afade=t=in:d=0.02,afade=t=out:st={n-0.08:.3f}:d=0.08', '-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], check=True)
    clips[l['text']] = name
    print(f'{a:6.2f} {n:5.2f}s {len(l["say"])/n:5.1f} ch/s pause {cuts[i][1]-cuts[i][0]:.2f}  {l["text"][:60]}')
json.dump(dict(sorted(clips.items())), open(CLIPS, 'w'), ensure_ascii=False, indent=2); open(CLIPS, 'a').write('\n')
