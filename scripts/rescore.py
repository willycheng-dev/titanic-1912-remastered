"""Replace a two-minute, forty-eight-second cue without re-encoding any video.

Python 3.10+, ffmpeg and ffprobe. Output is a new media directory. Never
writes to the source tree. See docs/MAKING.md for use with a private score.
"""
from argparse import ArgumentParser
from hashlib import sha256
from itertools import groupby
from pathlib import Path
from tempfile import TemporaryDirectory
from struct import pack, unpack_from
import json
import subprocess

LENGTH = 168
VIDEO_SCALE = 24_000
AUDIO_SCALE = 48_000
MAGIC = b'RMS8'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return sha256(data).hexdigest()


def load(root, spec):
    _, name, size = spec
    path = (root / name).resolve()
    require(path.is_relative_to(root.resolve()), 'Path outside media folder')
    raw = path.read_bytes()
    body = raw[4:]
    require(raw[:4] == MAGIC and len(body) == size and digest(body)[:24] == path.stem,
            f'Invalid media fragment {name}')
    return body


def read_film(root, manifest='film.json'):
    info = json.loads((root / manifest).read_text(encoding='utf-8'))
    parts = info['parts']
    data = [load(root, p) for p in parts]
    stream = b''.join(data)
    flat = load(root, info['local']['header']) + b''.join(
        part[skip:] for part, skip in zip(data[1:], info['local']['skips'], strict=True))
    for kind, payload in [('stream', stream), ('flat', flat)]:
        require(digest(payload) == info[kind], f'Incorrect {kind} digest')
    return stream, flat


def probe(movie):
    opt = 'stream=index,codec_name,time_base,start_time,duration,channels:packet=stream_index,pts,dts,pos,size,flags'
    return json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', opt, '-of', 'json', 'pipe:0'], input=movie))


def ffmpeg(media, *args):
    return subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-nostdin',
                                    '-i', 'pipe:0', *args, 'pipe:1'], input=media)


def u32(data, at=0):
    return unpack_from('>I', data, at)[0]


def numbers(*values):
    return pack('>' + 'I' * len(values), *values)


def box(tag, body):
    return numbers(len(body) + 8) + tag + body


def children(buf):
    cursor = 0
    while cursor < len(buf):
        length = u32(buf, cursor)
        require(8 <= length <= len(buf) - cursor, 'Invalid MP4 box size')
        yield buf[cursor+4:cursor+8], buf[cursor+8:cursor+length]
        cursor += length


def get(buf, tag):
    return next(b for k, b in children(buf) if k == tag)


def replace(buf, **changes):
    return b''.join(box(k, changes.get(k.decode('ascii'), b)) for k, b in children(buf))


def duration(buf, offset, scale, length=LENGTH):
    require(buf[0] == 0, 'Expected a 32-bit MP4 time box')
    return buf[:offset] + numbers(round(scale * length)) + buf[offset+4:]


def table(tag, rows):
    rows = list(rows)
    return box(tag, numbers(0, len(rows)) + b''.join(numbers(*row) for row in rows))


def track_header(track, idx, base, packets, offsets, length=LENGTH):
    """Build exact time-to-sample and byte-offset tables for one track."""
    scale = (VIDEO_SCALE, AUDIO_SCALE)[idx]
    frames = [p for p in packets if p['stream_index'] == idx]
    delay = -frames[0]['dts']
    pts = [p['dts'] + delay for p in frames] + [round(scale * length)]
    durations = [b-a for a, b in zip(pts, pts[1:])]
    require(min(durations) > 0 and pts[0] == 0, 'Non-monotonic track')
    tkhd = duration(get(track, b'tkhd'), 20, 1000, length)
    mdia = get(track, b'mdia')
    minf = get(mdia, b'minf')
    stbl = box(b'stsd', get(get(minf, b'stbl'), b'stsd'))
    stbl += table(b'stts', ((sum(1 for _ in rows), dt) for dt, rows in groupby(durations)))
    edit = b''
    if delay:
        # Keep positive composition offsets in the compressed track. The
        # leading edit is identical to the one in the MSE initialisation.
        offsets_ts = [f['pts'] - f['dts'] for f in frames]
        require(not idx and min(offsets_ts) >= 0 and min(f['pts'] for f in frames) == 0, 'Invalid PTS')
        stbl += table(b'ctts', ((sum(1 for _ in rows), dt) for dt, rows in groupby(offsets_ts)))
        edit = box(b'edts', box(b'elst', numbers(0, 1, round(length * 1000), delay, 0x10000)))
    if not idx:
        stbl += table(b'stss', ((i+1,) for i, f in enumerate(frames) if 'K' in f['flags']))
    chunks = []
    for f in frames:
        offset = offsets[int(f['pos'])]
        if not chunks or offset != chunks[-1][1]:
            chunks.append([offset, offset, 0])
        chunks[-1][1] += int(f['size'])
        chunks[-1][2] += 1
    stbl += table(b'stsc', ((i+1, n, 1) for i, (_, _, n) in enumerate(chunks)
                            if not i or chunks[i-1][-1] != n))
    stbl += box(b'stsz', numbers(0, 0, len(frames)) + b''.join(numbers(int(f['size'])) for f in frames))
    stbl += table(b'stco', ((base + first,) for first, _, _ in chunks))
    mdia = replace(mdia, mdhd=duration(get(mdia, b'mdhd'), 16, scale, length), minf=replace(minf, stbl=stbl))
    return box(b'trak', box(b'tkhd', tkhd) + edit + box(b'mdia', mdia))


def encode(master, audio):
    # Audio priming has negative timestamps. Keep any video reorder delay.
    # One copy of each compressed sample serves both playback methods.
    movie = ffmpeg(master, '-i', str(audio), '-map', '0:v:0', '-map', '1:a:0',
                   '-map_metadata', '-1', '-c', 'copy', '-bsf:a', r'noise=drop=lt(pts\,0)',
                   '-movflags', '+frag_keyframe+delay_moov+default_base_moof+skip_trailer',
                   '-video_track_timescale', str(VIDEO_SCALE), '-f', 'mp4')
    stats = probe(movie)
    tracks = stats['streams']
    require([s['codec_name'] for s in tracks] == ['h264', 'aac'] and tracks[1]['channels'] == 2,
            'Need H.264 and a stereo AAC soundtrack')
    require([s['time_base'] for s in tracks] == ['1/24000', '1/48000']
            and all(float(s['duration']) == LENGTH for s in tracks), 'Incorrect duration or sample rate')
    packets = stats['packets']
    video = [p for p in packets if p['stream_index'] == 0]
    original = [p for p in probe(master)['packets'] if p['stream_index'] == 0]
    require(len(video) == LENGTH * 24 and all(p['pts'] >= p['dts'] for p in video), 'Need 4,032 coded frames')
    for first, second in zip(original, video, strict=True):
        a, b, n = int(first['pos']), int(second['pos']), int(first['size'])
        require((first['pts'], first['dts']) == (second['pts'], second['dts'])
                and ('K' in first['flags']) == ('K' in second['flags']) and int(second['size']) == n
                and master[a:a+n] == movie[b:b+n], 'A video sample changed')
    require([p['pts'] for p in packets if p['stream_index'] == 1] == list(range(0, LENGTH*AUDIO_SCALE, 1024)),
            'Need 168 seconds of stereo AAC-LC at 48 kHz')
    def extract(data):
        return ffmpeg(data, '-map', '0:a:0', '-c', 'copy', '-bsf:a', r'noise=drop=lt(pts\,0)', '-f', 'adts')
    require(extract(audio.read_bytes()) == extract(movie), 'Score payload changed')
    return movie, packets


def pack_media(movie, packets, path, length=LENGTH, intervals=86, manifest='film.json', metadata=None):
    require(manifest in ('film.json', 'finale.json'), 'Unknown movie index')
    keyframes = [p['pts']/VIDEO_SCALE for p in packets if p['stream_index'] == 0 and 'K' in p['flags']]
    cursor = 0
    cuts = []
    for tag, body in children(movie):
        if tag == b'moof':
            cuts.append(cursor)
        cursor += len(body) + 8
    require(len(cuts) == len(keyframes) == intervals, 'Need one fragment per keyframe')
    chunks = [movie[a:b] for a, b in zip([0] + cuts, cuts + [cursor])]
    moov = get(chunks[0], b'moov')
    skips = []
    for chunk in chunks[1:]:
        require([k for k, b in children(chunk)] == [b'moof', b'mdat'], 'Unexpected fragment format')
        skips.append(u32(chunk) + 8)
    payload = b''.join(data[skip:] for data, skip in zip(chunks[1:], skips, strict=True))
    offsets = {}
    size = 0
    for p in sorted(packets, key=lambda x: int(x['pos'])):
        start, n = int(p['pos']), int(p['size'])
        require(payload[size:size+n] == movie[start:start+n], 'Sample byte offset does not match')
        offsets[start] = size
        size += n
    require(size == len(payload), 'Unexpected trailing payload')

    def flat_header(base):
        mvhd = duration(get(moov, b'mvhd'), 16, 1000, length)
        require(u32(mvhd, 12) == 1000, 'Wrong movie timebase')
        traks = [body for tag, body in children(moov) if tag == b'trak']
        tracks = b''.join(track_header(t, i, base, packets, offsets, length) for i, t in enumerate(traks))
        return (box(b'ftyp', b'isom' + numbers(512) + b'isomiso2avc1mp41')
                + box(b'moov', box(b'mvhd', mvhd) + tracks) + numbers(8 + size) + b'mdat')

    header = flat_header(len(flat_header(0)))
    flat = header + payload
    out = probe(flat)['packets']
    for p, q in zip(packets, out, strict=True):
        require(int(q['pos']) == len(header) + offsets[int(p['pos'])] and p['pts'] == q['pts'] and p['dts'] == q['dts']
                and p['size'] == q['size'] and p['stream_index'] == q['stream_index'], 'Invalid local index')

    def store(t, data):
        name = 'stream/' + digest(data)[:24] + '.bin'
        require(len(data) < 1_000_000, 'Oversize fragment')
        (path / name).write_bytes(MAGIC + data)
        return [t, name, len(data)]

    (path / 'stream').mkdir(parents=True, exist_ok=True)
    parts = [store(t, data) for t, data in zip([-1] + keyframes, chunks, strict=True)]
    index = dict(parts=parts, local=dict(header=store(-1, header), skips=skips),
                 stream=digest(movie), flat=digest(flat), size=len(flat))
    if metadata:
        require(not set(metadata) & set(index), 'An index field would be overwritten')
        index.update(metadata)
    (path / manifest).write_text(json.dumps(index, separators=(',', ':')) + '\n', encoding='utf-8')
    require(read_film(path, manifest) == (movie, flat), 'Reassembly failed')
    return index


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('audio', type=Path)
    parser.add_argument('--source', type=Path, default=Path('dist'))
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    require(not args.out.exists(), 'Choose a new output folder')
    require(args.audio.is_file(), 'Expected an M4A file')
    names = ['film.json']
    if (args.source/'finale.json').exists():
        names.append('finale.json')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    # Build every available resolution separately. Publish the two new indices
    # together only after verifying the timeline in each alternate MP4 index.
    with TemporaryDirectory(dir=args.out.parent, prefix='.score-') as temp:
        dest = Path(temp)/'renditions'
        (dest/'stream').mkdir(parents=True)
        (dest/'score.m4a').write_bytes(args.audio.read_bytes())
        for name in names:
            old = json.loads((args.source/name).read_bytes())
            metadata = {key: old[key] for key in ('origin', 'start', 'duration', 'codec', 'width', 'height', 'quality')
                        if key in old}
            require(metadata.get('duration', LENGTH) == LENGTH and metadata.get('origin', 0) == 0,
                    'Expected a full-length picture track')
            _, flat = read_film(args.source, name)
            film, packets = encode(flat, dest/'score.m4a')
            starts = len(old['parts']) - 1
            report = pack_media(film, packets, dest, intervals=starts, manifest=name, metadata=metadata)
            require([p[0] for p in old['parts']] == [p[0] for p in report['parts']], 'Seek index changed')
            print(name, '4,032 unchanged frames, 7,875 AAC packets verified.', starts, 'entries', flush=True)
            print(report['size'], report['flat'], flush=True)
            del film, flat, packets
        require(not args.out.exists(), 'Output folder is in use')
        dest.rename(args.out)


if __name__ == '__main__':
    main()
