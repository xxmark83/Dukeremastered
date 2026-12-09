import { ShapeUtils, Vector2 } from "three";
/** Read Build's linked wall loops. Each vertex is expressed in world units. */
export function buildMesh(rows: Int32Array) {
  const out: number[] = [],
    at = (i: number, n: number) => rows[i * 17 + n],
    sectors = new Map<number, number[]>();
  let tile = 0;
  const pt = (i: number, h: number) => [
    at(i, 0) / 1024,
    at(i, 1) / 1024,
    h / 16384,
    tile,
  ];
  function quad(a: number[], b: number[], c: number[], d: number[]) {
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (let i = 0; i < rows.length / 17; i++) {
    if (at(i, 3) < 0) continue;
    tile = at(i, 12);
    const j = at(i, 2),
      sec = at(i, 3),
      group = sectors.get(sec) || [];
    group.push(i);
    sectors.set(sec, group);
    if (at(i, 6) < 0 || at(i, 11) & 32)
      quad(pt(i, at(i, 4)), pt(j, at(j, 4)), pt(j, at(j, 5)), pt(i, at(i, 5)));
    else {
      for (const [height, neighbor] of [
        [4, 9],
        [5, 10],
      ]) {
        const a = at(i, height),
          b = at(j, height),
          na = at(i, neighbor),
          nb = at(i, neighbor === 9 ? 15 : 16);
        if (height === 4 ? a < na || b < nb : a > na || b > nb)
          quad(pt(i, a), pt(j, b), pt(j, nb), pt(i, na));
      }
    }
  }
  for (const indices of sectors.values()) {
    const left = new Set(indices),
      loops: number[][] = [];
    while (left.size) {
      const start = left.values().next().value!,
        ring: number[] = [];
      let i = start;
      while (left.delete(i)) {
        ring.push(i);
        i = at(i, 2);
      }
      if (ring.length > 2) loops.push(ring);
    }
    const points = (a: number[]) =>
      a.map((i) => new Vector2(at(i, 0), at(i, 1)));
    const inside = (a: number[], b: number) => {
      let yes = false;
      const x = at(b, 0),
        y = at(b, 1);
      for (let n = 0, m = a.length - 1; n < a.length; m = n++) {
        const ax = at(a[n], 0),
          ay = at(a[n], 1),
          bx = at(a[m], 0),
          by = at(a[m], 1);
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
          yes = !yes;
      }
      return yes;
    };
    const depth = loops.map(
      (r) => loops.filter((o) => r !== o && inside(o, r[0])).length,
    );
    for (let n = 0; n < loops.length; n++) {
      if (depth[n] % 2) continue;
      const shell = loops[n],
        holes = loops.filter(
          (r, i) => depth[i] === depth[n] + 1 && inside(shell, r[0]),
        ),
        ids = shell.concat(...holes);
      for (const tri of ShapeUtils.triangulateShape(
        points(shell),
        holes.map(points),
      )) {
        for (const [h, flags] of [
          [4, 7],
          [5, 8],
        ])
          if (!(at(shell[0], flags) & 1))
            for (const j of tri) {
              const i = ids[j];
              tile = at(i, h === 4 ? 13 : 14);
              out.push(...pt(i, at(i, h)));
            }
      }
    }
  }
  return new Float32Array(out);
}
