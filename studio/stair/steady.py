# Average each frame with its neighbours along the motion, only where they agree.
# python steady.py <folder of frames> <new folder>
import cv2, numpy as np, os, sys
from concurrent.futures import ThreadPoolExecutor
cv2.setNumThreads(1); SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
TOP = 65535  # sixteen-bit pictures in and out
F = {i: cv2.imread(f'{SRC}/{i:04d}.png', cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR) for i in range(1, 113)}; G = {i: (cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) // 257).astype('u1') for i, f in F.items()}
H, W = G[1].shape; X, Y = np.meshgrid(np.arange(W, dtype='f4'), np.arange(H, dtype='f4'))
def one(i):
    base = F[i].astype('f4'); total = base.copy(); weight = np.ones((H, W, 1), 'f4'); D = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    for k in (-2, -1, 1, 2):
        if i + k not in F: continue
        f = D.calc(G[i], G[i + k], None); q = cv2.remap(F[i + k], X + f[..., 0], Y + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype('f4')
        e = cv2.GaussianBlur(np.abs(q - base).max(2), (0, 0), 1.5); w = np.exp(-(e / (11 * 257)) ** 2)[..., None]; total += q * w; weight += w
    cv2.imwrite(f'{OUT}/{i:04d}.png', np.clip(total / weight + .5, 0, TOP).astype('u2'))
def jitter(d):
    A = {i: cv2.imread(f'{d}/{i:04d}.png', 0) for i in range(30, 60)}; r = []
    for i in range(30, 59):
        D = cv2.DISOpticalFlow_create(1); f = D.calc(A[i], A[i + 1], None); r.append(np.abs(cv2.remap(A[i + 1], X + f[..., 0], Y + f[..., 1], 1).astype(float) - A[i]).mean())
    return round(np.mean(r), 2)
list(ThreadPoolExecutor(4).map(one, F)); print('residual after motion: raw', jitter(SRC), 'steadied', jitter(OUT))
