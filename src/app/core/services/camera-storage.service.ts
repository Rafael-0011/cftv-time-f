import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { Camera, OccurrenceRecord, StandardReportRecord } from '../models/cftv.model';

const STORAGE_KEYS = {
  cameras: 'cftv_sync_cameras_v1',
  occurrences: 'cftv_sync_occurrences_v1',
  reports: 'cftv_sync_reports_v1',
  apiUrl: 'cftv_sync_sheets_api_url_v1',
} as const;

@Injectable({ providedIn: 'root' })
export class CameraStorageService {
  private readonly http = inject(HttpClient, { optional: true });

  readonly cameras = signal<Camera[]>(this.loadJson<Camera[]>(STORAGE_KEYS.cameras, []));
  readonly occurrences = signal<OccurrenceRecord[]>(
    this.loadJson<OccurrenceRecord[]>(STORAGE_KEYS.occurrences, []),
  );
  readonly reports = signal<StandardReportRecord[]>(
    this.loadJson<StandardReportRecord[]>(STORAGE_KEYS.reports, []),
  );

  /** Ponto de extensão opcional para integração com planilha Google Sheets (Apps Script / REST). */
  readonly apiUrl = signal<string>(this.loadString(STORAGE_KEYS.apiUrl, ''));

  constructor() {
    effect(() => {
      this.saveJson(STORAGE_KEYS.cameras, this.cameras());
    });

    effect(() => {
      this.saveJson(STORAGE_KEYS.occurrences, this.occurrences());
    });

    effect(() => {
      this.saveJson(STORAGE_KEYS.reports, this.reports());
    });

    effect(() => {
      this.saveString(STORAGE_KEYS.apiUrl, this.apiUrl());
    });
  }

  adicionar(camera: Omit<Camera, 'id'>): Camera {
    const created: Camera = {
      ...camera,
      id: this.generateId('cam'),
    };
    this.cameras.update((list) => [...list, created]);
    return created;
  }

  atualizar(id: string, patch: Partial<Omit<Camera, 'id'>>): void {
    this.cameras.update((list) =>
      list.map((cam) => (cam.id === id ? { ...cam, ...patch } : cam)),
    );
  }

  remover(id: string): void {
    this.cameras.update((list) => list.filter((cam) => cam.id !== id));
  }

  adicionarOcorrencia(record: Omit<OccurrenceRecord, 'id'>): OccurrenceRecord {
    const created: OccurrenceRecord = {
      ...record,
      id: this.generateId('occ'),
    };
    this.occurrences.update((list) => [created, ...list]);
    return created;
  }

  removerOcorrencia(id: string): void {
    this.occurrences.update((list) => list.filter((item) => item.id !== id));
  }

  limparOcorrencias(): void {
    this.occurrences.set([]);
  }

  adicionarRelato(record: Omit<StandardReportRecord, 'id'>): StandardReportRecord {
    const created: StandardReportRecord = {
      ...record,
      id: this.generateId('rep'),
    };
    this.reports.update((list) => [created, ...list]);
    return created;
  }

  removerRelato(id: string): void {
    this.reports.update((list) => list.filter((item) => item.id !== id));
  }

  limparRelatos(): void {
    this.reports.set([]);
  }

  /**
   * Ponto de extensão para enviar câmeras/ocorrências para Google Sheets via HttpClient.
   */
  syncWithGoogleSheets(): Observable<unknown> {
    const url = this.apiUrl().trim();
    if (!url || !this.http) {
      return of({ skipped: true, reason: 'apiUrl não configurada' });
    }
    return this.http.post(url, {
      cameras: this.cameras(),
      occurrences: this.occurrences(),
      reports: this.reports(),
      syncedAt: new Date().toISOString(),
    });
  }

  /**
   * Ponto de extensão para carregar câmeras de uma planilha Google Sheets via HttpClient.
   */
  fetchFromGoogleSheets(): Observable<Camera[]> {
    const url = this.apiUrl().trim();
    if (!url || !this.http) {
      return of([]);
    }
    return this.http.get<Camera[]>(url);
  }

  private generateId(prefix: string): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  private loadJson<T>(key: string, fallback: T): T {
    if (typeof localStorage === 'undefined') return fallback;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private saveJson(key: string, value: unknown): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignora erro de quota/acesso ao localStorage
    }
  }

  private loadString(key: string, fallback: string): string {
    if (typeof localStorage === 'undefined') return fallback;
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  }

  private saveString(key: string, value: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignora erro de quota/acesso ao localStorage
    }
  }
}
