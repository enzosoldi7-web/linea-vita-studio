import React, { useState } from 'react';
import {
  Anchor,
  Check,
  Compass,
  DoorOpen,
  FileSpreadsheet,
  MousePointer,
  PenTool,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  Job,
  Point2D,
  RoofPreset,
  RoofProject,
  RoofSection,
  RothoblaasProduct,
} from '../types';
import {
  analyzeLifelineRun,
  buildPresetPolygon,
  computeRoofSlopeAreaM2,
  generateQuoteItemsFromProject,
  getAllRoofSections,
  recommendTowerCode,
} from '../utils/roofGeometry';
import { generateId } from '../utils/formatters';
import { RoofCanvas2D, type CadTool } from './RoofCanvas2D';
import { RoofViewport3D } from './RoofViewport3D';

interface DesignerViewProps {
  job: Job;
  catalog: RothoblaasProduct[];
  onUpdateJob: (next: Job) => Promise<void>;
  onSyncQuoteAndOpen: (next: Job) => Promise<void>;
}

const PRESET_OPTIONS: Array<{ value: RoofPreset; label: string }> = [
  { value: 'capanna', label: 'Capanna (2 Falde)' },
  { value: 'padiglione', label: 'Padiglione (4 Falde)' },
  { value: 'monofalda', label: 'Monofalda Inclinata' },
  { value: 'piano', label: 'Tetto Piano' },
  { value: 'capannone', label: 'Capannone Industriale' },
  { value: 'elle', label: 'Pianta a L — Falde Multiple' },
  { value: 'shed', label: 'Shed Multi-Falda (Denti di Sega)' },
  { value: 'mansarda', label: 'Mansardato (Doppia Pendenza)' },
  { value: 'cupola', label: 'Cupola (Emisferica / Ellittica)' },
  { value: 'volta', label: 'Volta a Botte (Arco)' },
  { value: 'custom', label: 'Poligono Personalizzato' },
];

export const DesignerView: React.FC<DesignerViewProps> = ({
  job,
  catalog,
  onUpdateJob,
  onSyncQuoteAndOpen,
}) => {
  const [viewMode, setViewMode] = useState<'split' | '2d' | '3d'>('split');
  const [tool, setTool] = useState<CadTool>('select');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [anchorProductCode, setAnchorProductCode] = useState<string>(
    job.substrate === 'Lamiera Grecata' ? 'AOS01' : 'HOOKEVO'
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>('main');
  const [selectedLifelineId, setSelectedLifelineId] = useState<string | null>(
    job.roofProject.lifelines[0]?.id ?? null
  );
  const [selectedAnchorId, setSelectedAnchorId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [syncMessage, setSyncMessage] = useState('');

  const project = job.roofProject;
  const sections = getAllRoofSections(project);
  const activeSection =
    sections.find((s) => s.id === selectedSectionId) ?? sections[0];

  const commitProject = (nextProject: RoofProject) => {
    void onUpdateJob({
      ...job,
      roofProject: nextProject,
    });
  };

  const updateSection = (sectionId: string, patch: Partial<RoofSection>) => {
    if (sectionId === 'main') {
      const merged: RoofSection = { ...sections[0], ...patch };
      commitProject({
        ...project,
        preset: merged.preset,
        width: merged.width,
        depth: merged.depth,
        eaveHeight: merged.eaveHeight,
        pitchDeg: merged.pitchDeg,
        domeHeight: merged.domeHeight,
        bayCount: merged.bayCount,
        ridgeDirection: merged.ridgeDirection,
        polygon: merged.polygon,
      });
    } else {
      commitProject({
        ...project,
        sections: (project.sections ?? []).map((sec) =>
          sec.id === sectionId ? { ...sec, ...patch } : sec
        ),
      });
    }
  };

  const applySectionPreset = (sectionId: string, preset: RoofPreset) => {
    const sec = sections.find((s) => s.id === sectionId) ?? sections[0];
    const nextPoly = buildPresetPolygon(
      preset,
      sec.width,
      sec.depth,
      sec.offsetX,
      sec.offsetZ
    );
    updateSection(sectionId, {
      preset,
      pitchDeg: preset === 'piano' ? 2 : sec.pitchDeg < 5 ? 18 : sec.pitchDeg,
      polygon: nextPoly,
    });
  };

  const updateSectionDimensions = (
    sectionId: string,
    nextWidth: number,
    nextDepth: number,
    nextOffsetX?: number,
    nextOffsetZ?: number
  ) => {
    const sec = sections.find((s) => s.id === sectionId) ?? sections[0];
    const safeW = Math.max(2, Math.min(60, nextWidth));
    const safeD = Math.max(2, Math.min(50, nextDepth));
    const ox = nextOffsetX !== undefined ? nextOffsetX : sec.offsetX;
    const oz = nextOffsetZ !== undefined ? nextOffsetZ : sec.offsetZ;

    const poly =
      sec.preset === 'custom'
        ? sec.polygon.map((p) => ({
            x: Number((p.x + (ox - sec.offsetX)).toFixed(2)),
            z: Number((p.z + (oz - sec.offsetZ)).toFixed(2)),
          }))
        : buildPresetPolygon(sec.preset, safeW, safeD, ox, oz);

    updateSection(sectionId, {
      width: safeW,
      depth: safeD,
      offsetX: ox,
      offsetZ: oz,
      polygon: poly,
    });
  };

  const handleAddRoofSection = (preset: RoofPreset) => {
    const existingExtras = project.sections ?? [];
    const idx = existingExtras.length + 1;
    const isCupola = preset === 'cupola';
    const isShed = preset === 'shed';
    const width = isCupola ? 5 : isShed ? 12 : 8;
    const depth = isCupola ? 5 : isShed ? 9 : 7;
    // Place cupola centered on top of main roof; place wings/extra roofs adjacent on right/front
    const offsetX = isCupola ? 0 : Number((project.width / 2 + width / 2).toFixed(1));
    const offsetZ = 0;
    const eaveHeight = isCupola
      ? Number((project.eaveHeight + (project.preset === 'piano' ? 0.3 : 1.2)).toFixed(1))
      : project.eaveHeight;

    const labelMap: Partial<Record<RoofPreset, string>> = {
      cupola: `Cupola ${idx}`,
      shed: `Corpo Shed ${idx}`,
      elle: `Ala a L ${idx}`,
      volta: `Volta ${idx}`,
    };

    const newSec: RoofSection = {
      id: generateId('roof'),
      name: labelMap[preset] ?? `Corpo Tetto ${idx}`,
      preset,
      offsetX,
      offsetZ,
      width,
      depth,
      eaveHeight,
      pitchDeg: preset === 'piano' ? 2 : 20,
      domeHeight: isCupola ? 2.4 : 1.8,
      bayCount: 3,
      ridgeDirection: 'x',
      polygon: buildPresetPolygon(preset, width, depth, offsetX, offsetZ),
    };

    commitProject({
      ...project,
      sections: [...existingExtras, newSec],
    });
    setSelectedSectionId(newSec.id);
  };

  const handleDeleteSection = (sectionId: string) => {
    if (sectionId === 'main') return;
    commitProject({
      ...project,
      sections: (project.sections ?? []).filter((s) => s.id !== sectionId),
    });
    setSelectedSectionId('main');
  };

  const finishDraftLifeline = () => {
    if (draftPoints.length < 2) {
      setDraftPoints([]);
      setTool('select');
      return;
    }
    const nextSupport =
      job.substrate === 'Lamiera Grecata'
        ? 'SHIELD'
        : recommendTowerCode(job.insulationThicknessMm);
    const newRun = {
      id: generateId('ll'),
      name: `LV-0${project.lifelines.length + 1} Nuova Linea PATROL`,
      series: 'PATROL' as const,
      supportCode: nextSupport,
      absorberMode: 'double' as const,
      maxUsers: 2,
      maxSpanMeters: 15,
      points: draftPoints,
    };
    commitProject({
      ...project,
      lifelines: [...project.lifelines, newRun],
    });
    setSelectedLifelineId(newRun.id);
    setDraftPoints([]);
    setTool('select');
  };

  const handleDropAnchor = (pt: Point2D) => {
    const nextNum = project.anchors.length + 1;
    const newAnchor = {
      id: generateId('anc'),
      label: `A-${nextNum < 10 ? `0${nextNum}` : nextNum}`,
      productCode: anchorProductCode,
      x: pt.x,
      z: pt.z,
      purpose: 'Antipendolo' as const,
    };
    commitProject({
      ...project,
      anchors: [...project.anchors, newAnchor],
    });
    setSelectedAnchorId(newAnchor.id);
  };

  const handleSyncQuote = async () => {
    const autoItems = generateQuoteItemsFromProject(job, catalog);
    const manualItems = job.quote.items.filter((i) => i.source === 'manual');
    const updatedJob: Job = {
      ...job,
      quote: {
        ...job.quote,
        items: [...autoItems, ...manualItems],
      },
    };
    setSyncMessage('Distinta Rothoblaas aggiornata');
    window.setTimeout(() => setSyncMessage(''), 2000);
    await onSyncQuoteAndOpen(updatedJob);
  };

  const slopeArea = computeRoofSlopeAreaM2(project);
  const selectedLifeline =
    project.lifelines.find((l) => l.id === selectedLifelineId) ?? null;
  const selectedAnalysis = selectedLifeline
    ? analyzeLifelineRun(selectedLifeline, project)
    : null;
  const selectedAnchor =
    project.anchors.find((a) => a.id === selectedAnchorId) ?? null;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md">
            {(
              [
                ['select', 'Seleziona / Sposta', MousePointer],
                ['add_lifeline', 'Disegna Linea PATROL', PenTool],
                ['add_anchor', 'Punto Singolo', Anchor],
                ['set_access', 'Accesso', DoorOpen],
                ['add_vertex', '+ Vertice Falda', Plus],
              ] as const
            ).map(([t, label, Icon]) => (
              <button
                key={t}
                onClick={() => {
                  setTool(t);
                  if (t !== 'add_lifeline') setDraftPoints([]);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  tool === t
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#334155] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tool === 'add_lifeline' && draftPoints.length >= 2 && (
            <button
              onClick={finishDraftLifeline}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-md hover:bg-[#15803D] whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Completa Linea ({draftPoints.length} pt)</span>
            </button>
          )}

          {tool === 'add_anchor' && (
            <select
              value={anchorProductCode}
              onChange={(e) => setAnchorProductCode(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] rounded-md bg-white"
            >
              <option value="HOOKEVO">HOOK EVO (Sottotegola)</option>
              <option value="AOS01">AOS01 (Golfare 360°)</option>
              <option value="LOOP">LOOP (Flessibile)</option>
              <option value="AOS02">AOS02 (Fisso M12)</option>
            </select>
          )}

          <label className="inline-flex items-center gap-1.5 text-xs text-[#475569] pl-2 cursor-pointer">
            <input
              type="checkbox"
              checked={snapToGrid}
              onChange={(e) => setSnapToGrid(e.target.checked)}
              className="accent-[#1D4ED8]"
            />
            <span>Snap 0.5 m</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md">
            {(
              [
                ['split', '2D + 3D'],
                ['2d', 'Solo 2D'],
                ['3d', 'Solo 3D'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  viewMode === mode
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={handleSyncQuote}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#EA580C] rounded-md hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{syncMessage || 'Calcola Preventivo da Modello'}</span>
          </button>
        </div>
      </div>

      {/* Main CAD + 3D + Inspector Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left/Center Viewports */}
        <div
          className={`xl:col-span-9 grid gap-4 ${
            viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {viewMode !== '3d' && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden flex flex-col h-[590px]">
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-xs">
                <div className="font-semibold text-[#0F172A] flex items-center gap-2">
                  <Compass className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Planimetria Tecnica 2D (Quote in metri)</span>
                </div>
                <span className="font-mono text-[#64748B] tabular-nums">
                  Area totale falde: {slopeArea.toFixed(1)} m²
                </span>
              </div>
              <div className="flex-1 min-h-0">
                <RoofCanvas2D
                  project={project}
                  tool={tool}
                  snapToGrid={snapToGrid}
                  selectedSectionId={selectedSectionId}
                  selectedLifelineId={selectedLifelineId}
                  selectedAnchorId={selectedAnchorId}
                  draftLifelinePoints={draftPoints}
                  onChangeProject={commitProject}
                  onSelectSection={setSelectedSectionId}
                  onSelectLifeline={setSelectedLifelineId}
                  onSelectAnchor={setSelectedAnchorId}
                  onAddDraftPoint={(pt) => setDraftPoints((prev) => [...prev, pt])}
                  onFinishDraftLifeline={finishDraftLifeline}
                  onDropAnchor={handleDropAnchor}
                  onSetAccessPoint={(pt) => {
                    commitProject({ ...project, accessPoint: pt });
                    setTool('select');
                  }}
                />
              </div>
            </div>
          )}

          {viewMode !== '2d' && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden h-[590px]">
              <RoofViewport3D
                project={project}
                substrate={job.substrate}
                roofCover={job.roofCover}
              />
            </div>
          )}
        </div>

        {/* Right Technical Parameter Inspector */}
        <div className="xl:col-span-3 space-y-4">
          {/* Multi-Roof / Cupola / Falde Manager */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Tetti, Cupole e Falde ({sections.length})
              </h3>
              <button
                onClick={() => applySectionPreset(activeSection.id, 'capanna')}
                className="text-xs text-[#64748B] hover:text-[#1D4ED8] inline-flex items-center gap-1"
                title="Ripristina forma rettangolare"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Quick Create Buttons for New Roofs, Cupolas & Multi-Slopes */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => handleAddRoofSection('capanna')}
                className="px-2 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
              >
                + Nuovo Tetto
              </button>
              <button
                onClick={() => handleAddRoofSection('cupola')}
                className="px-2 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
              >
                + Cupola
              </button>
              <button
                onClick={() => handleAddRoofSection('shed')}
                className="px-2 py-1.5 text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
              >
                + Falde Shed
              </button>
            </div>

            {/* List of Roof Sections */}
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {sections.map((sec) => {
                const isActive = sec.id === activeSection.id;
                return (
                  <div
                    key={sec.id}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                        : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                    onClick={() => setSelectedSectionId(sec.id)}
                  >
                    <span className="truncate">
                      {sec.name} ({sec.preset})
                    </span>
                    {sec.id !== 'main' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSection(sec.id);
                        }}
                        className="p-0.5 text-[#64748B] hover:text-[#DC2626]"
                        title="Rimuovi corpo copertura"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {activeSection.id !== 'main' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Nome Corpo Copertura
                </label>
                <input
                  type="text"
                  value={activeSection.name}
                  onChange={(e) =>
                    updateSection(activeSection.id, { name: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Tipologia Tetto / Cupola / Falde
              </label>
              <select
                value={activeSection.preset}
                onChange={(e) =>
                  applySectionPreset(activeSection.id, e.target.value as RoofPreset)
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md bg-white"
              >
                {PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Larghezza X (m)
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={2}
                  max={60}
                  value={activeSection.width}
                  onChange={(e) =>
                    updateSectionDimensions(
                      activeSection.id,
                      Number(e.target.value) || 8,
                      activeSection.depth
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Profondità Z (m)
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={2}
                  max={50}
                  value={activeSection.depth}
                  onChange={(e) =>
                    updateSectionDimensions(
                      activeSection.id,
                      activeSection.width,
                      Number(e.target.value) || 6
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                />
              </div>
            </div>

            {activeSection.id !== 'main' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Posizione X (m)
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    value={activeSection.offsetX}
                    onChange={(e) =>
                      updateSectionDimensions(
                        activeSection.id,
                        activeSection.width,
                        activeSection.depth,
                        Number(e.target.value) || 0,
                        activeSection.offsetZ
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Posizione Z (m)
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    value={activeSection.offsetZ}
                    onChange={(e) =>
                      updateSectionDimensions(
                        activeSection.id,
                        activeSection.width,
                        activeSection.depth,
                        activeSection.offsetX,
                        Number(e.target.value) || 0
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Quota Imposta / Gronda (m)
                </label>
                <input
                  type="number"
                  step={0.2}
                  min={2}
                  max={35}
                  value={activeSection.eaveHeight}
                  onChange={(e) =>
                    updateSection(activeSection.id, {
                      eaveHeight: Math.max(2, Number(e.target.value) || 6),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                />
              </div>

              {activeSection.preset === 'cupola' || activeSection.preset === 'volta' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Freccia / Altezza (m)
                  </label>
                  <input
                    type="number"
                    step={0.2}
                    min={0.5}
                    max={15}
                    value={activeSection.domeHeight}
                    onChange={(e) =>
                      updateSection(activeSection.id, {
                        domeHeight: Math.max(0.5, Number(e.target.value) || 2),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Pendenza Falda (°)
                  </label>
                  <input
                    type="number"
                    step={1}
                    min={0}
                    max={55}
                    disabled={activeSection.preset === 'piano'}
                    value={activeSection.pitchDeg}
                    onChange={(e) =>
                      updateSection(activeSection.id, {
                        pitchDeg: Math.max(
                          0,
                          Math.min(55, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums disabled:bg-[#F1F5F9]"
                  />
                </div>
              )}
            </div>

            {activeSection.preset === 'shed' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Numero Falde Multiple (Campate Shed)
                </label>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={activeSection.bayCount}
                  onChange={(e) =>
                    updateSection(activeSection.id, {
                      bayCount: Math.max(2, Math.min(8, Number(e.target.value) || 3)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                />
              </div>
            )}

            {(activeSection.preset === 'capanna' ||
              activeSection.preset === 'monofalda' ||
              activeSection.preset === 'capannone' ||
              activeSection.preset === 'shed' ||
              activeSection.preset === 'volta') && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Orientamento Colmo / Falde
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-md">
                  <button
                    onClick={() =>
                      updateSection(activeSection.id, { ridgeDirection: 'x' })
                    }
                    className={`py-1 text-xs font-medium rounded ${
                      activeSection.ridgeDirection === 'x'
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    Asse X (Orizz.)
                  </button>
                  <button
                    onClick={() =>
                      updateSection(activeSection.id, { ridgeDirection: 'z' })
                    }
                    className={`py-1 text-xs font-medium rounded ${
                      activeSection.ridgeDirection === 'z'
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    Asse Z (Vert.)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Selected Lifeline Inspector */}
          {selectedLifeline && selectedAnalysis && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Linea Vita Selezionata
                </h3>
                <button
                  onClick={() => {
                    commitProject({
                      ...project,
                      lifelines: project.lifelines.filter(
                        (l) => l.id !== selectedLifeline.id
                      ),
                    });
                    setSelectedLifelineId(null);
                  }}
                  className="p-1 text-[#64748B] hover:text-[#DC2626]"
                  title="Elimina linea"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={selectedLifeline.name}
                onChange={(e) => {
                  commitProject({
                    ...project,
                    lifelines: project.lifelines.map((l) =>
                      l.id === selectedLifeline.id
                        ? { ...l, name: e.target.value }
                        : l
                    ),
                  });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] rounded-md"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Supporto Rothoblaas
                  </label>
                  <select
                    value={selectedLifeline.supportCode}
                    onChange={(e) =>
                      commitProject({
                        ...project,
                        lifelines: project.lifelines.map((l) =>
                          l.id === selectedLifeline.id
                            ? { ...l, supportCode: e.target.value }
                            : l
                        ),
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md bg-white"
                  >
                    <option value="TOWER300">TOWER300</option>
                    <option value="TOWER400">TOWER400</option>
                    <option value="TOWER500">TOWER500</option>
                    <option value="TOWER600">TOWER600</option>
                    <option value="TOWER800">TOWER800</option>
                    <option value="SHIELD">SHIELD (Lamiera)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Operatori Max
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={selectedLifeline.maxUsers}
                    onChange={(e) =>
                      commitProject({
                        ...project,
                        lifelines: project.lifelines.map((l) =>
                          l.id === selectedLifeline.id
                            ? {
                                ...l,
                                maxUsers: Math.min(
                                  4,
                                  Math.max(1, Number(e.target.value) || 1)
                                ),
                              }
                            : l
                        ),
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Interasse Max (m)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={15}
                    value={selectedLifeline.maxSpanMeters}
                    onChange={(e) =>
                      commitProject({
                        ...project,
                        lifelines: project.lifelines.map((l) =>
                          l.id === selectedLifeline.id
                            ? {
                                ...l,
                                maxSpanMeters: Math.min(
                                  15,
                                  Math.max(3, Number(e.target.value) || 15)
                                ),
                              }
                            : l
                        ),
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    SPEAREVO
                  </label>
                  <select
                    value={selectedLifeline.absorberMode}
                    onChange={(e) =>
                      commitProject({
                        ...project,
                        lifelines: project.lifelines.map((l) =>
                          l.id === selectedLifeline.id
                            ? {
                                ...l,
                                absorberMode: e.target.value as 'double' | 'single',
                              }
                            : l
                        ),
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs border border-[#CBD5E1] rounded-md bg-white"
                  >
                    <option value="double">Doppio (2x SPEAREVO)</option>
                    <option value="single">Singolo + PATROLEND</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Lunghezza reale fune:</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {selectedAnalysis.totalLengthM.toFixed(2)} m
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Supporti totali:</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {selectedAnalysis.totalSupportsCount} pz (
                    {selectedAnalysis.intermediatePostsCount} interm.)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Tirante d’aria richiesto:</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {selectedAnalysis.requiredClearanceM.toFixed(2)} m
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">
                    Esito (gronda {selectedAnalysis.availableClearanceM.toFixed(1)} m):
                  </span>
                  <span
                    className={`font-semibold ${
                      selectedAnalysis.clearanceOk ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {selectedAnalysis.clearanceOk ? 'Conforme' : 'Gronda Insufficiente'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Selected Single Anchor Inspector */}
          {selectedAnchor && (
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  Punto Singolo {selectedAnchor.label}
                </h3>
                <button
                  onClick={() => {
                    commitProject({
                      ...project,
                      anchors: project.anchors.filter(
                        (a) => a.id !== selectedAnchor.id
                      ),
                    });
                    setSelectedAnchorId(null);
                  }}
                  className="p-1 text-[#64748B] hover:text-[#DC2626]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <select
                value={selectedAnchor.productCode}
                onChange={(e) =>
                  commitProject({
                    ...project,
                    anchors: project.anchors.map((a) =>
                      a.id === selectedAnchor.id
                        ? { ...a, productCode: e.target.value }
                        : a
                    ),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-md bg-white"
              >
                <option value="HOOKEVO">HOOKEVO — Sottotegola</option>
                <option value="AOS01">AOS01 — Golfare 360°</option>
                <option value="LOOP">LOOP — Flessibile</option>
                <option value="LOOPXL">LOOPXL — Flessibile XL</option>
                <option value="AOS02">AOS02 — Fisso M12</option>
              </select>
              <select
                value={selectedAnchor.purpose}
                onChange={(e) =>
                  commitProject({
                    ...project,
                    anchors: project.anchors.map((a) =>
                      a.id === selectedAnchor.id
                        ? {
                            ...a,
                            purpose: e.target.value as
                              | 'Antipendolo'
                              | 'Accesso'
                              | 'Deviatore',
                          }
                        : a
                    ),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-md bg-white"
              >
                <option value="Antipendolo">Funzione: Antipendolo</option>
                <option value="Accesso">Funzione: Sbarco / Accesso</option>
                <option value="Deviatore">Funzione: Deviatore</option>
              </select>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
