import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Layers, Shield } from 'lucide-react';
import type { RoofCoverType, RoofProject, RoofSection, SubstrateType } from '../types';
import {
  getAllRoofSections,
  getBoundingBox,
  getRoofHeightAt,
  getSectionHeightAt,
  getSubdividedPostPoints,
  pointInPolygon,
} from '../utils/roofGeometry';

interface RoofViewport3DProps {
  project: RoofProject;
  substrate: SubstrateType;
  roofCover: RoofCoverType;
  className?: string;
}

type CameraPreset = 'iso' | 'top' | 'front' | 'ridge';

const _targetVec = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralRoofTexture(
  roofCover: RoofCoverType,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (roofCover === 'Tegole / Coppi') {
      ctx.fillStyle = '#B45339';
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(0, y, 512, 4);
        for (let x = 0; x < 512; x += 48) {
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(x + (y % 64 === 0 ? 0 : 24), y, 3, 32);
        }
      }
    } else if (roofCover === 'Lamiera Grecata' || roofCover === 'Pannello Sandwich') {
      ctx.fillStyle = roofCover === 'Lamiera Grecata' ? '#64748B' : '#94A3B8';
      ctx.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 32) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x, 0, 12, 512);
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.fillRect(x + 12, 0, 6, 512);
      }
    } else if (roofCover === 'Guaina Bituminosa') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = 'rgba(15,23,42,0.18)';
        ctx.fillRect(0, y, 512, 3);
      }
    } else {
      ctx.fillStyle = '#71717A';
      ctx.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, 0, 3, 512);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x + 3, 0, 3, 512);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

function createTowerPostGroup(
  heightM: number,
  isShield: boolean,
  materials: {
    galvanized: THREE.Material;
    stainless: THREE.Material;
    darkRubber: THREE.Material;
    safetyOrange: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();

  if (isShield) {
    const epdm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.24), materials.darkRubber);
    epdm.position.y = 0.0125;
    g.add(epdm);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.22), materials.stainless);
    saddle.position.y = 0.07;
    saddle.castShadow = true;
    g.add(saddle);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.12, 12), materials.stainless);
    head.position.y = 0.16;
    head.castShadow = true;
    g.add(head);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.01, 8, 16), materials.safetyOrange);
    collar.position.y = 0.22;
    g.add(collar);
  } else {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.24), materials.galvanized);
    base.position.y = 0.01;
    base.castShadow = true;
    g.add(base);

    const boltGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.025, 6);
    const offsets = [
      [-0.085, -0.085],
      [0.085, -0.085],
      [-0.085, 0.085],
      [0.085, 0.085],
    ];
    for (const [bx, bz] of offsets) {
      const bolt = new THREE.Mesh(boltGeo, materials.stainless);
      bolt.position.set(bx, 0.025, bz);
      g.add(bolt);
    }

    const postH = Math.max(0.28, heightM);
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.042, postH, 14),
      materials.galvanized
    );
    col.position.y = 0.02 + postH / 2;
    col.castShadow = true;
    g.add(col);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), materials.stainless);
    cap.position.y = 0.02 + postH;
    g.add(cap);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.011, 8, 16), materials.safetyOrange);
    ring.position.y = 0.04 + postH;
    g.add(ring);
  }

  return g;
}

function createSpearevoGroup(
  dir: THREE.Vector3,
  materials: {
    stainless: THREE.Material;
    safetyOrange: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.36, 14),
    materials.stainless
  );
  body.rotation.z = Math.PI / 2;
  g.add(body);

  const springBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.08, 14),
    materials.safetyOrange
  );
  springBand.rotation.z = Math.PI / 2;
  springBand.position.x = 0.08;
  g.add(springBand);

  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
  g.quaternion.copy(q);
  return g;
}

function buildSectionMeshes(
  sec: RoofSection,
  buildingGroup: THREE.Group,
  roofDeckGroup: THREE.Group,
  safetyGroup: THREE.Group,
  mats: {
    wallMat: THREE.Material;
    roofMat: THREE.Material;
    domeMat: THREE.Material;
    glassMat: THREE.Material;
    stainlessMat: THREE.Material;
  }
) {
  const poly = sec.polygon;
  if (poly.length < 3) return;
  const bb = getBoundingBox(poly);

  // 1. Extruded perimeter walls from ground (y=0.12) up to sloped/curved roof eave
  const wallVerts: number[] = [];
  const subSteps = sec.preset === 'volta' ? 12 : sec.preset === 'shed' ? 16 : 2;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    for (let s = 0; s < subSteps; s++) {
      const t0 = s / subSteps;
      const t1 = (s + 1) / subSteps;
      const x1 = a.x + (b.x - a.x) * t0;
      const z1 = a.z + (b.z - a.z) * t0;
      const x2 = a.x + (b.x - a.x) * t1;
      const z2 = a.z + (b.z - a.z) * t1;
      const h1 = getSectionHeightAt(sec, x1, z1);
      const h2 = getSectionHeightAt(sec, x2, z2);
      wallVerts.push(x1, 0.12, z1, x2, 0.12, z2, x2, h2, z2);
      wallVerts.push(x1, 0.12, z1, x2, h2, z2, x1, h1, z1);
    }
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallVerts, 3));
  wallGeo.computeVertexNormals();
  const wallMesh = new THREE.Mesh(wallGeo, mats.wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  buildingGroup.add(wallMesh);

  // 2. Specialized Roof Deck Surfaces
  if (sec.preset === 'cupola') {
    const segs = 28;
    const rings = 12;
    const rx = bb.width / 2;
    const rz = bb.depth / 2;
    const domeVerts: number[] = [];
    const domeUvs: number[] = [];
    const hMax = Math.max(0.4, sec.domeHeight);

    for (let r = 0; r < rings; r++) {
      const f0 = r / rings;
      const f1 = (r + 1) / rings;
      const y0 = sec.eaveHeight + hMax * Math.sqrt(Math.max(0, 1 - f0 * f0));
      const y1 = sec.eaveHeight + hMax * Math.sqrt(Math.max(0, 1 - f1 * f1));

      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;

        const x00 = bb.cx + Math.cos(a0) * rx * f0;
        const z00 = bb.cz + Math.sin(a0) * rz * f0;
        const x01 = bb.cx + Math.cos(a1) * rx * f0;
        const z01 = bb.cz + Math.sin(a1) * rz * f0;
        const x10 = bb.cx + Math.cos(a0) * rx * f1;
        const z10 = bb.cz + Math.sin(a0) * rz * f1;
        const x11 = bb.cx + Math.cos(a1) * rx * f1;
        const z11 = bb.cz + Math.sin(a1) * rz * f1;

        domeVerts.push(x00, y0, z00, x10, y1, z10, x11, y1, z11);
        domeUvs.push(i / segs, f0, i / segs, f1, (i + 1) / segs, f1);
        if (r > 0) {
          domeVerts.push(x00, y0, z00, x11, y1, z11, x01, y0, z01);
          domeUvs.push(i / segs, f0, (i + 1) / segs, f1, (i + 1) / segs, f0);
        }
      }
    }
    const domeGeo = new THREE.BufferGeometry();
    domeGeo.setAttribute('position', new THREE.Float32BufferAttribute(domeVerts, 3));
    domeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(domeUvs, 2));
    domeGeo.computeVertexNormals();
    const domeMesh = new THREE.Mesh(domeGeo, mats.domeMat);
    domeMesh.castShadow = true;
    domeMesh.receiveShadow = true;
    roofDeckGroup.add(domeMesh);

    // Apex skylight lantern collar
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(rx, rz) * 0.14, Math.min(rx, rz) * 0.18, 0.25, 16),
      mats.stainlessMat
    );
    lantern.position.set(bb.cx, sec.eaveHeight + hMax + 0.08, bb.cz);
    lantern.castShadow = true;
    roofDeckGroup.add(lantern);
  } else if (sec.preset === 'shed') {
    const bays = Math.max(2, Math.min(8, Math.round(sec.bayCount || 3)));
    const rad = (sec.pitchDeg * Math.PI) / 180;
    const tanVal = Math.tan(rad);
    const roofVerts: number[] = [];
    const roofUvs: number[] = [];
    const riserVerts: number[] = [];

    for (let b = 0; b < bays; b++) {
      if (sec.ridgeDirection === 'x') {
        const z0 = bb.minZ + (bb.depth * b) / bays;
        const z1 = bb.minZ + (bb.depth * (b + 1)) / bays;
        const y0 = sec.eaveHeight;
        const y1 = sec.eaveHeight + (z1 - z0) * tanVal;

        roofVerts.push(bb.minX, y0, z0, bb.minX, y1, z1, bb.maxX, y1, z1);
        roofVerts.push(bb.minX, y0, z0, bb.maxX, y1, z1, bb.maxX, y0, z0);
        roofUvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);

        // Vertical clerestory drop between sawtooth bays
        riserVerts.push(bb.minX, y1, z1, bb.minX, y0, z1, bb.maxX, y0, z1);
        riserVerts.push(bb.minX, y1, z1, bb.maxX, y0, z1, bb.maxX, y1, z1);
      } else {
        const x0 = bb.minX + (bb.width * b) / bays;
        const x1 = bb.minX + (bb.width * (b + 1)) / bays;
        const y0 = sec.eaveHeight;
        const y1 = sec.eaveHeight + (x1 - x0) * tanVal;

        roofVerts.push(x0, y0, bb.minZ, x1, y1, bb.minZ, x1, y1, bb.maxZ);
        roofVerts.push(x0, y0, bb.minZ, x1, y1, bb.maxZ, x0, y0, bb.maxZ);
        roofUvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);

        riserVerts.push(x1, y1, bb.minZ, x1, y0, bb.minZ, x1, y0, bb.maxZ);
        riserVerts.push(x1, y1, bb.minZ, x1, y0, bb.maxZ, x1, y1, bb.maxZ);
      }
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofVerts, 3));
    sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
    sGeo.computeVertexNormals();
    const sMesh = new THREE.Mesh(sGeo, mats.roofMat);
    sMesh.castShadow = true;
    sMesh.receiveShadow = true;
    roofDeckGroup.add(sMesh);

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(riserVerts, 3));
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, mats.glassMat);
    roofDeckGroup.add(rMesh);
  } else if (sec.preset === 'custom') {
    // Radial sampling around centroid for arbitrary custom polygons
    const roofVerts: number[] = [];
    const roofUvs: number[] = [];
    const rings = 12;
    const center = { x: bb.cx, z: bb.cz };
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      for (let r = 0; r < rings; r++) {
        const t0 = r / rings;
        const t1 = (r + 1) / rings;
        const p00 = { x: center.x + (a.x - center.x) * t0, z: center.z + (a.z - center.z) * t0 };
        const p01 = { x: center.x + (b.x - center.x) * t0, z: center.z + (b.z - center.z) * t0 };
        const p10 = { x: center.x + (a.x - center.x) * t1, z: center.z + (a.z - center.z) * t1 };
        const p11 = { x: center.x + (b.x - center.x) * t1, z: center.z + (b.z - center.z) * t1 };

        const y00 = getSectionHeightAt(sec, p00.x, p00.z);
        const y01 = getSectionHeightAt(sec, p01.x, p01.z);
        const y10 = getSectionHeightAt(sec, p10.x, p10.z);
        const y11 = getSectionHeightAt(sec, p11.x, p11.z);

        const pushTri = (
          ax: number, ay: number, az: number,
          bx: number, by: number, bz: number,
          cx: number, cy: number, cz: number
        ) => {
          roofVerts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
          roofUvs.push(
            (ax - bb.minX) / bb.width,
            (az - bb.minZ) / bb.depth,
            (bx - bb.minX) / bb.width,
            (bz - bb.minZ) / bb.depth,
            (cx - bb.minX) / bb.width,
            (cz - bb.minZ) / bb.depth
          );
        };
        pushTri(p00.x, y00, p00.z, p10.x, y10, p10.z, p11.x, y11, p11.z);
        if (r > 0) {
          pushTri(p00.x, y00, p00.z, p11.x, y11, p11.z, p01.x, y01, p01.z);
        }
      }
    }
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofVerts, 3));
    roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
    roofGeo.computeVertexNormals();
    const roofMesh = new THREE.Mesh(roofGeo, mats.roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    roofDeckGroup.add(roofMesh);
  } else {
    // High-resolution grid clipped by polygon (handles capanna, padiglione, monofalda, piano, elle, mansarda, volta crisply!)
    const nx = 24;
    const nz = 24;
    const roofVerts: number[] = [];
    const roofUvs: number[] = [];

    for (let ix = 0; ix < nx; ix++) {
      const x0 = bb.minX + (bb.width * ix) / nx;
      const x1 = bb.minX + (bb.width * (ix + 1)) / nx;
      for (let iz = 0; iz < nz; iz++) {
        const z0 = bb.minZ + (bb.depth * iz) / nz;
        const z1 = bb.minZ + (bb.depth * (iz + 1)) / nz;

        const midX = (x0 + x1) / 2;
        const midZ = (z0 + z1) / 2;
        if (!pointInPolygon(midX, midZ, poly)) continue;

        const y00 = getSectionHeightAt(sec, x0, z0);
        const y10 = getSectionHeightAt(sec, x1, z0);
        const y11 = getSectionHeightAt(sec, x1, z1);
        const y01 = getSectionHeightAt(sec, x0, z1);

        roofVerts.push(x0, y00, z0, x0, y01, z1, x1, y11, z1);
        roofVerts.push(x0, y00, z0, x1, y11, z1, x1, y10, z0);
        roofUvs.push(
          ix / nx, iz / nz,
          ix / nx, (iz + 1) / nz,
          (ix + 1) / nx, (iz + 1) / nz,
          ix / nx, iz / nz,
          (ix + 1) / nx, (iz + 1) / nz,
          (ix + 1) / nx, iz / nz
        );
      }
    }

    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofVerts, 3));
    roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
    roofGeo.computeVertexNormals();
    const roofMesh = new THREE.Mesh(roofGeo, mats.roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    roofDeckGroup.add(roofMesh);
  }

  // Eave perimeter fascia outline & safety highlight
  const eavePts = poly.map(
    (p) => new THREE.Vector3(p.x, getSectionHeightAt(sec, p.x, p.z) + 0.03, p.z)
  );
  eavePts.push(eavePts[0].clone());
  roofDeckGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(eavePts),
      new THREE.LineBasicMaterial({ color: 0x0f172a })
    )
  );

  const hazPts = eavePts.map((p) => new THREE.Vector3(p.x, p.y + 0.04, p.z));
  safetyGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(hazPts),
      new THREE.LineBasicMaterial({ color: 0xea580c })
    )
  );
}

export const RoofViewport3D: React.FC<RoofViewport3DProps> = ({
  project,
  substrate,
  roofCover,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [showSafetyZones, setShowSafetyZones] = useState(true);
  const [explodeRatio, setExplodeRatio] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const sceneStateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    buildingGroup: THREE.Group;
    roofDeckGroup: THREE.Group;
    lifelineGroup: THREE.Group;
    safetyGroup: THREE.Group;
    requestRender: () => void;
    camTransitionActive: boolean;
    explodeCurrent: number;
    explodeTarget: number;
    roofTex: THREE.CanvasTexture | null;
    maxAniso: number;
  } | null>(null);

  const triggerCameraPreset = (preset: CameraPreset) => {
    const st = sceneStateRef.current;
    if (!st) return;
    const allPts = getAllRoofSections(project).flatMap((s) => s.polygon);
    const bb = getBoundingBox(allPts);
    const span = Math.max(bb.width, bb.depth, 10);
    const centerY = project.eaveHeight + 1.2;
    _targetGoal.set(bb.cx, centerY, bb.cz);

    if (preset === 'iso') {
      _camGoal.set(bb.cx + span * 0.95, project.eaveHeight + span * 0.72, bb.cz + span * 0.95);
    } else if (preset === 'top') {
      _camGoal.set(bb.cx, project.eaveHeight + span * 1.45, bb.cz + 0.01);
    } else if (preset === 'front') {
      _camGoal.set(bb.cx, project.eaveHeight + 2.5, bb.cz + span * 1.25);
    } else {
      _camGoal.set(bb.cx + span * 0.52, project.eaveHeight + span * 0.38, bb.cz - span * 0.48);
    }
    st.camTransitionActive = true;
    st.requestRender();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f7);
    scene.fog = new THREE.Fog(0xeef2f7, 45, 125);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 800) / (container.clientHeight || 500),
      0.1,
      200
    );
    camera.position.set(16, 14, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 4;
    controls.maxDistance = 75;

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 80;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 26;
    keyLight.shadow.camera.bottom = -26;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rimLight.position.set(-16, 12, -18);
    scene.add(rimLight);

    const groundGeo = new THREE.PlaneGeometry(160, 160);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(80, 80, 0x94a3b8, 0xcbd5e1);
    grid.position.y = 0.015;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.45;
    }
    scene.add(grid);

    const buildingGroup = new THREE.Group();
    const roofDeckGroup = new THREE.Group();
    const lifelineGroup = new THREE.Group();
    const safetyGroup = new THREE.Group();
    scene.add(buildingGroup);
    scene.add(roofDeckGroup);
    scene.add(lifelineGroup);
    scene.add(safetyGroup);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const st = sceneStateRef.current;
        let needsAnother = false;

        if (st) {
          if (st.camTransitionActive) {
            const k = 7.5;
            const alpha = 1 - Math.exp(-k * dt);
            camera.position.lerp(_camGoal, alpha);
            controls.target.lerp(_targetGoal, alpha);
            if (
              camera.position.distanceTo(_camGoal) < 0.05 &&
              controls.target.distanceTo(_targetGoal) < 0.05
            ) {
              camera.position.copy(_camGoal);
              controls.target.copy(_targetGoal);
              st.camTransitionActive = false;
            } else {
              needsAnother = true;
            }
          }

          if (Math.abs(st.explodeCurrent - st.explodeTarget) > 0.005) {
            st.explodeCurrent = THREE.MathUtils.damp(
              st.explodeCurrent,
              st.explodeTarget,
              8,
              dt
            );
            st.roofDeckGroup.position.y = st.explodeCurrent * 1.1;
            st.lifelineGroup.position.y = st.explodeCurrent * 1.9;
            needsAnother = true;
          } else if (st.explodeCurrent !== st.explodeTarget) {
            st.explodeCurrent = st.explodeTarget;
            st.roofDeckGroup.position.y = st.explodeCurrent * 1.1;
            st.lifelineGroup.position.y = st.explodeCurrent * 1.9;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnother) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      if (sceneStateRef.current) {
        sceneStateRef.current.camTransitionActive = false;
      }
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneStateRef.current = {
      scene,
      camera,
      renderer,
      controls,
      buildingGroup,
      roofDeckGroup,
      lifelineGroup,
      safetyGroup,
      requestRender,
      camTransitionActive: false,
      explodeCurrent: 0,
      explodeTarget: 0,
      roofTex: null,
      maxAniso: renderer.capabilities.getMaxAnisotropy(),
    };

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      sceneStateRef.current?.roofTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneStateRef.current = null;
    };
  }, []);

  // Rebuild all roof sections, cupolas, multi-slopes & Rothoblaas lifelines
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            (node as THREE.Mesh).geometry.dispose();
          }
        });
      }
    };

    clearGroup(st.buildingGroup);
    clearGroup(st.roofDeckGroup);
    clearGroup(st.lifelineGroup);
    clearGroup(st.safetyGroup);

    st.roofTex?.dispose();
    const roofTex = createProceduralRoofTexture(roofCover, st.maxAniso);
    st.roofTex = roofTex;

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.85,
      metalness: 0.05,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.75,
      metalness: 0.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: roofCover === 'Lamiera Grecata' ? 0.35 : 0.72,
      metalness: roofCover === 'Lamiera Grecata' || roofCover === 'Aggraffata' ? 0.65 : 0.08,
      side: THREE.DoubleSide,
    });
    const domeMat = new THREE.MeshPhysicalMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.78,
      clearcoat: 0.35,
      side: THREE.DoubleSide,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const galvanizedMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.38,
      metalness: 0.82,
    });
    const stainlessMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.92,
    });
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.05,
    });
    const safetyOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.35,
      metalness: 0.15,
    });
    const safetyBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.35,
      metalness: 0.25,
    });
    const accessGreenMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.5,
      metalness: 0.15,
    });

    const sections = getAllRoofSections(project);
    const allPts = sections.flatMap((s) => s.polygon);
    const overallBb = getBoundingBox(allPts);

    // 1. Contact Grounding Slab encompassing all roofs
    const padGeo = new THREE.BoxGeometry(overallBb.width + 2.8, 0.12, overallBb.depth + 2.8);
    const padMesh = new THREE.Mesh(padGeo, slabMat);
    padMesh.position.set(overallBb.cx, 0.06, overallBb.cz);
    padMesh.receiveShadow = true;
    st.buildingGroup.add(padMesh);

    // 2. Render every roof section (main + cupolas + additional roofs)
    for (const sec of sections) {
      buildSectionMeshes(sec, st.buildingGroup, st.roofDeckGroup, st.safetyGroup, {
        wallMat,
        roofMat,
        domeMat,
        glassMat,
        stainlessMat,
      });
    }

    // 3. Access Hatch
    if (project.accessPoint) {
      const ay = getRoofHeightAt(project, project.accessPoint.x, project.accessPoint.z);
      const hatch = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), accessGreenMat);
      frame.position.y = 0.08;
      frame.castShadow = true;
      hatch.add(frame);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.82), galvanizedMat);
      lid.position.y = 0.18;
      hatch.add(lid);
      hatch.position.set(project.accessPoint.x, ay, project.accessPoint.z);
      st.roofDeckGroup.add(hatch);
    }

    // 4. Rothoblaas Lifelines automatically snapped to highest roof/dome/wing elevation
    const isShield = substrate === 'Lamiera Grecata';
    const postHeightM = isShield ? 0.22 : 0.42;

    for (const run of project.lifelines) {
      const posts = getSubdividedPostPoints(run);
      const cablePoints: THREE.Vector3[] = [];

      for (const p of posts) {
        const py = getRoofHeightAt(project, p.x, p.z);
        const postGrp = createTowerPostGroup(postHeightM, isShield, {
          galvanized: galvanizedMat,
          stainless: stainlessMat,
          darkRubber: darkRubberMat,
          safetyOrange: safetyOrangeMat,
        });
        postGrp.position.set(p.x, py, p.z);
        st.lifelineGroup.add(postGrp);

        cablePoints.push(new THREE.Vector3(p.x, py + postHeightM + 0.03, p.z));
      }

      if (cablePoints.length >= 2) {
        const path = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 0; i < cablePoints.length - 1; i++) {
          path.add(new THREE.LineCurve3(cablePoints[i], cablePoints[i + 1]));
        }
        const cableGeo = new THREE.TubeGeometry(path, cablePoints.length * 14, 0.022, 8, false);
        const cableMesh = new THREE.Mesh(cableGeo, safetyOrangeMat);
        cableMesh.castShadow = true;
        st.lifelineGroup.add(cableMesh);

        const startDir = _targetVec.subVectors(cablePoints[1], cablePoints[0]).normalize();
        const startAbs = createSpearevoGroup(startDir, {
          stainless: stainlessMat,
          safetyOrange: safetyOrangeMat,
        });
        startAbs.position.copy(cablePoints[0]).addScaledVector(startDir, 0.22);
        st.lifelineGroup.add(startAbs);

        if (run.absorberMode === 'double') {
          const n = cablePoints.length;
          const endDir = _targetVec.subVectors(cablePoints[n - 2], cablePoints[n - 1]).normalize();
          const endAbs = createSpearevoGroup(endDir, {
            stainless: stainlessMat,
            safetyOrange: safetyOrangeMat,
          });
          endAbs.position.copy(cablePoints[n - 1]).addScaledVector(endDir, 0.22);
          st.lifelineGroup.add(endAbs);
        }
      }
    }

    // 5. Single Anchors
    for (const anc of project.anchors) {
      const ay = getRoofHeightAt(project, anc.x, anc.z);
      const ancGrp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 14), stainlessMat);
      base.position.y = 0.015;
      ancGrp.add(base);

      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 10, 18), safetyBlueMat);
      eye.position.y = 0.1;
      eye.castShadow = true;
      ancGrp.add(eye);

      ancGrp.position.set(anc.x, ay, anc.z);
      st.lifelineGroup.add(ancGrp);

      const ringGeo = new THREE.RingGeometry(2.15, 2.25, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x1d4ed8,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(anc.x, ay + 0.05, anc.z);
      st.safetyGroup.add(ringMesh);
    }

    st.safetyGroup.visible = showSafetyZones;
    st.controls.target.set(overallBb.cx, project.eaveHeight + 1.0, overallBb.cz);
    st.requestRender();
  }, [project, substrate, roofCover, showSafetyZones]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    st.safetyGroup.visible = showSafetyZones;
    st.explodeTarget = explodeRatio;
    st.requestRender();
  }, [showSafetyZones, explodeRatio]);

  const sectionCount = getAllRoofSections(project).length;

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#EEF2F7] ${className}`}>
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F8FAFC] p-6 text-center">
          <div className="max-w-sm border border-[#CBD5E1] bg-white rounded-lg p-6">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Viewport 3D non disponibile
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Il contesto WebGL è stato sospeso dal browser. Usa la vista Planimetria 2D per continuare la progettazione.
            </p>
          </div>
        </div>
      )}

      <div className="absolute top-3 left-3 z-10 pointer-events-none bg-white/95 border border-[#CBD5E1] rounded-md px-3 py-1.5 text-xs text-[#334155]">
        <span className="font-semibold text-[#0F172A]">Modello 3D Copertura</span>
        <span className="mx-1.5 text-[#94A3B8]" aria-hidden="true">·</span>
        <span>{sectionCount} {sectionCount === 1 ? 'corpo' : 'corpi'}</span>
        <span className="mx-1.5 text-[#94A3B8]" aria-hidden="true">·</span>
        <span>{substrate}</span>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-transform duration-200"
        style={{ maxWidth: 'min(880px, 94vw)' }}
      >
        <button
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-[#334155] bg-white border border-[#CBD5E1] rounded-md shadow-sm hover:bg-[#F8FAFC] whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Mostra Controlli 3D</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Nascondi Controlli</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="bg-white/95 border border-[#CBD5E1] rounded-lg px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-1">
              {(
                [
                  ['iso', 'Assonometria'],
                  ['top', 'Pianta'],
                  ['front', 'Prospetto'],
                  ['ridge', 'Colmo'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  onClick={() => triggerCameraPreset(preset)}
                  className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded hover:bg-[#1D4ED8] hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-[#E2E8F0]" />

            <button
              onClick={() => setShowSafetyZones((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                showSafetyZones
                  ? 'bg-[#FFF7ED] text-[#EA580C] border border-[#FDBA74]'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Zone Sicurezza</span>
            </button>

            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#475569]" />
              <span className="text-xs font-medium text-[#475569] whitespace-nowrap">
                Esploso:
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explodeRatio}
                onChange={(e) => setExplodeRatio(Number(e.target.value))}
                className="w-24 accent-[#1D4ED8]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
