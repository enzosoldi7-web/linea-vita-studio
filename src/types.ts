export type ClientType = 'Azienda' | 'Privato' | 'Condominio' | 'Studio Tecnico';

export interface Client {
  id: string;
  name: string;
  type: ClientType;
  vatNumber: string;
  taxCode: string;
  address: string;
  city: string;
  pec: string;
  sdiCode: string;
  contactName: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: string;
}

export type SubstrateType = 'Legno' | 'Calcestruzzo' | 'Acciaio' | 'Lamiera Grecata';

export type RoofCoverType =
  | 'Tegole / Coppi'
  | 'Lamiera Grecata'
  | 'Pannello Sandwich'
  | 'Guaina Bituminosa'
  | 'Aggraffata';

export type JobStatus =
  | 'Sopralluogo'
  | 'Progettazione'
  | 'Preventivato'
  | 'In Installazione'
  | 'Collaudato'
  | 'Manutenzione';

export type RoofPreset =
  | 'capanna'
  | 'padiglione'
  | 'monofalda'
  | 'piano'
  | 'capannone'
  | 'elle'
  | 'shed'
  | 'mansarda'
  | 'cupola'
  | 'volta'
  | 'custom';

export interface Point2D {
  x: number;
  z: number;
}

export interface RoofSection {
  id: string;
  name: string;
  preset: RoofPreset;
  offsetX: number;
  offsetZ: number;
  width: number;
  depth: number;
  eaveHeight: number;
  pitchDeg: number;
  domeHeight: number;
  bayCount: number;
  ridgeDirection: 'x' | 'z';
  polygon: Point2D[];
}

export interface LifelineRun {
  id: string;
  name: string;
  series: 'PATROL' | 'VERTIGRIP';
  supportCode: string;
  absorberMode: 'double' | 'single';
  maxUsers: number;
  maxSpanMeters: number;
  points: Point2D[];
}

export interface SingleAnchor {
  id: string;
  label: string;
  productCode: string;
  x: number;
  z: number;
  purpose: 'Antipendolo' | 'Accesso' | 'Deviatore';
}

export interface RoofProject {
  preset: RoofPreset;
  width: number;
  depth: number;
  eaveHeight: number;
  pitchDeg: number;
  domeHeight?: number;
  bayCount?: number;
  ridgeDirection: 'x' | 'z';
  polygon: Point2D[];
  sections?: RoofSection[];
  accessPoint: Point2D | null;
  lifelines: LifelineRun[];
  anchors: SingleAnchor[];
  notes: string;
}

export type ProductFamily =
  | 'Linee Vita Orizzontali'
  | 'Supporti Strutturali'
  | 'Ancoraggi Singoli'
  | 'Linee Verticali'
  | 'Accessori & Tenuta'
  | 'DPI & Segnaletica';

export interface RothoblaasProduct {
  code: string;
  name: string;
  family: ProductFamily;
  normative: string;
  substrates: SubstrateType[];
  unit: 'pz' | 'm' | 'kit';
  unitPrice: number;
  maxSpanM?: number;
  heightMm?: number;
  material: string;
  description: string;
  specs: string;
}

export interface QuoteLineItem {
  id: string;
  code: string;
  description: string;
  category: 'Materiale Rothoblaas' | 'Fissaggi & Tenuta' | 'Manodopera & Servizi';
  unit: string;
  quantity: number;
  unitPrice: number;
  source: 'auto' | 'manual';
}

export interface QuoteData {
  quoteNumber: string;
  date: string;
  validUntil: string;
  status: 'Bozza' | 'Inviato' | 'Accettato';
  discountPct: number;
  vatPct: number;
  items: QuoteLineItem[];
  notes: string;
}

export interface InspectionRecord {
  id: string;
  date: string;
  inspector: string;
  type:
    | 'Collaudo Iniziale'
    | 'Ispezione Periodica Annuale'
    | 'Verifica Straordinaria Post-Caduta';
  outcome: 'Conforme' | 'Conforme con Prescrizioni' | 'Non Conforme';
  cableTensionOk: boolean;
  fastenersTorqueOk: boolean;
  absorberIntactOk: boolean;
  signagePresentOk: boolean;
  notes: string;
}

export interface SiteAttachment {
  id: string;
  name: string;
  category: 'Foto Sopralluogo' | 'Planimetria / Rilievo' | 'Certificato Materiali' | 'Altro';
  uploadedAt: string;
  sizeLabel: string;
  dataUrl?: string;
}

export interface DocumentChecklist {
  quoteIssued: boolean;
  etcIssued: boolean;
  correctInstallationIssued: boolean;
  maintenanceRegistryActive: boolean;
  installerCompany: string;
  installerLead: string;
  designerName: string;
  designerQualification: string;
  installationDate: string;
  tighteningTorqueNm: number;
  pullTestKn: number;
  rescueProcedureNotes: string;
}

export interface Job {
  id: string;
  code: string;
  clientId: string;
  title: string;
  siteAddress: string;
  siteCity: string;
  status: JobStatus;
  substrate: SubstrateType;
  insulationThicknessMm: number;
  roofCover: RoofCoverType;
  dueDate: string;
  nextInspectionDate: string;
  createdAt: string;
  roofProject: RoofProject;
  quote: QuoteData;
  documents: DocumentChecklist;
  inspections: InspectionRecord[];
  attachments: SiteAttachment[];
}

export interface CompanySettings {
  companyName: string;
  vatNumber: string;
  address: string;
  phone: string;
  email: string;
  defaultInstaller: string;
  defaultDesigner: string;
  defaultQualification: string;
}

export interface AppDatabase {
  clients: Client[];
  jobs: Job[];
  catalog: RothoblaasProduct[];
  settings: CompanySettings;
}
