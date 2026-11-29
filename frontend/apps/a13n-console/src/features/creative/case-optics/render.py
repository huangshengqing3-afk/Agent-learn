"""Bake the molded acrylic normals and studio reflections. Run with numpy and Pillow."""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parent
N = 896
axis = (np.arange(N) + .5) / N
x, y = np.meshgrid(axis, axis)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t*t*(3-2*t)


def distance(cx, cy, w, h, radius):
    dx = abs(x-cx) - w/2 + radius
    dy = abs(y-cy) - h/2 + radius
    return np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0) - radius


def rail(d, width, height):
    return height * np.sqrt(np.maximum(0, 1 - (d / width)**2))


def unit(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=-1, keepdims=True))


def dot(a, b):
    return (a*b).sum(axis=-1)


def studio(ray):
    # Long strip lights, a broad overhead diffuser and two black flags.
    u = np.arctan2(ray[..., 0], ray[..., 2])
    v = np.arcsin(np.clip(ray[..., 1], -1, 1))
    lum = .15 + .38 * smooth(-.8, .9, v)
    lum += .53 * smooth(-.44,.08,v+.28*u)
    for center, width, gain in [(-1.06,.17,1.2),(.22,.055,.95),(.88,.31,.73)]:
        lum += gain*(1-smooth(width*.55,width,abs(u+.32*v-center)))
    for center, width in [(-.48,.19),(1.48,.5)]:
        lum *= .12+.88*smooth(width*.6,width,abs(u-.2*v-center))
    return np.clip(lum, .025, 1.15)


def save(rgb, name):
    im = Image.fromarray(np.uint8(np.clip(rgb, 0, 1)*255+.5))
    im = im.resize((448,448), Image.Resampling.LANCZOS)
    if name.endswith('webp'):
        im.save(OUT/name, quality=95, method=6)
    else:
        im.save(OUT/name, optimize=True)


def bake(kind):
    d = distance(.5,.5,.985,.985,.023)
    edge = smooth(-.001,.001,-d)
    height = .004 * smooth(0,.012,-d)
    if kind == 'lid':
        height += rail(d+.013,.010,.013) + rail(d+.032,.003,.004)
        for cy in (.14,.86):
            for cx in (.034,.967):
                clip = distance(cx,cy,.047,.095,.010)
                height += .009*smooth(0,.009,-clip) + rail(clip,.005,.006)
        # Shallow curved retention clips, molded into the top and bottom lips.
        for cx in (.19,.82):
            for cy in (.036,.964):
                height += .009*smooth(0,.012,-distance(cx,cy,.099,.034,.012))
    else:
        height += rail(d+.022,.012,.018) + rail(d+.051,.004,.005)
        ring = np.hypot(x-.54,y-.5)-.429
        height += rail(ring,.008,.006)
        spine = smooth(0,.007,-distance(.055,.5,.073,.89,.012))
        height += spine*(.003+.0027*np.cos(2*np.pi*x/.012))
        for cy in (.094,.906):
            height += .011*smooth(0,.011,-distance(.057,cy,.09,.10,.014))
        for cx in (.14,.92):
            for cy in (.089,.912):
                height += rail(np.hypot(x-cx,y-cy)-.013,.004,.005)
    gy,gx = np.gradient(height, 1/N)
    norm = unit(np.stack([-gx,-gy,np.ones_like(x)],axis=-1))
    slope = np.hypot(gx,gy)
    ior = 1.49
    # Snell transmission into the relief and exit through its flat underside.
    cosi = norm[...,2:3]
    transmitted = np.array([0,0,-1])/ior + (cosi/ior-np.sqrt(1-(1-cosi*cosi)/ior**2))*norm
    exit_xy = ior*transmitted[...,:2]
    below = np.sqrt(np.maximum(.03,1-np.sum(exit_xy**2,axis=-1,keepdims=True)))
    offset = np.clip(.52 * exit_xy/below,-1,1)*edge[...,None]
    save(np.dstack([.5+.5*offset[...,0],.5+.5*offset[...,1],np.full_like(x,.5)]),kind+'-normal.png')

    for name,angle in [('left',-.47),('right',.47)]:
        view = np.array([np.sin(angle),-.10,np.cos(angle)])
        view = view/np.linalg.norm(view)
        facing = np.clip(dot(norm,view),0,1)
        reflected = 2*facing[...,None]*norm-view
        light = studio(reflected)
        f0 = ((ior-1)/(ior+1))**2
        fresnel = f0+(1-f0)*(1-facing)**5
        # Optical path is longer through the rounded rails. Multiple internal
        # reflections create alternating bright and dark bands around the rim.
        rail_weight = smooth(.07,1.15,slope)
        internal = studio(unit(reflected + np.stack([gx,-gy,gx*.15],axis=-1)*.8))
        strength = np.clip(.044 + fresnel*.42 + rail_weight*.81,0,.96)
        shade = np.clip(.70*light+.30*internal,0,1)
        extinction = rail_weight*(.095+.23*(1-internal))
        shade = np.clip(shade-extinction,.035,1)
        rgb = np.stack([shade*.985,shade,shade*.995+.006],axis=-1)
        save(np.dstack([rgb,strength*edge]),kind+'-'+name+'.webp')


if __name__ == '__main__':
    for part in ('tray','lid'):
        bake(part)
