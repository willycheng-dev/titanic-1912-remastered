"""Replace one shot of the film. Every other picture keeps its encoded bytes.

Python 3.10+, ffmpeg with libx264, and ffprobe. Output is a new media
directory, never the source tree. See docs/REMASTER.md.
"""
from argparse import ArgumentParser
from pathlib import Path
import json
import subprocess

from rescore import (LENGTH, VIDEO_SCALE, box, children, duration, encode, get, load, numbers,
                     pack_media, probe, read_film, require, track_header, u32)

TICK = VIDEO_SCALE // 24
# The settings the film was made with. The two sizes must keep the decoder
# header already in the initialisation segment, so these cannot drift.
X264 = ('ref=4:deblock=-1,-1:me=hex:subme=2:psy-rd=1.0,0:mixed-refs=0:trellis=0:'
        'weightp=1:keyint=250:min-keyint=1:scenecut=0:aq-mode=3:aq-strength=0.88')
RATE = {'finale.json': ('20.5', 4460, 2040, 'bframes=3:b-pyramid=1:rc-lookahead=26'),
        'film.json': ('20.5', 2120, 1810, 'bframes=0:rc-lookahead=50')}


def shoot(frames, first, manifest, info, keys, grade):
    crf, rate, buffer, order = RATE[manifest]
    at = ','.join(f'{max(0, k - first - .5) / 24:.6f}' for k in keys)
    chain = ','.join(x for x in (grade, f"scale={info['width']}:{info['height']}:flags=lanczos:out_color_matrix=bt709:out_range=tv",
                                 'setparams=color_primaries=unknown:color_trc=unknown,setsar=1,format=yuv420p') if x)
    return subprocess.check_output([
        'ffmpeg', '-v', 'error', *(['-framerate', '24'] if '%' in str(frames) else []), '-i', str(frames), '-vf', chain, '-c:v', 'libx264',
        '-profile:v', 'high', '-level', '4.1' if info['height'] > 408 else '3.1', '-crf', crf,
        '-maxrate', f'{rate}k', '-bufsize', f'{buffer}k', '-x264-params', f'{X264}:{order}', '-force_key_frames', at,
        '-colorspace', 'bt709', '-color_range', 'tv',
        '-color_primaries', 'unknown', '-color_trc', 'unknown', '-video_track_timescale', str(VIDEO_SCALE),
        '-movflags', '+frag_keyframe+empty_moov+delay_moov', '-f', 'mp4', 'pipe:1'])


def decoder(moov):
    trak = next(b for k, b in children(moov) if k == b'trak')
    entry = get(get(get(get(trak, b'mdia'), b'minf'), b'stbl'), b'stsd')[8:]
    fields = {k: b for k, b in children(entry[8 + 78:u32(entry)])}
    return fields[b'avcC']


def splice(root, manifest, frames, first, count, grade):
    info = json.loads((root / manifest).read_bytes())
    _, flat = read_film(root, manifest)
    old = probe(flat)['packets']
    video = [p for p in old if p['stream_index'] == 0]
    last = first + count
    inside = [p for p in video if first * TICK <= p['pts'] < last * TICK]
    keys = [p['pts'] // TICK for p in inside if 'K' in p['flags']]
    require(len(inside) == count and keys[0] == first, 'The shot must start on a keyframe')
    require(last == 24 * LENGTH or any(p['pts'] == last * TICK and 'K' in p['flags'] for p in video), 'The shot must end at a keyframe')
    clip = shoot(frames, first, manifest, info, keys, grade)
    new = [p for p in probe(clip)['packets'] if p['stream_index'] == 0]
    require(len(new) == count, f'Expected {count} pictures, found {len(new)}')
    moov = get(load(root, info['parts'][0]), b'moov')
    require(decoder(get(clip, b'moov')) == decoder(moov), 'The new shot needs a different decoder header')
    shift = first * TICK - min(p['pts'] for p in new)
    packets, data, fresh = [], [], iter(new)
    for p in old:
        q, source = p, flat
        if p['stream_index'] == 0 and first * TICK <= p['pts'] < last * TICK:
            n = next(fresh)
            q, source = {**n, 'stream_index': 0, 'pts': n['pts'] + shift, 'dts': n['dts'] + shift}, clip
        packets.append(q)
        data.append(source[int(q['pos']):int(q['pos']) + int(q['size'])])
    fixed = [p['dts'] for p in packets if p['stream_index'] == 0]
    require(all(a < b for a, b in zip(fixed, fixed[1:])), 'Decode order broke at the join')
    offsets, size = {}, 0
    for i, (p, body) in enumerate(zip(packets, data)):
        packets[i] = {**p, 'pos': i}
        offsets[i] = size
        size += len(body)
    mvhd = duration(get(moov, b'mvhd'), 16, 1000)
    traks = [b for k, b in children(moov) if k == b'trak']

    def header(base):
        tracks = b''.join(track_header(t, i, base, packets, offsets) for i, t in enumerate(traks))
        return (box(b'ftyp', b'isom' + numbers(512) + b'isomiso2avc1mp41')
                + box(b'moov', box(b'mvhd', mvhd) + tracks) + numbers(8 + size) + b'mdat')
    return info, header(len(header(0))) + b''.join(data), flat


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('frames', help='Numbered pictures, such as work/%%04d.png, starting at 1, or a film at 24 frames a second')
    parser.add_argument('--first', type=int, required=True, help='First film frame to replace, from zero')
    parser.add_argument('--count', type=int, required=True)
    parser.add_argument('--grade', default='', help='ffmpeg video filters for the final grade')
    parser.add_argument('--source', type=Path, default=Path('dist'))
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    require(not args.out.exists(), 'Choose a new output folder')
    args.out.mkdir(parents=True)
    score = args.source / 'score.m4a'
    span = range(args.first * TICK, (args.first + args.count) * TICK)
    for name in ('film.json', 'finale.json'):
        info, master, flat = splice(args.source, name, args.frames, args.first, args.count, args.grade)
        movie, packets = encode(master, score)
        keep = ('origin', 'start', 'duration', 'codec', 'width', 'height', 'quality')
        report = pack_media(movie, packets, args.out, intervals=len(info['parts']) - 1, manifest=name,
                            metadata={k: info[k] for k in keep if k in info})
        # A new picture sits on a whole frame; some of the first film's cuts did not.
        require(all(abs(p[0] - q[0]) < 1 / 24 for p, q in zip(info['parts'], report['parts'], strict=True)), 'Seek index changed')
        def samples(data, listing):
            return {p['pts']: data[int(p['pos']):int(p['pos']) + int(p['size'])]
                    for p in listing if p['stream_index'] == 0 and p['pts'] not in span}
        before, after = samples(flat, probe(flat)['packets']), samples(movie, packets)
        require(before == after, 'A picture outside the shot changed')
        changed = sum(a[1] != b[1] for a, b in zip(info['parts'], report['parts']))
        print(name, len(before), 'pictures untouched,', args.count, 'replaced,', changed, 'fragments changed,', report['size'], 'bytes')


if __name__ == '__main__':
    main()
