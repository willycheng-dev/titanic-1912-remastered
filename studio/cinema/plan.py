"""Divide the work in order.json between machines.

  python plan.py matrix               the machines, as JSON for the workflow
  python plan.py run <machine> <work> render this machine's pieces and upload each one

order.json: {"machines": 20, "height": 1080, "samples": 16, "only": null, "work": [["tour", 2, 0], ...], "cost": {"tour s00": 60}}
Each entry of "work" is a film, a frame step and an offset. A piece already in the release is skipped.
"""
import json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import film as F
order = json.load(open(HERE + '/order.json')); N = order['machines']; PIECE = order.get('piece', 1500)

def pieces():
    done = []
    for f, step, offset in order['work']:
        for s in F.shots(f):
            if order.get('only') and f'{f} {s[0]}' not in order['only']: continue
            cost = order.get('cost', {}).get(f'{f} {s[0]}', 60); n = F.frames(s); all_ = list(range(offset, n, step))
            if order.get('still'): done.append((60 + 3 * cost, f, s[0], n // 25, n // 25 + 2 * (n * 23 // 50), n * 23 // 50)); continue
            k = max(1, round(PIECE / cost))
            for i in range(0, len(all_), k): part = all_[i:i + k]; done.append((cost * len(part) + 40, f, s[0], part[0], part[-1], step))
    return done

def target(p): _, f, name, first, last, step = p; return f"{order.get('tags', {}).get(f'{f} {name}', order['tag'])}-{f}-{name}-{first:04d}-{last:04d}-{step}.mkv"
# GitHub holds at most 1,000 files in one release, so new pieces go to the last of these.
STORES = ['render-work', 'render-work-2']
def assets(): return [n for r in STORES for n in json.loads(subprocess.check_output(['gh', 'release', 'view', r, '--json', 'assets', '-q', '[.assets[].name]']))]
def share(have=()):
    # Films are dealt out in their order of work, so the first is finished first.
    bins = [[0, []] for _ in range(N)]; rank = {f: k for k, (f, _, _) in reversed(list(enumerate(order['work'])))}
    for p in sorted(pieces(), key=lambda p: (rank[p[1]], -p[0])):
        if target(p) not in have: b = min(bins, key=lambda b: b[0]); b[0] += p[0]; b[1].append(p)
    return bins

if sys.argv[1] == 'matrix': have = assets(); json.dump(have, open(sys.argv[2] + '/have.json', 'w')); print(json.dumps([i for i, b in enumerate(share(have)) if b[1]]))
elif sys.argv[1] == 'show':
    for b in share(): print(round(b[0] / 3600, 2), 'h', len(b[1]))
else:
    work = sys.argv[3]; began = time.time()
    for p in share(json.load(open(work + '/have.json')))[int(sys.argv[2])][1]:
        cost, f, name, first, last, step = p; goal = target(p)
        left = order.get('hours', 5.6) * 3600 - (time.time() - began)
        if left < cost * .5: print('no time for', goal); break
        out = f'{work}/out/{f}-{name}-{first}'
        try: code = subprocess.run([sys.executable, HERE + '/shoot.py', work, f, name, str(first), str(last), str(step), str(order['height']), str(order['samples']), out], timeout=max(60, left)).returncode
        except subprocess.TimeoutExpired: print('out of time in', goal); break
        if code: print('failed', goal); continue
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '60', '-pattern_type', 'glob', '-i', out + '/*.png', '-c:v', 'libx264', '-preset', 'medium', '-crf', str(order.get('crf', 9)), '-pix_fmt', 'yuv420p10le', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int', f'{work}/{goal}'], check=True)
        subprocess.run(['gh', 'release', 'upload', STORES[-1], f'{work}/{goal}', '--clobber'], check=True); print('done', goal, round(time.time() - began), 's', flush=True); subprocess.run(['rm', '-r', out])
