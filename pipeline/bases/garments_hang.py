"""`hang` morphs: the finished drape taken off the body and left on a hanger, same topology.
Hanger geometry is shared with src/three/wardrobe: shoulder wire points below, clips at x +-0.13 on waistbands."""
import numpy as np
import garments_core as C
WIRE = np.array([(-.21, 1.372), (-.12, 1.410), (-.05, 1.437), (0, 1.450), (.05, 1.437), (.12, 1.410), (.21, 1.372)]); WZ, R = -.005, .0045
FAT = .014   # the collider is a thicker bar whose top is level with the wire: the grid cannot hold a 9 mm wire
def hanger():
    def build():
        P = C.SDF.pts(); d = np.full(len(P), 9.)
        for a, b in zip(WIRE[:-1], WIRE[1:]):
            a, b = np.r_[a, WZ] - [0, FAT-R, 0], np.r_[b, WZ] - [0, FAT-R, 0]; t = np.clip((P-a) @ (b-a) / ((b-a) @ (b-a)), 0, 1); d = np.minimum(d, np.linalg.norm(P - a - t[:, None]*(b-a), axis=1))
        return C.SDF(np.minimum(d - FAT, .12).reshape(C.SDF.N).astype('f4'))
    return C.cached('hanger2', build)
EMPTY = C.SDF(np.full(C.SDF.N, .12, 'f4'))
def free(c): c.pin = np.zeros(0, 'i8'); c.pinx = np.zeros((0, 3)); c.pink = np.zeros((0, 3))
def hang_top(c):
    """Lift slightly so the shoulders clear the wire, thin out, then drop onto the hanger."""
    h = hanger(); X = c.X = c.X.copy(); c.V[:] = 0; w = np.interp(np.abs(X[:, 0]), WIRE[3:, 0], WIRE[3:, 1]) + R + .004
    near = (np.abs(X[:, 2] - WZ) < .05) & (np.abs(X[:, 0]) < .20) & (np.abs(X[:, 0]) > .07) & (X[:, 1] > 1.36); X[:, 1] += max(0., (w - X[:, 1])[near].max()) + .004
    n = len(X); c.pin = np.arange(n); c.pinx = X.copy(); c.pinx[:, 2] = WZ + (X[:, 2] - WZ)*.55; c.pink = np.tile([0, 0, .008], (n, 1)); c.step(h, .5, damp=5, vmax=.8, mu=.5); free(c)
    c.step(h, 1.8, damp=1.8, vmax=1.5, mu=.6); c.step(h, .8, damp=6, mu=.6); return c
def hang_bottom(c, band):
    """band: welded ids of the waistband. Clips hold front and back together at x = +-0.13."""
    X = c.X = c.X.copy(); c.V[:] = 0; z = X[band][:, 2].mean(); cl = band[np.abs(np.abs(X[band][:, 0]) - .130) < .016]; y = X[cl][:, 1].copy(); x = X[cl][:, 0].copy()
    for k in np.linspace(1, 0, 8):
        P = c.X[cl].copy(); P[:, 0] = x; P[:, 1] = y; P[:, 2] = z + np.sign(P[:, 2]-z)*(.004 + k*.05); c.pin, c.pinx, c.pink = cl, P, np.full((len(cl), 3), .2); c.step(EMPTY, .08, damp=3, vmax=1.2)
    c.step(EMPTY, 1.8, damp=1.8, vmax=1.5); c.step(EMPTY, .8, damp=6); return c
