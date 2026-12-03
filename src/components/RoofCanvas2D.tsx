import React, { useMemo, useRef, useState } from 'react';
import type { Point2D, RoofProject, RoofSection } from '../types';
import {
  analyzeLifelineRun,
  getAllRoofSections,
  getBoundingBox,
  getSectionRidgeLines,
  getSubdividedPostPoints,
} from '../utils/roofGeometry';

export type CadTool =
  | 'select'
  | 'add_lifeline'
  | 'add_anchor'
  | 'set_access'
  | 'add_vertex';

interface RoofCanvas2DProps {
  project: RoofProject;
  readOnly?: boolean;
  tool?: CadTool;
  snapToGrid?: boolean;
  selectedSectionId?: string;
  selectedLifelineId?: string | null;
  selectedAnchorId?: string | null;
  draftLifelinePoints?: Point2D[];
  onChangeProject?: (next: RoofProject) => void;
  onSelectSection?: (id: string) => void;
  onSelectLifeline?: (id: string | null) => void;
  onSelectAnchor?: (id: string | null) => void;
  onAddDraftPoint?: (pt: Point2D) => void;
  onFinishDraftLifeline?: () => void;
  onDropAnchor?: (pt: Point2D) => void;
  onSetAccessPoint?: (pt: Point2D) => void;
  className?: string;
}

type DragTarget =
  | { kind: 'poly-vertex'; sectionId: string; index: number }
  | { kind: 'section-move'; sectionId: string; startPt: Point2D; origSection: RoofSection }
  | { kind: 'lifeline-point'; runId: string; index: number }
  | { kind: 'anchor'; anchorId: string }
  | { kind: 'access' };

export const RoofCanvas2D: React.FC<RoofCanvas2DProps> = ({
  project,
  readOnly = false,
  tool = 'select',
  snapToGrid = true,
  selectedSectionId = 'main',
  selectedLifelineId = null,
  selectedAnchorId = null,
  draftLifelinePoints = [],
  onChangeProject,
  onSelectSection,
  onSelectLifeline,
  onSelectAnchor,
  onAddDraftPoint,
  onFinishDraftLifeline,
  onDropAnchor,
  onSetAccessPoint,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [hoverPoint, setHoverPoint] = useState<Point2D | null>(null);

  const sections = useMemo(() => getAllRoofSections(project), [project]);
  const allPolyPts = useMemo(
    () => sections.flatMap((s) => s.polygon),
    [sections]
  );
  const bb = useMemo(() => getBoundingBox(allPolyPts), [allPolyPts]);
  const mainBb = useMemo(() => getBoundingBox(project.polygon), [project.polygon]);

  const pad = Math.max(4, Math.max(bb.width, bb.depth) * 0.28);
  const viewMinX = bb.minX - pad;
  const viewMinZ = bb.minZ - pad;
  const viewW = bb.width + pad * 2;
  const viewH = bb.depth + pad * 2;

  const snapVal = (v: number) => (snapToGrid ? Math.round(v * 2) / 2 : Number(v.toFixed(2)));

  const clientToWorld = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    const x = viewMinX + nx * viewW;
    const z = viewMinZ + ny * viewH;
    return { x: snapVal(x), z: snapVal(z) };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    setHoverPoint(pt);

    if (!dragTarget || !onChangeProject) return;

    if (dragTarget.kind === 'poly-vertex') {
      if (dragTarget.sectionId === 'main') {
        const nextPoly = project.polygon.map((p, i) =>
          i === dragTarget.index ? pt : p
        );
        const nextBb = getBoundingBox(nextPoly);
        onChangeProject({
          ...project,
          preset: 'custom',
          width: Number(nextBb.width.toFixed(2)),
          depth: Number(nextBb.depth.toFixed(2)),
          polygon: nextPoly,
        });
      } else {
        const nextSections = (project.sections ?? []).map((sec) => {
          if (sec.id !== dragTarget.sectionId) return sec;
          const nextPoly = sec.polygon.map((p, i) =>
            i === dragTarget.index ? pt : p
          );
          const nextBb = getBoundingBox(nextPoly);
          return {
            ...sec,
            preset: 'custom' as const,
            width: Number(nextBb.width.toFixed(2)),
            depth: Number(nextBb.depth.toFixed(2)),
            offsetX: Number(nextBb.cx.toFixed(2)),
            offsetZ: Number(nextBb.cz.toFixed(2)),
            polygon: nextPoly,
          };
        });
        onChangeProject({ ...project, sections: nextSections });
      }
    } else if (dragTarget.kind === 'section-move') {
      const dx = pt.x - dragTarget.startPt.x;
      const dz = pt.z - dragTarget.startPt.z;
      const orig = dragTarget.origSection;
      const nextSections = (project.sections ?? []).map((sec) => {
        if (sec.id !== dragTarget.sectionId) return sec;
        return {
          ...sec,
          offsetX: Number((orig.offsetX + dx).toFixed(2)),
          offsetZ: Number((orig.offsetZ + dz).toFixed(2)),
          polygon: orig.polygon.map((p) => ({
            x: Number((p.x + dx).toFixed(2)),
            z: Number((p.z + dz).toFixed(2)),
          })),
        };
      });
      onChangeProject({ ...project, sections: nextSections });
    } else if (dragTarget.kind === 'lifeline-point') {
      const nextLines = project.lifelines.map((run) => {
        if (run.id !== dragTarget.runId) return run;
        return {
          ...run,
          points: run.points.map((p, i) => (i === dragTarget.index ? pt : p)),
        };
      });
      onChangeProject({ ...project, lifelines: nextLines });
    } else if (dragTarget.kind === 'anchor') {
      const nextAnchors = project.anchors.map((a) =>
        a.id === dragTarget.anchorId ? { ...a, x: pt.x, z: pt.z } : a
      );
      onChangeProject({ ...project, anchors: nextAnchors });
    } else if (dragTarget.kind === 'access') {
      onChangeProject({ ...project, accessPoint: pt });
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly) return;
    if (dragTarget) return;
    const pt = clientToWorld(e.clientX, e.clientY);

    if (tool === 'add_lifeline' && onAddDraftPoint) {
      onAddDraftPoint(pt);
    } else if (tool === 'add_anchor' && onDropAnchor) {
      onDropAnchor(pt);
    } else if (tool === 'set_access' && onSetAccessPoint) {
      onSetAccessPoint(pt);
    } else if (tool === 'add_vertex' && onChangeProject) {
      const targetSec =
        sections.find((s) => s.id === selectedSectionId) ?? sections[0];
      if (!targetSec || targetSec.polygon.length < 3) return;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < targetSec.polygon.length; i++) {
        const a = targetSec.polygon[i];
        const b = targetSec.polygon[(i + 1) % targetSec.polygon.length];
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const d = Math.hypot(pt.x - mx, pt.z - mz);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i + 1;
        }
      }
      const nextPoly = [...targetSec.polygon];
      nextPoly.splice(bestIdx, 0, pt);
      if (targetSec.id === 'main') {
        onChangeProject({ ...project, preset: 'custom', polygon: nextPoly });
      } else {
        onChangeProject({
          ...project,
          sections: (project.sections ?? []).map((s) =>
            s.id === targetSec.id ? { ...s, preset: 'custom', polygon: nextPoly } : s
          ),
        });
      }
    }
  };

  const gridLinesX: number[] = [];
  const gridLinesZ: number[] = [];
  for (let gx = Math.floor(viewMinX); gx <= Math.ceil(viewMinX + viewW); gx += 1) {
    gridLinesX.push(gx);
  }
  for (let gz = Math.floor(viewMinZ); gz <= Math.ceil(viewMinZ + viewH); gz += 1) {
    gridLinesZ.push(gz);
  }

  const fontScale = Math.max(0.28, viewW * 0.022);
  const activeSection =
    sections.find((s) => s.id === selectedSectionId) ?? sections[0];

  return (
    <svg
      ref={svgRef}
      viewBox={`${viewMinX} ${viewMinZ} ${viewW} ${viewH}`}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onClick={handleCanvasClick}
      onDoubleClick={() => {
        if (!readOnly && tool === 'add_lifeline' && onFinishDraftLifeline) {
          onFinishDraftLifeline();
        }
      }}
      className={`w-full h-full bg-white select-none ${
        readOnly ? '' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
      } ${className}`}
    >
      {/* Metric CAD Grid */}
      {!readOnly && (
        <g>
          {gridLinesX.map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={gx}
              y1={viewMinZ}
              x2={gx}
              y2={viewMinZ + viewH}
              stroke={gx % 5 === 0 ? '#CBD5E1' : '#F1F5F9'}
              strokeWidth={gx % 5 === 0 ? 0.05 : 0.025}
            />
          ))}
          {gridLinesZ.map((gz) => (
            <line
              key={`gz-${gz}`}
              x1={viewMinX}
              y1={gz}
              x2={viewMinX + viewW}
              y2={gz}
              stroke={gz % 5 === 0 ? '#CBD5E1' : '#F1F5F9'}
              strokeWidth={gz % 5 === 0 ? 0.05 : 0.025}
            />
          ))}
        </g>
      )}

      {/* Render All Roof Sections (Main + Additional Roofs / Cupolas / Wings) */}
      {sections.map((sec) => {
        const polyStr = sec.polygon.map((p) => `${p.x},${p.z}`).join(' ');
        const secBb = getBoundingBox(sec.polygon);
        const ridgeLines = getSectionRidgeLines(sec);
        const isSelectedSec = !readOnly && sec.id === selectedSectionId;

        return (
          <g
            key={sec.id}
            onPointerDown={(e) => {
              if (readOnly || tool !== 'select') return;
              onSelectSection?.(sec.id);
              if (sec.id !== 'main') {
                e.stopPropagation();
                const pt = clientToWorld(e.clientX, e.clientY);
                setDragTarget({
                  kind: 'section-move',
                  sectionId: sec.id,
                  startPt: pt,
                  origSection: sec,
                });
              }
            }}
            className={!readOnly && tool === 'select' && sec.id !== 'main' ? 'cursor-move' : ''}
          >
            <polygon
              points={polyStr}
              fill={sec.preset === 'cupola' ? '#EFF6FF' : '#F8FAFC'}
              fillOpacity={sec.id === 'main' ? 1 : 0.92}
              stroke={isSelectedSec ? '#1D4ED8' : '#0F172A'}
              strokeWidth={isSelectedSec ? 0.16 : 0.13}
              strokeLinejoin="round"
            />

            {/* Fall-Risk Edge Band */}
            <polygon
              points={polyStr}
              fill="none"
              stroke="#EA580C"
              strokeOpacity={0.22}
              strokeWidth={0.07}
              strokeDasharray="0.4 0.3"
            />

            {/* Cupola concentric contour rings */}
            {sec.preset === 'cupola' && (
              <g>
                {[0.72, 0.45, 0.2].map((ratio) => (
                  <ellipse
                    key={`ring-${sec.id}-${ratio}`}
                    cx={secBb.cx}
                    cy={secBb.cz}
                    rx={(secBb.width / 2) * ratio}
                    ry={(secBb.depth / 2) * ratio}
                    fill="none"
                    stroke="#64748B"
                    strokeWidth={0.06}
                    strokeDasharray="0.3 0.2"
                  />
                ))}
                <circle cx={secBb.cx} cy={secBb.cz} r={0.18} fill="#64748B" />
              </g>
            )}

            {/* Ridge / Hip / Valley / Shed lines */}
            {ridgeLines.map((rl, idx) => (
              <line
                key={`ridge-${sec.id}-${idx}`}
                x1={rl.x1}
                y1={rl.z1}
                x2={rl.x2}
                y2={rl.z2}
                stroke={rl.dashed === false ? '#1D4ED8' : '#64748B'}
                strokeWidth={0.09}
                strokeDasharray={rl.dashed === false ? undefined : '0.45 0.25'}
              />
            ))}

            {/* Section label when multiple roofs exist */}
            {sections.length > 1 && (
              <text
                x={secBb.cx}
                y={secBb.minZ + fontScale * 1.15}
                textAnchor="middle"
                fill="#475569"
                fontSize={fontScale * 0.72}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {sec.name}
              </text>
            )}
          </g>
        );
      })}

      {/* Overall Bounding Dimension Callouts */}
      <g>
        <line
          x1={mainBb.minX}
          y1={bb.maxZ + 1.1}
          x2={mainBb.maxX}
          y2={bb.maxZ + 1.1}
          stroke="#475569"
          strokeWidth={0.06}
        />
        <text
          x={mainBb.cx}
          y={bb.maxZ + 1.1 + fontScale * 1.15}
          textAnchor="middle"
          fill="#0F172A"
          fontSize={fontScale}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
        >
          {mainBb.width.toFixed(2)} m
        </text>

        <line
          x1={bb.minX - 1.1}
          y1={mainBb.minZ}
          x2={bb.minX - 1.1}
          y2={mainBb.maxZ}
          stroke="#475569"
          strokeWidth={0.06}
        />
        <text
          x={bb.minX - 1.4}
          y={mainBb.cz}
          textAnchor="middle"
          fill="#0F172A"
          fontSize={fontScale}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
          transform={`rotate(-90 ${bb.minX - 1.4} ${mainBb.cz})`}
        >
          {mainBb.depth.toFixed(2)} m
        </text>
      </g>

      {/* Access Point */}
      {project.accessPoint && (
        <g
          transform={`translate(${project.accessPoint.x}, ${project.accessPoint.z})`}
          onPointerDown={(e) => {
            if (readOnly || tool !== 'select') return;
            e.stopPropagation();
            setDragTarget({ kind: 'access' });
          }}
          className={readOnly ? '' : 'cursor-move'}
        >
          <rect
            x={-0.45}
            y={-0.45}
            width={0.9}
            height={0.9}
            fill="#DCFCE7"
            stroke="#16A34A"
            strokeWidth={0.1}
            rx={0.1}
          />
          <text
            x={0}
            y={0.85}
            textAnchor="middle"
            fill="#15803D"
            fontSize={fontScale * 0.78}
            fontFamily="JetBrains Mono, monospace"
            fontWeight={700}
          >
            ACCESSO
          </text>
        </g>
      )}

      {/* Lifelines (PATROL) */}
      {project.lifelines.map((run) => {
        const isSelected = run.id === selectedLifelineId;
        const ptsStr = run.points.map((p) => `${p.x},${p.z}`).join(' ');
        const posts = getSubdividedPostPoints(run);
        const analysis = analyzeLifelineRun(run, project);

        return (
          <g
            key={run.id}
            onClick={(e) => {
              if (readOnly) return;
              e.stopPropagation();
              onSelectLifeline?.(run.id);
              onSelectAnchor?.(null);
            }}
          >
            <polyline
              points={ptsStr}
              fill="none"
              stroke={isSelected ? '#1D4ED8' : '#EA580C'}
              strokeWidth={isSelected ? 0.22 : 0.16}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {run.points.slice(0, -1).map((a, idx) => {
              const b = run.points[idx + 1];
              const mx = (a.x + b.x) / 2;
              const mz = (a.z + b.z) / 2;
              const segLen = analysis.segmentLengths[idx] ?? 0;
              return (
                <text
                  key={`${run.id}-seg-${idx}`}
                  x={mx}
                  y={mz - 0.38}
                  textAnchor="middle"
                  fill="#9A3412"
                  fontSize={fontScale * 0.78}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={600}
                >
                  {segLen.toFixed(1)} m
                </text>
              );
            })}

            {posts.map((post, idx) => {
              if (post.role === 'intermediate') {
                return (
                  <circle
                    key={`${run.id}-sub-${idx}`}
                    cx={post.x}
                    cy={post.z}
                    r={0.22}
                    fill="#FFFFFF"
                    stroke="#EA580C"
                    strokeWidth={0.1}
                  />
                );
              }
              return null;
            })}

            {run.points.map((pt, idx) => {
              const isEnd = idx === 0 || idx === run.points.length - 1;
              return (
                <g
                  key={`${run.id}-pt-${idx}`}
                  transform={`translate(${pt.x}, ${pt.z})`}
                  onPointerDown={(e) => {
                    if (readOnly || tool !== 'select') return;
                    e.stopPropagation();
                    onSelectLifeline?.(run.id);
                    setDragTarget({ kind: 'lifeline-point', runId: run.id, index: idx });
                  }}
                  className={readOnly ? '' : 'cursor-grab'}
                >
                  {isEnd ? (
                    <rect
                      x={-0.28}
                      y={-0.28}
                      width={0.56}
                      height={0.56}
                      fill="#EA580C"
                      stroke="#FFFFFF"
                      strokeWidth={0.08}
                      rx={0.06}
                    />
                  ) : (
                    <polygon
                      points="0,-0.3 0.3,0 0,0.3 -0.3,0"
                      fill="#EA580C"
                      stroke="#FFFFFF"
                      strokeWidth={0.08}
                    />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Draft Lifeline while drawing */}
      {!readOnly && draftLifelinePoints.length > 0 && (
        <g>
          <polyline
            points={[...draftLifelinePoints, ...(hoverPoint ? [hoverPoint] : [])]
              .map((p) => `${p.x},${p.z}`)
              .join(' ')}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth={0.15}
            strokeDasharray="0.3 0.2"
          />
          {draftLifelinePoints.map((p, idx) => (
            <circle
              key={`draft-${idx}`}
              cx={p.x}
              cy={p.z}
              r={0.24}
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth={0.08}
            />
          ))}
        </g>
      )}

      {/* Single Anchors */}
      {project.anchors.map((anchor) => {
        const isSelected = anchor.id === selectedAnchorId;
        return (
          <g
            key={anchor.id}
            transform={`translate(${anchor.x}, ${anchor.z})`}
            onPointerDown={(e) => {
              if (readOnly || tool !== 'select') return;
              e.stopPropagation();
              onSelectAnchor?.(anchor.id);
              onSelectLifeline?.(null);
              setDragTarget({ kind: 'anchor', anchorId: anchor.id });
            }}
            className={readOnly ? '' : 'cursor-grab'}
          >
            <circle
              cx={0}
              cy={0}
              r={0.28}
              fill={isSelected ? '#0F172A' : '#1D4ED8'}
              stroke="#FFFFFF"
              strokeWidth={0.08}
            />
            <text
              x={0}
              y={-0.44}
              textAnchor="middle"
              fill="#1E3A8A"
              fontSize={fontScale * 0.76}
              fontFamily="JetBrains Mono, monospace"
              fontWeight={700}
            >
              {anchor.label} ({anchor.productCode})
            </text>
          </g>
        );
      })}

      {/* Editable Polygon Vertices of Selected Section */}
      {!readOnly &&
        activeSection &&
        activeSection.preset !== 'cupola' &&
        activeSection.polygon.map((pt, idx) => (
          <circle
            key={`poly-${activeSection.id}-${idx}`}
            cx={pt.x}
            cy={pt.z}
            r={0.3}
            fill="#FFFFFF"
            stroke="#1D4ED8"
            strokeWidth={0.11}
            onPointerDown={(e) => {
              if (tool !== 'select') return;
              e.stopPropagation();
              setDragTarget({
                kind: 'poly-vertex',
                sectionId: activeSection.id,
                index: idx,
              });
            }}
            className={tool === 'select' ? 'cursor-move' : ''}
          />
        ))}

      {/* North Arrow */}
      <g transform={`translate(${viewMinX + viewW - 1.6}, ${viewMinZ + 1.4})`}>
        <circle cx={0} cy={0} r={0.75} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={0.06} />
        <polygon points="0,-0.55 0.22,0.35 0,0.18 -0.22,0.35" fill="#0F172A" />
        <text
          x={0}
          y={1.15}
          textAnchor="middle"
          fill="#475569"
          fontSize={fontScale * 0.72}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={700}
        >
          N
        </text>
      </g>
    </svg>
  );
};
