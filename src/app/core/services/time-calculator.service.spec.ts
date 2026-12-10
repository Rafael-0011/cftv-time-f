import { describe, expect, it } from 'vitest';
import { TimeCalculatorService } from './time-calculator.service';

describe('TimeCalculatorService', () => {
  const service = new TimeCalculatorService();

  it('deve validar horários estritos HH:MM:SS e rejeitar entradas incompletas ou inválidas', () => {
    expect(service.isValidTime('00:00:00')).toBe(true);
    expect(service.isValidTime('23:59:59')).toBe(true);
    expect(service.isValidTime('14:35:08')).toBe(true);

    expect(service.isValidTime('')).toBe(false);
    expect(service.isValidTime('14:3')).toBe(false);
    expect(service.isValidTime('24:00:00')).toBe(false);
    expect(service.isValidTime('12:60:00')).toBe(false);
    expect(service.isValidTime('12:00:60')).toBe(false);
    expect(service.isValidTime('ab:cd:ef')).toBe(false);
  });

  it('não deve gerar NaN nem disparar cálculo com entradas inválidas ou incompletas', () => {
    expect(service.parseDateTimeMs('2026-12-09', '14:3')).toBeNull();
    expect(service.parseDateTimeMs('2026-02-30', '10:00:00')).toBeNull();
    expect(service.calculateOffsetSeconds('2026-12-09', '14:', '2026-12-09', '14:00:00')).toBeNull();
    expect(service.calculateCameraEventTime('2026-12-09', '99:00:00', 0, -60, 0)).toBeNull();
  });

  it('deve calcular corretamente o desvio de câmera atrasada (negativo) e adiantada (positivo)', () => {
    // Câmera 18 minutos atrasada (-1080s)
    const offsetAtrasada = service.calculateOffsetSeconds(
      '2026-12-09',
      '13:42:00',
      '2026-12-09',
      '14:00:00',
    );
    expect(offsetAtrasada).toBe(-1080);
    expect(service.formatOffset(offsetAtrasada!)).toBe('-00:18:00');

    // Câmera 5m12s adiantada (+312s)
    const offsetAdiantada = service.calculateOffsetSeconds(
      '2026-12-09',
      '14:05:12',
      '2026-12-09',
      '14:00:00',
    );
    expect(offsetAdiantada).toBe(312);
    expect(service.formatOffset(offsetAdiantada!)).toBe('+00:05:12');

    // Câmera sincronizada
    expect(service.formatOffset(0)).toBe('00:00:00');
  });

  it('deve detectar desvio próximo de 12 horas (43200s) para alerta AM/PM ou fuso', () => {
    expect(service.isNearTwelveHoursOffset(43200)).toBe(true);
    expect(service.isNearTwelveHoursOffset(-43200)).toBe(true);
    expect(service.isNearTwelveHoursOffset(43100)).toBe(true);
    expect(service.isNearTwelveHoursOffset(3600)).toBe(false);
  });

  it('deve realizar conversão cruzada entre câmera atrasada e adiantada no mesmo dia', () => {
    // Origem: -18 min (-1080s), vídeo visto às 14:00:00 -> instante real = 14:18:00
    // Destino: +5m12s (+312s) -> instante na câmera destino = 14:23:12
    const result = service.calculateCameraEventTime(
      '2026-12-09',
      '14:00:00',
      -1080,
      312,
      0,
    );

    expect(result).not.toBeNull();
    expect(result!.time).toBe('14:23:12');
    expect(result!.dateIso).toBe('2026-12-09');
    expect(result!.dateBr).toBe('09/12/2026');
    expect(result!.dayDiff).toBe(0);
    expect(result!.dayJumpLabel).toBe('Mesmo dia');
  });

  it('deve tratar virada de dia para trás (-1d) quando atraso cruza meia-noite', () => {
    // Origem: Horário Real (offset 0), evento às 00:05:00 do dia 10/12/2026
    // Destino: câmera atrasada 20 min (-1200s) -> 23:45:00 do dia 09/12/2026
    const result = service.calculateCameraEventTime(
      '2026-12-10',
      '00:05:00',
      0,
      -1200,
      0,
    );

    expect(result).not.toBeNull();
    expect(result!.time).toBe('23:45:00');
    expect(result!.dateIso).toBe('2026-12-09');
    expect(result!.dateBr).toBe('09/12/2026');
    expect(result!.dayDiff).toBe(-1);
    expect(result!.dayJumpLabel).toBe('Dia anterior (-1d)');
  });

  it('deve tratar virada de dia para frente (+1d) quando adiantamento cruza meia-noite', () => {
    // Origem: atrasada 15 min (-900s), vídeo às 23:50:00 do dia 09/12/2026 -> real 00:05:00 do dia 10/12
    // Destino: adiantada 10 min (+600s) -> 00:15:00 do dia 10/12/2026
    const result = service.calculateCameraEventTime(
      '2026-12-09',
      '23:50:00',
      -900,
      600,
      0,
    );

    expect(result).not.toBeNull();
    expect(result!.time).toBe('00:15:00');
    expect(result!.dateIso).toBe('2026-12-10');
    expect(result!.dateBr).toBe('10/12/2026');
    expect(result!.dayDiff).toBe(1);
    expect(result!.dayJumpLabel).toBe('Dia seguinte (+1d)');
  });

  it('deve aplicar margem de busca (pre-roll) de -30s, -1m e -2m inclusive cruzando meia-noite', () => {
    const exact = service.calculateCameraEventTime('2026-12-10', '00:00:20', 0, 0, 0);
    const minus30 = service.calculateCameraEventTime('2026-12-10', '00:00:20', 0, 0, -30);
    const minus60 = service.calculateCameraEventTime('2026-12-10', '00:00:20', 0, 0, -60);
    const minus120 = service.calculateCameraEventTime('2026-12-10', '00:00:20', 0, 0, -120);

    expect(exact!.time).toBe('00:00:20');
    expect(minus30!.time).toBe('23:59:50');
    expect(minus30!.dayDiff).toBe(-1);
    expect(minus60!.time).toBe('23:59:20');
    expect(minus120!.time).toBe('23:58:20');
  });

  it('deve conferir continuidade do DVR dentro e fora da tolerância', () => {
    // Referência: 15:00:00; Offset salvo: -600s (-10m) -> Esperado: 14:50:00
    const within = service.checkContinuity(
      '2026-12-09',
      '15:00:00',
      -600,
      '2026-12-09',
      '14:50:10',
      15,
    );
    expect(within).not.toBeNull();
    expect(within!.withinTolerance).toBe(true);
    expect(within!.diffSeconds).toBe(10);
    expect(within!.expectedTime).toBe('14:50:00');

    const outside = service.checkContinuity(
      '2026-12-09',
      '15:00:00',
      -600,
      '2026-12-09',
      '14:48:45',
      15,
    );
    expect(outside).not.toBeNull();
    expect(outside!.withinTolerance).toBe(false);
    expect(outside!.diffSeconds).toBe(-75);
    expect(outside!.diffFormatted).toBe('-00:01:15');
    expect(outside!.suggestedOffsetSeconds).toBe(-675);
  });

  it('deve aceitar datas no formato brasileiro DD/MM/YYYY e rejeitar datas inválidas', () => {
    expect(service.isValidDate('09/12/2026')).toBe(true);
    expect(service.isValidDate('30/02/2026')).toBe(false);
    expect(service.toIsoDate('09/12/2026')).toBe('2026-12-09');
    expect(service.formatDateBr('09/12/2026')).toBe('09/12/2026');

    const res = service.calculateCameraEventTime('09/12/2026', '23:50:00', -900, 600, 0);
    expect(res).not.toBeNull();
    expect(res!.dateBr).toBe('10/12/2026');
    expect(res!.time).toBe('00:15:00');
    expect(res!.dayDiff).toBe(1);
  });
});
