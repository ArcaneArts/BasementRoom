#!/usr/bin/env -S uv run --quiet --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "matplotlib"]
# ///
"""Measure the basement from the LiDAR scans, in the app's own coordinates.

  survey/measure.py check                             compare the scan with survey.json
  survey/measure.py span 40 60 48                     surfaces hit left, right, back, front, down and up from a point
  survey/measure.py faces y 20 110 95 135 86 93       flat faces that look along y inside a box (x0 x1 y0 y1 z0 z1)
  survey/measure.py slice x 40 [y0 y1 z0 z1]          picture of a cut through the room
  survey/measure.py fit                               align again, after adding or replacing a scan

x runs right from the left wall, y runs from the back wall to the front, z runs up from the floor. Inches.
The newest mesh and point cloud under ~/Documents/Basement Scans are used. Set BASEMENT_SCANS to look elsewhere.
"""
import json, os, sys
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'artifacts' / 'survey'
SCANS = Path(os.environ.get('BASEMENT_SCANS', Path.home() / 'Documents' / 'Basement Scans'))
SURVEY = json.loads((HERE / 'survey.json').read_text())
CORNERS = np.array(SURVEY['room']['corners'], float)
INCH = 39.37007874
AXES = 'xyz'


def newest(pattern):
    found = sorted(SCANS.rglob(pattern))
    if not found:
        raise SystemExit(f'No {pattern} under {SCANS}')
    return found[-1]


def read(path):
    raw = path.read_bytes()
    at = raw.index(b'end_header\n') + 11
    head = raw[:at].decode()
    count = int(head.split('element vertex ')[1].split()[0])
    normals = 'property float nx' in head
    kind = np.dtype([('p', '<f4', 3)] + ([('n', '<f4', 3)] if normals else []) + [('c', 'u1', 3)])
    rows = np.frombuffer(raw, kind, count, at)
    faces = None
    if 'element face' in head:
        total = int(head.split('element face ')[1].split()[0])
        faces = np.frombuffer(raw, np.dtype([('k', 'u1'), ('i', '<u4', 3)]), total, at + count * kind.itemsize)['i']
    return rows['p'].astype(float) * INCH, rows['c'], faces


def level(points):
    """Stand the scan on its floor. Returns plan coordinates and height."""
    up = points[:, 1]
    low = up[up < np.median(up)]
    hist, edge = np.histogram(low, np.arange(low.min(), low.max() + .5, .25))
    floor = points[abs(up - edge[hist.argmax()]) < 3]
    for _ in range(8):
        fit = np.linalg.lstsq(np.c_[floor[:, 0], floor[:, 2], np.ones(len(floor))], floor[:, 1], rcond=None)[0]
        miss = floor[:, 1] - floor[:, [0, 2]] @ fit[:2] - fit[2]
        floor = floor[abs(miss) < max(.5, 2 * miss.std())]
    axis = np.array([-fit[0], 1, -fit[1]])
    axis /= np.linalg.norm(axis)
    turn = np.cross(axis, [0, 1, 0])
    skew = np.array([[0, -turn[2], turn[1]], [turn[2], 0, -turn[0]], [-turn[1], turn[0], 0]])
    stood = (points - [0, fit[2], 0]) @ (np.eye(3) + skew + skew @ skew / (1 + axis[1])).T
    return stood


def spin(angle):
    cos, sin = np.cos(angle), np.sin(angle)
    return np.array([[cos, -sin], [sin, cos]])


def outline(plan):
    """Distance from each point to the nearest wall in the plan."""
    best = np.full(len(plan), np.inf)
    for start, end in zip(CORNERS, np.roll(CORNERS, -1, 0)):
        run = end - start
        part = np.clip((plan - start) @ run / (run @ run), 0, 1)
        best = np.minimum(best, np.linalg.norm(plan - start - part[:, None] * run, axis=1))
    return best


def place(points):
    """Turn and slide a levelled scan onto the plan by its walls."""
    walls = points[(points[:, 1] > 20) & (points[:, 1] < 75)]
    every = walls[::max(1, len(walls) // 200000)][:, [0, 2]]
    flat = every[np.random.default_rng(1).choice(len(every), min(len(every), 12000), False)]
    crisp = lambda angle: sum((np.histogram(side, np.arange(-400, 400, .5))[0].astype(float) ** 2).sum() for side in (every @ spin(angle)).T)
    angle = max(np.radians(np.arange(0, 90, .25)), key=crisp)
    angle = max(angle + np.radians(np.arange(-.5, .5, .02)), key=crisp)
    best = None
    for quarter in range(4):
        around = angle + quarter * np.pi / 2
        turned = flat @ spin(around)
        # Seen from above with y toward the front, the plan is the scan's x and z axes as they are.
        first = (CORNERS.min(0) + CORNERS.max(0)) / 2 - (np.percentile(turned, 2, 0) + np.percentile(turned, 98, 0)) / 2
        # Only slide here. Bulges and clutter on the walls would drag the heading off.
        found = least_squares(lambda move: outline(turned + move), first, loss='soft_l1', f_scale=1.5, max_nfev=60)
        if best is None or found.cost < best[0]:
            best = (found.cost, around, found.x)
    _, around, shift = best
    share = (outline(flat @ spin(around) + shift) < 3).mean()
    return np.c_[points[:, [0, 2]] @ spin(around) + shift, points[:, 1]], share


def triangles(points, faces):
    corners = points[faces]
    normal = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    size = np.linalg.norm(normal, axis=1)
    keep = size > 1e-6
    return corners[keep], normal[keep] / size[keep, None], size[keep] / 2


def peak(mesh, axis, box, near=None, reach=3, top=1):
    """Flat faces looking along an axis inside a box: position and area, largest first."""
    corners, normal, size = mesh
    middle = corners.mean(1)
    lows, highs = np.array(box[::2]), np.array(box[1::2])
    keep = ((middle > lows) & (middle < highs)).all(1) & (abs(normal[:, axis]) > .93)
    if near is not None:
        keep &= abs(middle[:, axis] - near) < reach
    where, weight = middle[keep, axis], size[keep]
    if not len(where):
        return []
    hist, edge = np.histogram(where, np.arange(where.min() - 1, where.max() + 1.4, .2), weights=weight)
    hist = np.convolve(hist, [1, 1, 1], 'same')
    found = []
    for index in np.argsort(hist)[::-1]:
        spot = edge[index] + .1
        if hist[index] < 5 or len(found) == top:
            break
        if all(abs(spot - other[0]) > 1 for other in found):
            close = abs(where - spot) < .7
            found.append((np.average(where[close], weights=weight[close]), weight[close].sum()))
    return found


def match(points, target, faces):
    """Slide the cloud onto the mesh, point to plane."""
    corners, normal, size = triangles(target, faces)
    big = size > .05
    middle, normal = corners[big].mean(1), normal[big]
    tree = cKDTree(middle)
    sample = points[np.random.default_rng(1).choice(len(points), min(len(points), 60000), False)]
    turn, shift = np.eye(3), np.zeros(3)
    for step in range(30):
        moved = sample @ turn.T + shift
        gap, index = tree.query(moved, distance_upper_bound=8 if step < 12 else 3)
        good = np.isfinite(gap)
        here, there, facing = moved[good], middle[index[good]], normal[index[good]]
        miss = ((there - here) * facing).sum(1)
        weight = 1 / (1 + miss ** 2)
        slope = np.c_[np.cross(here, facing), facing]
        step_by = np.linalg.solve((slope * weight[:, None]).T @ slope, (slope * weight[:, None]).T @ miss)
        a, b, c = step_by[:3]
        left, _, right = np.linalg.svd(np.eye(3) + np.array([[0, -c, b], [c, 0, -a], [-b, a, 0]]))
        turn, shift = left @ right @ turn, left @ right @ shift + step_by[3:]
    return points @ turn.T + shift, float(np.median(abs(miss)))


def fit():
    OUT.mkdir(parents=True, exist_ok=True)
    source, cloud = newest('Mesh_*.ply'), newest('PointCloud_*.ply')
    points, colors, faces = read(source)
    room, share = place(level(points))
    # Centre opposite walls so an error in one of them is shared, not pushed to the far side.
    mesh = triangles(room, faces)
    for axis, pair in enumerate((('left-wall', 'right-wall'), ('back-wall', 'front-drywall'))):
        off = []
        for name in pair:
            face = next(item for item in SURVEY['surfaces'] if item['id'] == name)
            hit = peak(mesh, AXES.index(face['axis']), face['box'], face['at'])
            if hit:
                off.append(face['at'] - hit[0][0])
        if len(off) == 2:
            room[:, axis] += sum(off) / 2
    dots, tint, _ = read(cloud)
    dots, near = place(level(dots))
    dots, miss = match(dots, room, faces)
    np.savez(OUT / 'aligned.npz', points=room.astype('f4'), faces=faces, colors=colors, dots=dots.astype('f4'), tint=tint)
    print(f'{source.name}: {share:.0%} of wall points within 3 in of the plan')
    print(f'{cloud.name}: {near:.0%} within 3 in of the plan, then {miss:.2f} in median from the mesh')


def load():
    if not (OUT / 'aligned.npz').exists():
        fit()
    return np.load(OUT / 'aligned.npz')


def check():
    data = load()
    mesh = triangles(data['points'].astype(float), data['faces'])
    print(f"{'surface':34}{'survey':>9}{'scan':>9}{'off by':>9}  source")
    for item in SURVEY['surfaces']:
        hit = peak(mesh, AXES.index(item['axis']), item['box'], item['at'], item.get('reach', 3))
        seen = f"{hit[0][0]:9.2f}{hit[0][0] - item['at']:+9.2f}" if hit else f"{'not seen':>9}{'':9}"
        print(f"{item['name']:34}{item['at']:9.2f}{seen}  {item['source']} ({item['axis']})")


def span(*spot):
    data = load()
    corners, _, _ = triangles(data['points'].astype(float), data['faces'])
    spot = np.array(spot, float)
    hits = {}
    for axis in range(3):
        rest = [other for other in range(3) if other != axis]
        flat, first = corners[:, :, rest], corners[:, 0, axis]
        one, two = flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0]
        whole = one[:, 0] * two[:, 1] - one[:, 1] * two[:, 0]
        for way in (-1, 1):
            seen = []
            for aside in ((0, 0), (-1, 0), (1, 0), (0, -1), (0, 1)):
                to = spot[rest] + aside - flat[:, 0]
                with np.errstate(all='ignore'):
                    u = (to[:, 0] * two[:, 1] - to[:, 1] * two[:, 0]) / whole
                    v = (one[:, 0] * to[:, 1] - one[:, 1] * to[:, 0]) / whole
                    inside = (u >= 0) & (v >= 0) & (u + v <= 1)
                at = first[inside] + u[inside] * (corners[inside, 1, axis] - first[inside]) + v[inside] * (corners[inside, 2, axis] - first[inside])
                ahead = at[(at - spot[axis]) * way > 0]
                if len(ahead):
                    seen.append(ahead[abs(ahead - spot[axis]).argmin()])
            hits[axis, way] = seen
    for axis, (less, more, name) in enumerate((('left', 'right', 'width'), ('back', 'front', 'depth'), ('down', 'up', 'height'))):
        ends = []
        for way, label in ((-1, less), (1, more)):
            seen = hits[axis, way]
            if not seen:
                print(f'{label:6} nothing hit')
                continue
            at = float(np.median(seen))
            ends.append(at)
            spread = max(seen) - min(seen)
            print(f"{label:6} {AXES[axis]} {at:7.2f}  {abs(at - spot[axis]):7.2f} away" + (f'  uneven, {spread:.1f} in across five rays' if spread > 1 else ''))
        if len(ends) == 2:
            print(f'       {name} {ends[1] - ends[0]:.2f}')


def faces(axis, *box):
    data = load()
    hits = peak(triangles(data['points'].astype(float), data['faces']), AXES.index(axis), [float(value) for value in box], top=10)
    for at, size in sorted(hits):
        print(f'{axis} {at:7.2f}   {size:7.0f} sq in')
    if not hits:
        print('No flat faces there.')


def cut(axis, at, *view):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    data, at, axis = load(), float(at), AXES.index(axis)
    across, up = [other for other in range(3) if other != axis]
    dots = data['dots']
    near = abs(dots[:, axis] - at) < 1.5
    figure, plot = plt.subplots(figsize=(16, 11))
    plot.scatter(dots[near, across], dots[near, up], c=data['tint'][near] / 255, s=3)
    corners = data['points'].astype(float)[data['faces']]
    side = corners[:, :, axis] - at
    for shape, off in zip(*(part[(side.min(1) < 0) & (side.max(1) > 0)] for part in (corners, side))):
        ends = [shape[i] + (shape[(i + 1) % 3] - shape[i]) * off[i] / (off[i] - off[(i + 1) % 3]) for i in range(3) if off[i] * off[(i + 1) % 3] < 0]
        if len(ends) == 2:
            plot.plot([end[across] for end in ends], [end[up] for end in ends], color='lime', lw=1.2)
    if view:
        plot.set_xlim(float(view[0]), float(view[1]))
        plot.set_ylim(float(view[2]), float(view[3]))
    if up == 1:
        plot.invert_yaxis()
    plot.set(aspect='equal', facecolor='#334', xlabel=AXES[across], ylabel=AXES[up], title=f'{AXES[axis]} = {at:g} in. Dots: point cloud. Green: mesh.')
    plot.minorticks_on()
    plot.grid(which='both', alpha=.25)
    path = OUT / f'slice-{AXES[axis]}{at:g}.png'
    figure.savefig(path, dpi=80, bbox_inches='tight')
    print(path)


if __name__ == '__main__':
    commands = {'fit': fit, 'check': check, 'span': span, 'faces': faces, 'slice': cut}
    if len(sys.argv) < 2 or sys.argv[1] not in commands:
        raise SystemExit(__doc__)
    commands[sys.argv[1]](*sys.argv[2:])
