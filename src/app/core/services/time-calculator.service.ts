import { Injectable } from '@angular/core';
import { CalculatedDateTime, ContinuityCheckResult } from '../models/cftv.model';

export const STRICT_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/;
export const STRICT_DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const STRICT_DATE_BR_REGEX = /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/;
const MS_PER_SECOND = 1000;
const MS_PER_DAY = 86_400_000;
const TWELVE_HOURS_SECONDS = 43_200;
const AM_PM_TOLERANCE_SECONDS = 600; // +-10 minutos ao redor de 12h

@Injectable({ providedIn: 'root' })
export class TimeCalculatorService {
  /**
   * Valida formato estrito HH:MM:SS.
   */
  isValidTime(timeStr: string | null | undefined): boolean {
    if (!timeStr) return false;
    return STRICT_TIME_REGEX.test(timeStr.trim());
  }

  /**
   * Converte YYYY-MM-DD ou DD/MM/YYYY para YYYY-MM-DD se válido; senão null.
   */
  toIsoDate(dateStr: string | null | undefined): string | null {
    if (!dateStr) return null;
    const trimmed = dateStr.trim();

    let year: number;
    let month: number;
    let day: number;

    if (STRICT_DATE_REGEX.test(trimmed)) {
      [year, month, day] = trimmed.split('-').map(Number);
    } else if (STRICT_DATE_BR_REGEX.test(trimmed)) {
      [day, month, year] = trimmed.split('/').map(Number);
    } else {
      return null;
    }

    const utc = new Date(Date.UTC(year, month - 1, day));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      return null;
    }

    return `${year}-${this.pad2(month)}-${this.pad2(day)}`;
  }

  /**
   * Valida formato estrito YYYY-MM-DD ou DD/MM/YYYY e existência real no calendário.
   */
  isValidDate(dateStr: string | null | undefined): boolean {
    return this.toIsoDate(dateStr) !== null;
  }

  /**
   * Faz parsing defensivo de Data (YYYY-MM-DD ou DD/MM/YYYY) + Hora (HH:MM:SS) para timestamp UTC em ms.
   * Retorna null caso esteja incompleto ou inválido (nunca gera NaN).
   */
  parseDateTimeMs(dateStr: string | null | undefined, timeStr: string | null | undefined): number | null {
    const isoDate = this.toIsoDate(dateStr);
    if (!isoDate || !this.isValidTime(timeStr)) {
      return null;
    }

    const [year, month, day] = isoDate.split('-').map(Number);
    const [hours, minutes, seconds] = timeStr!.trim().split(':').map(Number);

    return Date.UTC(year, month - 1, day, hours, minutes, seconds, 0);
  }

  /**
   * Calcula o desvio em segundos: timestampCamera - timestampReferencia.
   * Negativo = câmera atrasada; Positivo = câmera adiantada.
   */
  calculateOffsetSeconds(
    cameraDate: string,
    cameraTime: string,
    refDate: string,
    refTime: string,
  ): number | null {
    const camMs = this.parseDateTimeMs(cameraDate, cameraTime);
    const refMs = this.parseDateTimeMs(refDate, refTime);

    if (camMs === null || refMs === null) {
      return null;
    }

    return Math.round((camMs - refMs) / MS_PER_SECOND);
  }

  /**
   * Detecta desvio absoluto próximo de 12 horas (43200s) para alertar sobre possível inversão AM/PM ou fuso.
   */
  isNearTwelveHoursOffset(offsetSeconds: number): boolean {
    return Math.abs(Math.abs(offsetSeconds) - TWELVE_HOURS_SECONDS) <= AM_PM_TOLERANCE_SECONDS;
  }

  /**
   * Formata um desvio em segundos para +HH:MM:SS, -HH:MM:SS ou 00:00:00.
   */
  formatOffset(offsetSeconds: number): string {
    if (!Number.isFinite(offsetSeconds) || offsetSeconds === 0) {
      return '00:00:00';
    }

    const sign = offsetSeconds < 0 ? '-' : '+';
    const abs = Math.abs(Math.round(offsetSeconds));
    const hours = Math.floor(abs / 3600);
    const minutes = Math.floor((abs % 3600) / 60);
    const seconds = abs % 60;

    return `${sign}${this.pad2(hours)}:${this.pad2(minutes)}:${this.pad2(seconds)}`;
  }

  /**
   * Formata uma data YYYY-MM-DD ou DD/MM/YYYY para DD/MM/YYYY.
   */
  formatDateBr(dateStr: string): string {
    const iso = this.toIsoDate(dateStr);
    if (!iso) return '--/--/----';
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
  }

  /**
   * Extrai YYYY-MM-DD, DD/MM/YYYY e HH:MM:SS de um timestamp UTC em ms.
   */
  formatTimestampMs(timestampMs: number): { dateIso: string; dateBr: string; time: string } {
    const d = new Date(timestampMs);
    const year = d.getUTCFullYear();
    const month = this.pad2(d.getUTCMonth() + 1);
    const day = this.pad2(d.getUTCDate());
    const hours = this.pad2(d.getUTCHours());
    const minutes = this.pad2(d.getUTCMinutes());
    const seconds = this.pad2(d.getUTCSeconds());

    const dateIso = `${year}-${month}-${day}`;
    return {
      dateIso,
      dateBr: `${day}/${month}/${year}`,
      time: `${hours}:${minutes}:${seconds}`,
    };
  }

  /**
   * Retorna o indicador textual de salto de dias entre duas datas (YYYY-MM-DD ou DD/MM/YYYY).
   */
  getDayJump(baseDate: string, targetDate: string): { dayDiff: number; label: string } {
    const baseIso = this.toIsoDate(baseDate);
    const targetIso = this.toIsoDate(targetDate);
    if (!baseIso || !targetIso) {
      return { dayDiff: 0, label: 'Mesmo dia' };
    }

    const [by, bm, bd] = baseIso.split('-').map(Number);
    const [ty, tm, td] = targetIso.split('-').map(Number);
    const baseMidnight = Date.UTC(by, bm - 1, bd);
    const targetMidnight = Date.UTC(ty, tm - 1, td);
    const dayDiff = Math.round((targetMidnight - baseMidnight) / MS_PER_DAY);

    if (dayDiff === 0) return { dayDiff: 0, label: 'Mesmo dia' };
    if (dayDiff === -1) return { dayDiff: -1, label: 'Dia anterior (-1d)' };
    if (dayDiff === 1) return { dayDiff: 1, label: 'Dia seguinte (+1d)' };
    return {
      dayDiff,
      label: dayDiff > 0 ? `+${dayDiff}d` : `${dayDiff}d`,
    };
  }

  /**
   * Converte um instante visto na câmera de origem (ou Horário Real se sourceOffsetSeconds = 0)
   * para a câmera de destino, aplicando a margem de busca (pre-roll) em segundos.
   */
  calculateCameraEventTime(
    sourceDate: string,
    sourceTime: string,
    sourceOffsetSeconds: number,
    targetOffsetSeconds: number,
    marginSeconds = 0,
  ): CalculatedDateTime | null {
    const sourceMs = this.parseDateTimeMs(sourceDate, sourceTime);
    if (sourceMs === null) return null;

    const realEventMs = sourceMs - sourceOffsetSeconds * MS_PER_SECOND;
    const targetMs = realEventMs + (targetOffsetSeconds + marginSeconds) * MS_PER_SECOND;

    const formatted = this.formatTimestampMs(targetMs);
    const jump = this.getDayJump(sourceDate, formatted.dateIso);

    return {
      dateIso: formatted.dateIso,
      dateBr: formatted.dateBr,
      time: formatted.time,
      timestampMs: targetMs,
      dayDiff: jump.dayDiff,
      dayJumpLabel: jump.label,
    };
  }

  /**
   * Calcula a hora/data esperada atual de um DVR/câmera com base na referência e no offset salvo.
   */
  calculateExpectedDvrTime(
    refDate: string,
    refTime: string,
    offsetSeconds: number,
  ): CalculatedDateTime | null {
    return this.calculateCameraEventTime(refDate, refTime, 0, offsetSeconds, 0);
  }

  /**
   * Compara o horário informado do DVR com a hora esperada para verificar continuidade.
   */
  checkContinuity(
    refDate: string,
    refTime: string,
    savedOffsetSeconds: number,
    actualDvrDate: string,
    actualDvrTime: string,
    toleranceSeconds: number,
  ): ContinuityCheckResult | null {
    const expected = this.calculateExpectedDvrTime(refDate, refTime, savedOffsetSeconds);
    const actualMs = this.parseDateTimeMs(actualDvrDate, actualDvrTime);
    const refMs = this.parseDateTimeMs(refDate, refTime);

    if (!expected || actualMs === null || refMs === null) {
      return null;
    }

    const diffSeconds = Math.round((actualMs - expected.timestampMs) / MS_PER_SECOND);
    const withinTolerance = Math.abs(diffSeconds) <= Math.max(0, toleranceSeconds);
    const suggestedOffsetSeconds = Math.round((actualMs - refMs) / MS_PER_SECOND);

    return {
      expectedDateIso: expected.dateIso,
      expectedDateBr: expected.dateBr,
      expectedTime: expected.time,
      diffSeconds,
      diffFormatted: this.formatOffset(diffSeconds),
      withinTolerance,
      suggestedOffsetSeconds,
    };
  }

  /**
   * Retorna data (YYYY-MM-DD) e hora (HH:MM:SS) locais de um Date.
   */
  extractLocalDateAndTime(date: Date = new Date()): { dateIso: string; time: string } {
    const year = date.getFullYear();
    const month = this.pad2(date.getMonth() + 1);
    const day = this.pad2(date.getDate());
    const hours = this.pad2(date.getHours());
    const minutes = this.pad2(date.getMinutes());
    const seconds = this.pad2(date.getSeconds());

    return {
      dateIso: `${year}-${month}-${day}`,
      time: `${hours}:${minutes}:${seconds}`,
    };
  }

  private pad2(n: number): string {
    return String(n).padStart(2, '0');
  }
}
