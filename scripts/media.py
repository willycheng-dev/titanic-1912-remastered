"""Assemble a playable MP4 or check every encoded sample in the two playback paths."""
from argparse import ArgumentParser
from pathlib import Path
import json
import subprocess

from rescore import AUDIO_SCALE, LENGTH, VIDEO_SCALE, digest, load, probe, read_film, require


def packets(info, data, index):
    for pkt in info['packets']:
        if pkt['stream_index'] == index and pkt['pts'] >= 0:
            pos, size = int(pkt['pos']), int(pkt['size'])
            require(0 <= pos < pos + size <= len(data), 'Invalid sample position')
            yield pkt['pts'], pkt['dts'], 'K' in pkt['flags'], memoryview(data)[pos:pos+size]


def decode(data, first_only=False):
    options = ['-map', '0:v:0', '-frames:v', '1', '-f', 'framemd5'] if first_only else [
        '-map', '0:v:0', '-map', '0:a:0', '-fps_mode:v', 'passthrough',
        '-enc_time_base:v', '1:24000', '-f', 'null']
    result = subprocess.check_output(['ffmpeg', '-v', 'error', '-xerror', '-threads', '3',
                                      '-i', 'pipe:0', *options, 'pipe:1'], input=data)
    if first_only:
        require(any(r.startswith(b'0,') for r in result.splitlines()), 'Fragment has no first frame')


def verify(root, stream, flat, seeks, manifest="film.json"):
    score = (root / 'score.m4a').read_bytes()
    cues = json.loads((root / manifest).read_bytes())['parts']
    masters = probe(score)
    # The standalone album may also contain cover art.
    sound = [s for s in masters['streams'] if s['codec_name'] == 'aac']
    require(len(sound) == 1 and sound[0]['time_base'] == '1/48000' and sound[0]['channels'] == 2,
            'Expected one 48 kHz stereo AAC track in the standalone score')
    track = list(packets(masters, score, sound[0]['index']))
    require([p[0] for p in track] == list(range(0, AUDIO_SCALE * LENGTH, 1024)),
            'Incorrect AAC timeline in the standalone score')
    original = None
    for name, data in (('stream', stream), ('flat', flat)):
        info = probe(data)
        tracks = info['streams']
        require([(s['codec_name'], s['time_base']) for s in tracks] ==
                [('h264', '1/24000'), ('aac', '1/48000')], 'Unexpected track layout')
        require(tracks[1]['channels'] == 2 and all(float(s['duration']) == LENGTH for s in tracks),
                'Expected a 168-second stereo film')
        video = list(packets(info, data, 0))
        require(len(video) == LENGTH * 24 and all(p[0] >= p[1] for p in video), 'Incorrect frame timestamps')
        times = sorted(p[0] for p in video) + [LENGTH * VIDEO_SCALE]
        require(all(p[1] < q[1] for p, q in zip(video, video[1:])), 'Non-increasing decode timing')
        require(times[0] == 0 and all(a < b for a, b in zip(times, times[1:])),
                'Non-increasing video timeline')
        require([p[0] for p in video if p[2]] == [round(t * VIDEO_SCALE) for t, _, _ in cues[1:]],
                'Keyframes do not match the seek index')
        if original is not None:
            require(original == video, 'Different video samples in preloaded and streamed playback')
        original = video
        require(list(packets(info, data, 1)) == track, 'Soundtrack packet or timestamp mismatch')
        decode(data)
        print(name, len(video), 'frames,', len(track), 'music packets,', digest(data), flush=True)
    if seeks:
        header = load(root, cues[0])
        for cue in cues[1:]:
            decode(header + load(root, cue), first_only=True)
        print('Decoded all', len(cues)-1, 'seek points independently.')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--dir', default=Path('dist'), type=Path)
    parser.add_argument('--verify', action='store_true', help='Check samples and decode both ways using FFmpeg')
    parser.add_argument('--seeks', action='store_true', help='Also decode each keyframe independently')
    parser.add_argument('--export', type=Path, metavar='FILE.mp4', help='Write a new file with no transcoding')
    parser.add_argument('--manifest', choices=['film.json', 'finale.json'], default='film.json')
    args = parser.parse_args()
    stream, flat = read_film(args.dir, args.manifest)
    if args.verify or args.seeks:
        verify(args.dir, stream, flat, args.seeks, args.manifest)
    if args.export:
        with args.export.open('xb') as out:
            out.write(flat)
        require(digest(args.export.read_bytes()) == digest(flat), 'Export failed validation')
        print('Wrote', args.export)
    print('MP4 verified,', len(flat), 'bytes, SHA-256', digest(flat))


if __name__ == '__main__':
    main()
