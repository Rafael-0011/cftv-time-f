export type MarginOptionValue = 0 | -30 | -60 | -120;

export type ContinuityStatus = 'batendo' | 'divergente' | 'pendente';

export type ReportScope = 'defeito' | 'acidente' | 'furo' | 'ma_conduta' | 'livre';

export interface Camera {
  id: string;
  nome: string;
  dataAtualCamera: string; // YYYY-MM-DD
  horaAtualCamera: string; // HH:MM:SS
  dataReferenciaCaptura: string; // YYYY-MM-DD
  horaReferenciaCaptura: string; // HH:MM:SS
  offsetSegundos: number; // negativo = atrasada; positivo = adiantada
  toleranciaSegundos: number; // ex: 15 ou 30
  ultimaConferenciaEm: string; // YYYY-MM-DD HH:MM:SS
  statusContinuidade: ContinuityStatus;
  ultimaDiferencaSegundos: number;
  dataVideoDesejado?: string; // YYYY-MM-DD
  horaVideoDesejado?: string; // HH:MM:SS
}

export interface CalculatedDateTime {
  dateIso: string; // YYYY-MM-DD
  dateBr: string; // DD/MM/YYYY
  time: string; // HH:MM:SS
  timestampMs: number;
  dayDiff: number;
  dayJumpLabel: string;
}

export interface ContinuityCheckResult {
  expectedDateIso: string;
  expectedDateBr: string;
  expectedTime: string;
  diffSeconds: number;
  diffFormatted: string;
  withinTolerance: boolean;
  suggestedOffsetSeconds: number;
}

export interface OccurrenceRecord {
  id: string;
  criadoEm: string;
  referenciaModo: 'tempo_real' | 'tempo_fixo';
  referenciaDataHora: string;
  cameraOrigemNome: string;
  dataEvento: string;
  horaEvento: string;
  margemSegundos: number;
  anotacao: string;
  resumoTexto: string;
}

export interface StandardReportRecord {
  id: string;
  criadoEm: string;
  escopo: ReportScope;
  escopoLabel: string;
  nomeDvr: string;
  dataEvento: string;
  horaEvento: string;
  oQueOcorreu: string;
  descricao: string;
  textoMontado: string;
}
