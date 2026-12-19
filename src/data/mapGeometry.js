// 보로노이 SVG 지오메트리 프로바이더
// 추후 실경계 TopoJSON으로 교체할 때 이 파일의 인터페이스만 교체한다.
import { CITIES_NATIONAL, SEOUL_DISTRICTS } from './regions.js';

export const COS_LAT = Math.cos((36.0 * Math.PI) / 180);

export const KOREA_MAINLAND = [
  [126.52, 37.75], [126.64, 37.60], [126.62, 37.46], [126.72, 37.33],
  [126.64, 37.16], [126.47, 36.99], [126.26, 36.92], [126.15, 36.74],
  [126.32, 36.57], [126.48, 36.38], [126.55, 36.14], [126.68, 35.98],
  [126.48, 35.80], [126.44, 35.58], [126.36, 35.34], [126.32, 35.06],
  [126.42, 34.80], [126.50, 34.50], [126.64, 34.34], [126.90, 34.43],
  [127.18, 34.48], [127.48, 34.54], [127.72, 34.62], [127.86, 34.80],
  [128.08, 34.86], [128.34, 34.82], [128.60, 34.86], [128.86, 35.05],
  [129.06, 35.12], [129.22, 35.24], [129.36, 35.42], [129.45, 35.58],
  [129.55, 35.88], [129.58, 36.08], [129.40, 36.22], [129.40, 36.46],
  [129.44, 36.72], [129.38, 37.02], [129.26, 37.24], [129.14, 37.48],
  [128.98, 37.70], [128.76, 37.98], [128.56, 38.22], [128.38, 38.52],
  [128.12, 38.34], [127.78, 38.26], [127.36, 38.26], [127.02, 38.12],
  [126.74, 37.92],
];

export const JEJU_POLY = [
  [126.18, 33.29], [126.26, 33.42], [126.48, 33.52], [126.74, 33.55],
  [126.94, 33.46], [126.92, 33.32], [126.72, 33.24], [126.44, 33.22],
  [126.24, 33.24],
];

export const SEOUL_OUTLINE = [
  [126.76, 37.55], [126.82, 37.59], [126.88, 37.59], [126.91, 37.65],
  [126.98, 37.67], [127.04, 37.69], [127.09, 37.67], [127.12, 37.62],
  [127.11, 37.58], [127.18, 37.56], [127.17, 37.51], [127.13, 37.47],
  [127.08, 37.44], [127.03, 37.43], [126.98, 37.45], [126.92, 37.43],
  [126.88, 37.45], [126.83, 37.49], [126.78, 37.52],
];

export const HAN_RIVER = [
  [126.78, 37.59], [126.84, 37.57], [126.89, 37.55], [126.94, 37.52],
  [126.99, 37.51], [127.04, 37.53], [127.09, 37.53], [127.13, 37.55],
  [127.17, 37.57],
];

export const NAT_VIEWBOX = { width: 340, height: 430 };
export const SEO_VIEWBOX = { width: 340, height: 300 };

export function createProjector(points, width, height, pad) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const [lon, lat] of points) {
    const x = lon * COS_LAT;
    const y = -lat;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return (lon, lat) => [
    offsetX + (lon * COS_LAT - minX) * scale,
    offsetY + (-lat - minY) * scale,
  ];
}

export function clipPolygonHalfPlane(poly, ax, ay, nx, ny) {
  if (!poly.length) return [];
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dp = (p[0] - ax) * nx + (p[1] - ay) * ny;
    const dq = (q[0] - ax) * nx + (q[1] - ay) * ny;
    const pIn = dp <= 1e-9;
    const qIn = dq <= 1e-9;
    if (pIn && qIn) {
      out.push(q);
    } else if (pIn && !qIn) {
      const t = dp / (dp - dq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    } else if (!pIn && qIn) {
      const t = dp / (dp - dq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      out.push(q);
    }
  }
  return out;
}

export function computeVoronoiCells(sites, width, height, pad = 20) {
  const bbox = [
    [-pad, -pad],
    [width + pad, -pad],
    [width + pad, height + pad],
    [-pad, height + pad],
  ];

  return sites.map((s, i) => {
    let poly = bbox.slice();
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue;
      const o = sites[j];
      poly = clipPolygonHalfPlane(
        poly,
        (s.px + o.px) / 2,
        (s.py + o.py) / 2,
        o.px - s.px,
        o.py - s.py,
      );
      if (!poly.length) break;
    }
    return { id: s.id, poly };
  });
}

export function polyToPath(pts) {
  if (!pts.length) return '';
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
}

export function lineToPath(pts) {
  if (!pts.length) return '';
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

const natCache = new Map();
const seoCache = new Map();

export function getNationalMapGeometry(width = NAT_VIEWBOX.width, height = NAT_VIEWBOX.height, pad = 20) {
  const key = `${width}:${height}:${pad}`;
  if (natCache.has(key)) return natCache.get(key);

  const project = createProjector([...KOREA_MAINLAND, ...JEJU_POLY], width, height, pad);
  const mainlandPts = KOREA_MAINLAND.map(([lo, la]) => project(lo, la));
  const jejuPts = JEJU_POLY.map(([lo, la]) => project(lo, la));
  const ulleung = project(130.86, 37.50);
  const dokdo = project(131.86, 37.24);

  const sitesMain = CITIES_NATIONAL.filter((c) => !c.isJeju).map((c) => {
    const [px, py] = project(c.lon, c.lat);
    return { ...c, px, py };
  });
  const sitesJeju = CITIES_NATIONAL.filter((c) => c.isJeju).map((c) => {
    const [px, py] = project(c.lon, c.lat);
    return { ...c, px, py };
  });

  const cellsMain = computeVoronoiCells(sitesMain, width, height, 30);
  const cellsJeju = computeVoronoiCells(sitesJeju, width, height, 30);

  const geom = {
    width,
    height,
    mainlandPts,
    jejuPts,
    mainlandPath: polyToPath(mainlandPts),
    jejuPath: polyToPath(jejuPts),
    ulleung,
    dokdo,
    cellsMain,
    cellsJeju,
    project,
  };
  natCache.set(key, geom);
  return geom;
}

export function getSeoulMapGeometry(width = SEO_VIEWBOX.width, height = SEO_VIEWBOX.height, pad = 22) {
  const key = `${width}:${height}:${pad}`;
  if (seoCache.has(key)) return seoCache.get(key);

  const project = createProjector(SEOUL_OUTLINE, width, height, pad);
  const outlinePts = SEOUL_OUTLINE.map(([lo, la]) => project(lo, la));
  const riverPts = HAN_RIVER.map(([lo, la]) => project(lo, la));
  const sites = SEOUL_DISTRICTS.map((d) => {
    const [px, py] = project(d.lon, d.lat);
    return { ...d, px, py };
  });
  const cells = computeVoronoiCells(sites, width, height, 30);

  const geom = {
    width,
    height,
    outlinePts,
    riverPts,
    outlinePath: polyToPath(outlinePts),
    riverPath: lineToPath(riverPts),
    cells,
    project,
  };
  seoCache.set(key, geom);
  return geom;
}
