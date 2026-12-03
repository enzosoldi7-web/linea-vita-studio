import type {
  Job,
  LifelineRun,
  Point2D,
  QuoteLineItem,
  RoofPreset,
  RoofProject,
  RoofSection,
  RothoblaasProduct,
} from '../types.ts';

export function buildPresetPolygon(
  preset: RoofPreset,
  width: number,
  depth: number,
  offsetX = 0,
  offsetZ = 0
): Point2D[] {
  const hw = width / 2;
  const hd = depth / 2;

  if (preset === 'elle') {
    // 6-vertex L-shaped multi-wing roof polygon
    const wingW = width * 0.45;
    const wingD = depth * 0.45;
    return [
      { x: offsetX - hw, z: offsetZ - hd },
      { x: offsetX + hw, z: offsetZ - hd },
      { x: offsetX + hw, z: offsetZ - hd + wingD },
      { x: offsetX - hw + wingW, z: offsetZ - hd + wingD },
      { x: offsetX - hw + wingW, z: offsetZ + hd },
      { x: offsetX - hw, z: offsetZ + hd },
    ];
  }

  if (preset === 'cupola') {
    // 16-sided smooth circular/elliptical footprint
    const pts: Point2D[] = [];
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push({
        x: Number((offsetX + Math.cos(a) * hw).toFixed(2)),
        z: Number((offsetZ + Math.sin(a) * hd).toFixed(2)),
      });
    }
    return pts;
  }

  return [
    { x: offsetX - hw, z: offsetZ - hd },
    { x: offsetX + hw, z: offsetZ - hd },
    { x: offsetX + hw, z: offsetZ + hd },
    { x: offsetX - hw, z: offsetZ + hd },
  ];
}

export function getMainRoofSection(project: RoofProject): RoofSection {
  return {
    id: 'main',
    name: 'Copertura Principale',
    preset: project.preset,
    offsetX: 0,
    offsetZ: 0,
    width: project.width,
    depth: project.depth,
    eaveHeight: project.eaveHeight,
    pitchDeg: project.pitchDeg,
    domeHeight: project.domeHeight ?? Math.max(1.8, Math.min(project.width, project.depth) * 0.28),
    bayCount: project.bayCount ?? 3,
    ridgeDirection: project.ridgeDirection,
    polygon: project.polygon,
  };
}

export function getAllRoofSections(project: RoofProject): RoofSection[] {
  return [getMainRoofSection(project), ...(project.sections ?? [])];
}

export function getBoundingBox(points: Point2D[]) {
  if (points.length === 0) {
    return { minX: -5, maxX: 5, minZ: -4, maxZ: 4, width: 10, depth: 8, cx: 0, cz: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width: Math.max(1.5, maxX - minX),
    depth: Math.max(1.5, maxZ - minZ),
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

export function pointInPolygon(x: number, z: number, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonAreaM2(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) / 2;
}

export function computeSectionAreaM2(sec: RoofSection): number {
  const planArea = computePolygonAreaM2(sec.polygon);
  if (sec.preset === 'piano') return planArea;

  if (sec.preset === 'cupola') {
    const rx = Math.max(1, sec.width / 2);
    const rz = Math.max(1, sec.depth / 2);
    const r = (rx + rz) / 2;
    const h = Math.max(0.5, sec.domeHeight);
    // Spherical cap surface area: pi * (r^2 + h^2)
    return Math.PI * (r * r + h * h);
  }

  if (sec.preset === 'volta') {
    const span = sec.ridgeDirection === 'x' ? sec.depth : sec.width;
    const len = sec.ridgeDirection === 'x' ? sec.width : sec.depth;
    const r = span / 2;
    const h = Math.max(0.4, sec.domeHeight);
    // Approximate parabolic/circular arc length
    const arcLen = 2 * Math.hypot(r, h * 1.15);
    return arcLen * len;
  }

  const rad = (sec.pitchDeg * Math.PI) / 180;
  const cosVal = Math.max(0.35, Math.cos(rad));
  return planArea / cosVal;
}

export function computeRoofSlopeAreaM2(project: RoofProject): number {
  return getAllRoofSections(project).reduce(
    (sum, sec) => sum + computeSectionAreaM2(sec),
    0
  );
}

/**
 * Returns the surface elevation Y (meters from ground) for any (x, z) point on a given RoofSection.
 */
export function getSectionHeightAt(sec: RoofSection, x: number, z: number): number {
  const base = sec.eaveHeight;
  if (sec.preset === 'piano') {
    return base + 0.12;
  }

  const bb = getBoundingBox(sec.polygon);
  const rad = (sec.pitchDeg * Math.PI) / 180;
  const tanVal = Math.tan(rad);

  if (sec.preset === 'cupola') {
    const rx = Math.max(0.75, bb.width / 2);
    const rz = Math.max(0.75, bb.depth / 2);
    const dx = (x - bb.cx) / rx;
    const dz = (z - bb.cz) / rz;
    const normSq = dx * dx + dz * dz;
    if (normSq >= 1) return base;
    return base + Math.max(0.4, sec.domeHeight) * Math.sqrt(Math.max(0, 1 - normSq));
  }

  if (sec.preset === 'volta') {
    const halfSpan = Math.max(0.75, (sec.ridgeDirection === 'x' ? bb.depth : bb.width) / 2);
    const dist = sec.ridgeDirection === 'x' ? Math.abs(z - bb.cz) : Math.abs(x - bb.cx);
    const ratio = Math.min(1, dist / halfSpan);
    return base + Math.max(0.4, sec.domeHeight) * Math.sqrt(Math.max(0, 1 - ratio * ratio));
  }

  if (sec.preset === 'shed') {
    const bays = Math.max(2, Math.min(8, Math.round(sec.bayCount || 3)));
    if (sec.ridgeDirection === 'x') {
      const bayDepth = bb.depth / bays;
      const rel = Math.max(0, Math.min(bb.depth - 0.0001, z - bb.minZ));
      const localZ = rel % bayDepth;
      return base + localZ * tanVal;
    }
    const bayWidth = bb.width / bays;
    const rel = Math.max(0, Math.min(bb.width - 0.0001, x - bb.minX));
    const localX = rel % bayWidth;
    return base + localX * tanVal;
  }

  if (sec.preset === 'mansarda') {
    const distEdgeX = Math.max(0, Math.min(x - bb.minX, bb.maxX - x));
    const distEdgeZ = Math.max(0, Math.min(z - bb.minZ, bb.maxZ - z));
    const distEdge = Math.min(distEdgeX, distEdgeZ);
    const maxHalf = Math.min(bb.width, bb.depth) / 2;
    const breakDist = maxHalf * 0.38;
    const steepTan = Math.tan(Math.min(64, Math.max(32, sec.pitchDeg * 2.1)) * (Math.PI / 180));
    const gentleTan = Math.tan(Math.max(5, sec.pitchDeg * 0.55) * (Math.PI / 180));
    if (distEdge <= breakDist) {
      return base + distEdge * steepTan;
    }
    return base + breakDist * steepTan + (distEdge - breakDist) * gentleTan;
  }

  if (sec.preset === 'elle') {
    // True L-shaped hip/valley geometry: height grows inward from nearest perimeter edge
    const wingW = bb.width * 0.45;
    const wingD = bb.depth * 0.45;
    // Distance from top wing centerline & left wing centerline
    const topRidgeZ = bb.minZ + wingD / 2;
    const leftRidgeX = bb.minX + wingW / 2;
    const distTopWing = Math.abs(z - topRidgeZ);
    const distLeftWing = Math.abs(x - leftRidgeX);

    const topWingDrop = Math.max(0, wingD / 2 - distTopWing) * tanVal;
    const leftWingDrop = Math.max(0, wingW / 2 - distLeftWing) * tanVal;

    // Clamped so outer corners drop smoothly to eaveHeight
    const distOuterX = Math.max(0, Math.min(x - bb.minX, bb.maxX - x));
    const distOuterZ = Math.max(0, Math.min(z - bb.minZ, bb.maxZ - z));
    const outerLimit = Math.min(distOuterX, distOuterZ) * tanVal * 1.35;
    return base + Math.min(outerLimit, Math.max(topWingDrop, leftWingDrop));
  }

  if (sec.preset === 'monofalda') {
    if (sec.ridgeDirection === 'x') {
      const t = Math.max(0, Math.min(bb.depth, z - bb.minZ));
      return base + t * tanVal;
    }
    const t = Math.max(0, Math.min(bb.width, x - bb.minX));
    return base + t * tanVal;
  }

  if (sec.preset === 'padiglione') {
    const distEdgeX = Math.min(x - bb.minX, bb.maxX - x);
    const distEdgeZ = Math.min(z - bb.minZ, bb.maxZ - z);
    const distEdge = Math.max(0, Math.min(distEdgeX, distEdgeZ));
    const maxHalf = Math.min(bb.width, bb.depth) / 2;
    return base + Math.min(distEdge, maxHalf) * tanVal;
  }

  // capanna / capannone / custom
  if (sec.ridgeDirection === 'x') {
    const halfD = bb.depth / 2;
    const distFromCenter = Math.min(halfD, Math.abs(z - bb.cz));
    return base + (halfD - distFromCenter) * tanVal;
  }
  const halfW = bb.width / 2;
  const distFromCenter = Math.min(halfW, Math.abs(x - bb.cx));
  return base + (halfW - distFromCenter) * tanVal;
}

/**
 * Returns the highest roof surface elevation Y across the primary roof and all additional sections.
 */
export function getRoofHeightAt(project: RoofProject, x: number, z: number): number {
  const sections = getAllRoofSections(project);
  let bestY: number | null = null;

  for (let i = sections.length - 1; i >= 0; i--) {
    const sec = sections[i];
    if (pointInPolygon(x, z, sec.polygon)) {
      const y = getSectionHeightAt(sec, x, z);
      if (bestY === null || y > bestY) {
        bestY = y;
      }
    }
  }

  if (bestY !== null) return bestY;
  return getSectionHeightAt(sections[0], x, z);
}

export function getSectionRidgeLines(
  sec: RoofSection
): Array<{ x1: number; z1: number; x2: number; z2: number; dashed?: boolean }> {
  const bb = getBoundingBox(sec.polygon);
  const lines: Array<{ x1: number; z1: number; x2: number; z2: number; dashed?: boolean }> = [];

  if (sec.preset === 'capanna' || sec.preset === 'capannone' || sec.preset === 'custom' || sec.preset === 'volta') {
    if (sec.ridgeDirection === 'x') {
      lines.push({ x1: bb.minX, z1: bb.cz, x2: bb.maxX, z2: bb.cz, dashed: true });
    } else {
      lines.push({ x1: bb.cx, z1: bb.minZ, x2: bb.cx, z2: bb.maxZ, dashed: true });
    }
  } else if (sec.preset === 'padiglione' || sec.preset === 'mansarda') {
    const inset =
      sec.preset === 'mansarda'
        ? Math.min(bb.width, bb.depth) * 0.19
        : Math.min(bb.width, bb.depth) / 2;
    if (bb.width >= bb.depth) {
      const rx1 = bb.minX + inset;
      const rx2 = bb.maxX - inset;
      lines.push({ x1: rx1, z1: bb.cz, x2: rx2, z2: bb.cz, dashed: true });
      lines.push({ x1: bb.minX, z1: bb.minZ, x2: rx1, z2: bb.cz, dashed: true });
      lines.push({ x1: bb.minX, z1: bb.maxZ, x2: rx1, z2: bb.cz, dashed: true });
      lines.push({ x1: bb.maxX, z1: bb.minZ, x2: rx2, z2: bb.cz, dashed: true });
      lines.push({ x1: bb.maxX, z1: bb.maxZ, x2: rx2, z2: bb.cz, dashed: true });
    } else {
      const rz1 = bb.minZ + inset;
      const rz2 = bb.maxZ - inset;
      lines.push({ x1: bb.cx, z1: rz1, x2: bb.cx, z2: rz2, dashed: true });
      lines.push({ x1: bb.minX, z1: bb.minZ, x2: bb.cx, z2: rz1, dashed: true });
      lines.push({ x1: bb.maxX, z1: bb.minZ, x2: bb.cx, z2: rz1, dashed: true });
      lines.push({ x1: bb.minX, z1: bb.maxZ, x2: bb.cx, z2: rz2, dashed: true });
      lines.push({ x1: bb.maxX, z1: bb.maxZ, x2: bb.cx, z2: rz2, dashed: true });
    }
  } else if (sec.preset === 'elle') {
    const wingW = bb.width * 0.45;
    const wingD = bb.depth * 0.45;
    const rx = bb.minX + wingW / 2;
    const rz = bb.minZ + wingD / 2;
    lines.push({ x1: rx, z1: rz, x2: bb.maxX, z2: rz, dashed: true });
    lines.push({ x1: rx, z1: rz, x2: rx, z2: bb.maxZ, dashed: true });
    lines.push({ x1: bb.minX, z1: bb.minZ, x2: rx, z2: rz, dashed: true });
    // Valley (compluvio) line at inner L-corner
    lines.push({
      x1: rx,
      z1: rz,
      x2: bb.minX + wingW,
      z2: bb.minZ + wingD,
      dashed: false,
    });
  } else if (sec.preset === 'shed') {
    const bays = Math.max(2, Math.min(8, Math.round(sec.bayCount || 3)));
    for (let b = 1; b < bays; b++) {
      if (sec.ridgeDirection === 'x') {
        const z = bb.minZ + (bb.depth * b) / bays;
        lines.push({ x1: bb.minX, z1: z, x2: bb.maxX, z2: z, dashed: true });
      } else {
        const x = bb.minX + (bb.width * b) / bays;
        lines.push({ x1: x, z1: bb.minZ, x2: x, z2: bb.maxZ, dashed: true });
      }
    }
  }
  return lines;
}

export interface LifelineAnalysis {
  totalLengthM: number;
  segmentLengths: number[];
  intermediatePostsCount: number;
  cornerPostsCount: number;
  terminalPostsCount: number;
  totalSupportsCount: number;
  maxSegmentLengthM: number;
  overSpanWarning: boolean;
  estimatedDeflectionM: number;
  requiredClearanceM: number;
  availableClearanceM: number;
  clearanceOk: boolean;
  estimatedTerminalLoadKn: number;
}

export function analyzeLifelineRun(
  run: LifelineRun,
  project: RoofProject
): LifelineAnalysis {
  const pts = run.points;
  if (pts.length < 2) {
    return {
      totalLengthM: 0,
      segmentLengths: [],
      intermediatePostsCount: 0,
      cornerPostsCount: 0,
      terminalPostsCount: pts.length,
      totalSupportsCount: pts.length,
      maxSegmentLengthM: 0,
      overSpanWarning: false,
      estimatedDeflectionM: 0,
      requiredClearanceM: 4.8,
      availableClearanceM: project.eaveHeight,
      clearanceOk: project.eaveHeight >= 4.8,
      estimatedTerminalLoadKn: 0,
    };
  }

  const segmentLengths: number[] = [];
  let totalLengthM = 0;
  let intermediatePostsCount = 0;
  let maxSegmentLengthM = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ya = getRoofHeightAt(project, a.x, a.z);
    const yb = getRoofHeightAt(project, b.x, b.z);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dy = yb - ya;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    segmentLengths.push(len);
    totalLengthM += len;

    const subdivs = Math.max(1, Math.ceil(len / Math.max(3, run.maxSpanMeters)));
    const effectiveSpan = len / subdivs;
    if (effectiveSpan > maxSegmentLengthM) {
      maxSegmentLengthM = effectiveSpan;
    }
    if (subdivs > 1) {
      intermediatePostsCount += subdivs - 1;
    }
  }

  const cornerPostsCount = Math.max(0, pts.length - 2);
  const terminalPostsCount = 2;
  const totalSupportsCount =
    terminalPostsCount + cornerPostsCount + intermediatePostsCount;

  const effectiveMaxSpan = Math.min(maxSegmentLengthM, run.maxSpanMeters);
  const usersFactor = 1 + (Math.max(1, run.maxUsers) - 1) * 0.22;
  const absorberFactor = run.absorberMode === 'double' ? 0.92 : 1.04;
  const estimatedDeflectionM = Number(
    (0.45 + (effectiveMaxSpan / 15) * 1.15 * usersFactor * absorberFactor).toFixed(2)
  );

  const requiredClearanceM = Number((1.75 + 1.5 + estimatedDeflectionM + 1.0).toFixed(2));
  const availableClearanceM = Number(project.eaveHeight.toFixed(2));
  const clearanceOk = availableClearanceM >= requiredClearanceM;

  const estimatedTerminalLoadKn = Number(
    ((run.absorberMode === 'double' ? 11.2 : 13.8) + (run.maxUsers - 1) * 1.6).toFixed(1)
  );

  return {
    totalLengthM: Number(totalLengthM.toFixed(2)),
    segmentLengths,
    intermediatePostsCount,
    cornerPostsCount,
    terminalPostsCount,
    totalSupportsCount,
    maxSegmentLengthM: Number(maxSegmentLengthM.toFixed(2)),
    overSpanWarning: maxSegmentLengthM > run.maxSpanMeters,
    estimatedDeflectionM,
    requiredClearanceM,
    availableClearanceM,
    clearanceOk,
    estimatedTerminalLoadKn,
  };
}

export function getSubdividedPostPoints(
  run: LifelineRun
): Array<{ x: number; z: number; role: 'terminal' | 'corner' | 'intermediate' }> {
  const out: Array<{ x: number; z: number; role: 'terminal' | 'corner' | 'intermediate' }> = [];
  const pts = run.points;
  if (pts.length === 0) return out;

  for (let i = 0; i < pts.length; i++) {
    const role = i === 0 || i === pts.length - 1 ? 'terminal' : 'corner';
    out.push({ x: pts[i].x, z: pts[i].z, role });

    if (i < pts.length - 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const subdivs = Math.max(1, Math.ceil(dist / Math.max(3, run.maxSpanMeters)));
      for (let s = 1; s < subdivs; s++) {
        const t = s / subdivs;
        out.push({
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          role: 'intermediate',
        });
      }
    }
  }
  return out;
}

export function recommendTowerCode(insulationThicknessMm: number): string {
  if (insulationThicknessMm <= 80) return 'TOWER300';
  if (insulationThicknessMm <= 160) return 'TOWER400';
  if (insulationThicknessMm <= 240) return 'TOWER500';
  if (insulationThicknessMm <= 320) return 'TOWER600';
  return 'TOWER800';
}

export function generateQuoteItemsFromProject(
  job: Pick<Job, 'substrate' | 'insulationThicknessMm' | 'roofCover' | 'roofProject'>,
  catalog: RothoblaasProduct[]
): QuoteLineItem[] {
  const findProduct = (code: string) => catalog.find((p) => p.code === code);
  const aggregated = new Map<
    string,
    {
      code: string;
      description: string;
      category: QuoteLineItem['category'];
      unit: string;
      qty: number;
      unitPrice: number;
    }
  >();

  const addItem = (
    code: string,
    qty: number,
    fallbackDesc: string,
    category: QuoteLineItem['category'],
    fallbackUnit: string,
    fallbackPrice: number
  ) => {
    if (qty <= 0) return;
    const prod = findProduct(code);
    const existing = aggregated.get(code);
    if (existing) {
      existing.qty += qty;
    } else {
      aggregated.set(code, {
        code,
        description: prod ? prod.name : fallbackDesc,
        category,
        unit: prod ? prod.unit : fallbackUnit,
        qty,
        unitPrice: prod ? prod.unitPrice : fallbackPrice,
      });
    }
  };

  let totalCableM = 0;
  let totalSupports = 0;

  for (const run of job.roofProject.lifelines) {
    const analysis = analyzeLifelineRun(run, job.roofProject);
    if (analysis.totalLengthM <= 0) continue;

    const cableWithAllowance = Math.ceil(analysis.totalLengthM * 1.1);
    totalCableM += cableWithAllowance;

    addItem(
      'CABLE8',
      cableWithAllowance,
      'CABLE Ø8 — Fune Inox AISI 316',
      'Materiale Rothoblaas',
      'm',
      9.8
    );

    if (run.absorberMode === 'double') {
      addItem('SPEAREVO', 2, 'SPEAREVO — Assorbitore e Tensionatore', 'Materiale Rothoblaas', 'pz', 248);
    } else {
      addItem('SPEAREVO', 1, 'SPEAREVO — Assorbitore e Tensionatore', 'Materiale Rothoblaas', 'pz', 248);
      addItem('PATROLEND', 1, 'PATROLEND — Terminale Fisso', 'Materiale Rothoblaas', 'pz', 68.5);
    }

    if (analysis.intermediatePostsCount > 0) {
      addItem('PASINT', analysis.intermediatePostsCount, 'PASINT — Passante Intermedio', 'Materiale Rothoblaas', 'pz', 54);
    }
    if (analysis.cornerPostsCount > 0) {
      addItem('PASANG', analysis.cornerPostsCount, 'PASANG — Deviazione Angolare 90°', 'Materiale Rothoblaas', 'pz', 92);
    }

    if (job.substrate === 'Lamiera Grecata') {
      const endAndCorner = analysis.terminalPostsCount + analysis.cornerPostsCount;
      addItem('SHIELD', endAndCorner, 'SHIELD — Supporto Lamiera Grecata', 'Materiale Rothoblaas', 'pz', 134);
      if (analysis.intermediatePostsCount > 0) {
        addItem('SHIELD2', analysis.intermediatePostsCount, 'SHIELD 2 — Supporto Intermedio Lamiera', 'Materiale Rothoblaas', 'pz', 112);
      }
      totalSupports += analysis.totalSupportsCount;
    } else {
      const supportCode =
        run.supportCode && run.supportCode.startsWith('TOWER')
          ? run.supportCode
          : recommendTowerCode(job.insulationThicknessMm);
      addItem(
        supportCode,
        analysis.totalSupportsCount,
        `${supportCode} — Paletto Strutturale`,
        'Materiale Rothoblaas',
        'pz',
        125
      );
      totalSupports += analysis.totalSupportsCount;
    }

    addItem('SLIDE2', Math.max(1, run.maxUsers), 'SLIDE 2 — Navetta Scorrevole Inox', 'Materiale Rothoblaas', 'pz', 138);
  }

  for (const anchor of job.roofProject.anchors) {
    addItem(
      anchor.productCode,
      1,
      `${anchor.productCode} — Punto di Ancoraggio Singolo`,
      'Materiale Rothoblaas',
      'pz',
      48
    );
    if (anchor.productCode === 'AOS01' && job.substrate !== 'Lamiera Grecata') {
      const towerCode = recommendTowerCode(job.insulationThicknessMm);
      addItem(towerCode, 1, `${towerCode} — Paletto Strutturale`, 'Materiale Rothoblaas', 'pz', 125);
      totalSupports += 1;
    } else if (anchor.productCode === 'AOS01' && job.substrate === 'Lamiera Grecata') {
      addItem('SHIELD', 1, 'SHIELD — Supporto Lamiera Grecata', 'Materiale Rothoblaas', 'pz', 134);
      totalSupports += 1;
    }
  }

  const totalAnchorPoints = totalSupports + job.roofProject.anchors.length;
  if (totalAnchorPoints > 0) {
    if (job.substrate === 'Legno') {
      addItem('KIT_VITI_LEGNO', totalAnchorPoints, 'KIT VITI STRUTTURALI HBS/VGZ', 'Fissaggi & Tenuta', 'kit', 19.5);
      addItem('MULTIPLATE', Math.max(2, Math.ceil(totalSupports * 0.5)), 'MULTIPLATE — Contropiastra Legno', 'Fissaggi & Tenuta', 'pz', 32);
    } else if (job.substrate === 'Calcestruzzo') {
      addItem('KIT_CHIMICO_CLS', totalAnchorPoints, 'KIT ANCORANTE CHIMICO + BARRE M12', 'Fissaggi & Tenuta', 'kit', 29);
      addItem('KRAKEN', Math.max(2, Math.ceil(job.roofProject.anchors.length)), 'KRAKEN — Piastra Laterocemento', 'Fissaggi & Tenuta', 'pz', 38);
    } else if (job.substrate === 'Lamiera Grecata') {
      addItem('KIT_RIVETTI_SHIELD', totalAnchorPoints, 'KIT RIVETTI STRUTTURALI INOX + EPDM', 'Fissaggi & Tenuta', 'kit', 22);
    } else {
      addItem('SPEVOBAR', totalAnchorPoints, 'SPEVOBAR — Kit Bulloneria M12', 'Fissaggi & Tenuta', 'kit', 24);
    }

    if (job.roofCover === 'Guaina Bituminosa' && totalSupports > 0) {
      addItem('MANICAPOST', totalSupports, 'MANICA POST — Manicotto Impermeabilizzante', 'Fissaggi & Tenuta', 'pz', 28);
    }

    addItem('CARTELLO_UNI', 1, 'CARTELLO IDENTIFICATIVO IMPIANTO (UNI 11578)', 'Materiale Rothoblaas', 'pz', 32);
  }

  if (totalAnchorPoints > 0 || totalCableM > 0) {
    const installDays = Math.max(1, Math.ceil((totalSupports + job.roofProject.anchors.length) / 6));
    aggregated.set('SRV_PROG', {
      code: 'SRV-ETC',
      description: 'Progettazione Esecutiva, Relazione di Calcolo ed Elaborato Tecnico Copertura (ETC)',
      category: 'Manodopera & Servizi',
      unit: 'a corpo',
      qty: 1,
      unitPrice: 450,
    });
    aggregated.set('SRV_POSA', {
      code: 'SRV-POSA',
      description: 'Posa in opera certificata sistema anticaduta con ripristino impermeabilizzazione',
      category: 'Manodopera & Servizi',
      unit: 'gg-sq',
      qty: installDays,
      unitPrice: 680,
    });
    aggregated.set('SRV_COLL', {
      code: 'SRV-COLL',
      description: 'Prove di serraggio dinamometrico, collaudo finale e Dichiarazione Corretta Posa',
      category: 'Manodopera & Servizi',
      unit: 'a corpo',
      qty: 1,
      unitPrice: 280,
    });
  }

  let idx = 1;
  return Array.from(aggregated.values()).map((entry) => ({
    id: `qitem-${idx++}-${entry.code}`,
    code: entry.code,
    description: entry.description,
    category: entry.category,
    unit: entry.unit,
    quantity: entry.qty,
    unitPrice: entry.unitPrice,
    source: 'auto',
  }));
}
