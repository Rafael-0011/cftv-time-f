import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import {
  ButtonComponent,
  ConfirmDialogComponent,
  DialogComponent,
  EmptyStateComponent,
  InputComponent,
  KpiCardComponent,
  NotificationService,
  SelectComponent,
  SelectOption,
  StatusBadgeComponent,
} from '@shared/component';
import {
  CalculatedDateTime,
  Camera,
  ContinuityCheckResult,
  MarginOptionValue,
  OccurrenceRecord,
  ReportScope,
  StandardReportRecord,
} from '../../core/models/cftv.model';
import { CameraStorageService } from '../../core/services/camera-storage.service';
import { TimeCalculatorService } from '../../core/services/time-calculator.service';

export interface CameraCardViewModel {
  camera: Camera;
  offsetFormatted: string;
  alertaAmPm: boolean;
  expectedNow: CalculatedDateTime | null;
  calculatedEvent: CalculatedDateTime | null;
}

const SCOPE_LABELS: Record<ReportScope, string> = {
  defeito: 'Câmera com defeito',
  acidente: 'Acidente',
  furo: 'Furo (falha / brecha / omissão)',
  ma_conduta: 'Má conduta',
  livre: 'Sem escopo / Livre',
};

@Component({
  selector: 'app-cftv-sync',
  imports: [
    FormsModule,
    CardModule,
    MultiSelectModule,
    SelectButtonModule,
    TagModule,
    TooltipModule,
    ButtonComponent,
    InputComponent,
    SelectComponent,
    DialogComponent,
    ConfirmDialogComponent,
    StatusBadgeComponent,
    KpiCardComponent,
    EmptyStateComponent,
  ],
  templateUrl: './cftv-sync.html',
  styleUrl: './cftv-sync.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CftvSync {
  private readonly calc = inject(TimeCalculatorService);
  protected readonly storage = inject(CameraStorageService);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  // =========================================================================
  // 1. Controle de Tempo Global (Tempo Real vs. Tempo Fixo)
  // =========================================================================
  readonly timeModeOptions: SelectOption<'tempo_real' | 'tempo_fixo'>[] = [
    { label: 'Tempo Real', value: 'tempo_real' },
    { label: 'Tempo Fixo', value: 'tempo_fixo' },
  ];

  readonly timeMode = signal<'tempo_real' | 'tempo_fixo'>('tempo_real');
  private readonly realNow = signal<{ dateIso: string; time: string }>(
    this.calc.extractLocalDateAndTime(new Date()),
  );

  readonly fixedDate = signal<string>(this.realNow().dateIso);
  readonly fixedTime = signal<string>(this.realNow().time);

  readonly globalRef = computed(() => {
    if (this.timeMode() === 'tempo_real') {
      return this.realNow();
    }
    return {
      dateIso: this.fixedDate(),
      time: this.fixedTime(),
    };
  });

  readonly isGlobalRefValid = computed(() => {
    const ref = this.globalRef();
    return this.calc.isValidDate(ref.dateIso) && this.calc.isValidTime(ref.time);
  });

  readonly globalRefFormatted = computed(() => {
    const ref = this.globalRef();
    if (!this.isGlobalRefValid()) return 'Horário inválido';
    return `${this.calc.formatDateBr(ref.dateIso)} ${ref.time}`;
  });

  // =========================================================================
  // 2. Painel de Sincronização (Calculadora Central)
  // =========================================================================
  readonly sourceCameraId = signal<string>('REAL');
  readonly targetCameraId = signal<string>('ALL');
  readonly eventDate = signal<string>(this.realNow().dateIso);
  readonly eventTime = signal<string>(this.realNow().time);
  readonly marginSeconds = signal<MarginOptionValue>(0);

  readonly marginOptions: SelectOption<MarginOptionValue>[] = [
    { label: 'Exato', value: 0 },
    { label: '-30s', value: -30 },
    { label: '-1m', value: -60 },
    { label: '-2m', value: -120 },
  ];

  readonly sourceOptions = computed<SelectOption<string>[]>(() => [
    { label: 'Horário Real (relógio certo)', value: 'REAL' },
    ...this.storage.cameras().map((cam) => ({
      label: `${cam.nome} (${this.calc.formatOffset(cam.offsetSegundos)})`,
      value: cam.id,
    })),
  ]);

  readonly targetOptions = computed<SelectOption<string>[]>(() => [
    { label: 'Todas as câmeras cadastradas', value: 'ALL' },
    { label: 'Horário Real (relógio certo)', value: 'REAL' },
    ...this.storage.cameras().map((cam) => ({
      label: `${cam.nome} (${this.calc.formatOffset(cam.offsetSegundos)})`,
      value: cam.id,
    })),
  ]);

  readonly directTargetResult = computed<{
    name: string;
    offsetLabel: string;
    result: CalculatedDateTime;
  } | null>(() => {
    const targetId = this.targetCameraId();
    if (targetId === 'ALL' || !this.isEventInputValid()) return null;

    if (targetId === 'REAL') {
      const res = this.realEventMoment();
      return res ? { name: 'Horário Real', offsetLabel: '00:00:00', result: res } : null;
    }

    const cam = this.storage.cameras().find((c) => c.id === targetId);
    if (!cam) return null;

    const res = this.calc.calculateCameraEventTime(
      this.eventDate(),
      this.eventTime(),
      this.sourceOffsetSeconds(),
      cam.offsetSegundos,
      this.marginSeconds(),
    );
    return res
      ? {
          name: cam.nome,
          offsetLabel: this.calc.formatOffset(cam.offsetSegundos),
          result: res,
        }
      : null;
  });

  readonly isEventInputValid = computed(
    () => this.calc.isValidDate(this.eventDate()) && this.calc.isValidTime(this.eventTime()),
  );

  readonly eventTimeError = computed(() => {
    const t = this.eventTime().trim();
    if (!t) return 'Informe o horário no formato HH:MM:SS';
    return this.calc.isValidTime(t) ? null : 'Formato inválido. Use HH:MM:SS (ex.: 14:35:00)';
  });

  readonly fixedTimeError = computed(() => {
    if (this.timeMode() !== 'tempo_fixo') return null;
    const t = this.fixedTime().trim();
    if (!t) return 'Informe o horário fixo (HH:MM:SS)';
    return this.calc.isValidTime(t) ? null : 'Formato inválido. Use HH:MM:SS';
  });

  readonly sourceOffsetSeconds = computed(() => {
    const id = this.sourceCameraId();
    if (id === 'REAL') return 0;
    const cam = this.storage.cameras().find((c) => c.id === id);
    return cam ? cam.offsetSegundos : 0;
  });

  readonly sourceCameraName = computed(() => {
    const id = this.sourceCameraId();
    if (id === 'REAL') return 'Horário Real';
    return this.storage.cameras().find((c) => c.id === id)?.nome ?? 'Horário Real';
  });

  readonly realEventMoment = computed<CalculatedDateTime | null>(() => {
    if (!this.isEventInputValid()) return null;
    return this.calc.calculateCameraEventTime(
      this.eventDate(),
      this.eventTime(),
      this.sourceOffsetSeconds(),
      0,
      this.marginSeconds(),
    );
  });

  // =========================================================================
  // 3. Lista / Cards de Câmeras (ViewModel Reativo + Seleção de Câmeras)
  // =========================================================================
  readonly hiddenCameraIds = signal<string[]>([]);

  readonly allCameraSelectOptions = computed<SelectOption<string>[]>(() =>
    this.storage.cameras().map((cam) => ({
      label: `${cam.nome} (${this.calc.formatOffset(cam.offsetSegundos)})`,
      value: cam.id,
    })),
  );

  readonly activeCameraIds = computed<string[]>(() => {
    const hidden = new Set(this.hiddenCameraIds());
    return this.storage
      .cameras()
      .filter((c) => !hidden.has(c.id))
      .map((c) => c.id);
  });

  readonly cameraCards = computed<CameraCardViewModel[]>(() => {
    const ref = this.globalRef();
    const refValid = this.isGlobalRefValid();
    const evDate = this.eventDate();
    const evTime = this.eventTime();
    const evValid = this.isEventInputValid();
    const srcOffset = this.sourceOffsetSeconds();
    const margin = this.marginSeconds();
    const hidden = new Set(this.hiddenCameraIds());

    return this.storage
      .cameras()
      .filter((camera) => !hidden.has(camera.id))
      .map((camera) => {
        const expectedNow = refValid
          ? this.calc.calculateExpectedDvrTime(ref.dateIso, ref.time, camera.offsetSegundos)
          : null;

        const calculatedEvent = evValid
          ? this.calc.calculateCameraEventTime(
              evDate,
              evTime,
              srcOffset,
              camera.offsetSegundos,
              margin,
            )
          : null;

        return {
          camera,
          offsetFormatted: this.calc.formatOffset(camera.offsetSegundos),
          alertaAmPm: this.calc.isNearTwelveHoursOffset(camera.offsetSegundos),
          expectedNow,
          calculatedEvent,
        };
      });
  });

  readonly alertsCount = computed(
    () =>
      this.cameraCards().filter(
        (c) => c.alertaAmPm || c.camera.statusContinuidade === 'divergente',
      ).length,
  );

  // =========================================================================
  // 4. Modal Adicionar / Editar Câmera
  // =========================================================================
  readonly cameraDialogOpen = signal(false);
  readonly editingCameraId = signal<string | null>(null);
  readonly formNome = signal('');
  readonly formCamDate = signal('');
  readonly formCamTime = signal('');
  readonly formRefDate = signal('');
  readonly formRefTime = signal('');
  readonly formTolerance = signal<number>(15);
  readonly formDesiredDate = signal('');
  readonly formDesiredTime = signal('');

  readonly formCamTimeError = computed(() => {
    const val = this.formCamTime().trim();
    if (!val) return null;
    return this.calc.isValidTime(val) ? null : 'Use HH:MM:SS (00:00:00 a 23:59:59)';
  });

  readonly formDesiredTimeError = computed(() => {
    const val = this.formDesiredTime().trim();
    if (!val) return null;
    return this.calc.isValidTime(val) ? null : 'Use HH:MM:SS (opcional)';
  });

  readonly previewOffsetSeconds = computed<number | null>(() =>
    this.calc.calculateOffsetSeconds(
      this.formCamDate(),
      this.formCamTime(),
      this.formRefDate(),
      this.formRefTime(),
    ),
  );

  readonly previewOffsetFormatted = computed(() => {
    const off = this.previewOffsetSeconds();
    return off === null ? 'Aguardando horário válido' : this.calc.formatOffset(off);
  });

  readonly previewAmPmWarning = computed(() => {
    const off = this.previewOffsetSeconds();
    return off !== null && this.calc.isNearTwelveHoursOffset(off);
  });

  // =========================================================================
  // 5. Modal Excluir Câmera (Individual e em Lote)
  // =========================================================================
  readonly deleteDialogOpen = signal(false);
  readonly cameraToDelete = signal<Camera | null>(null);
  readonly deleteAllDialogOpen = signal(false);

  // =========================================================================
  // 6. Modal Conferir Continuidade ("Ainda Está Batendo?")
  // =========================================================================
  readonly continuityDialogOpen = signal(false);
  readonly continuityCamera = signal<Camera | null>(null);
  readonly continuityActualDate = signal('');
  readonly continuityActualTime = signal('');

  readonly continuityResult = computed<ContinuityCheckResult | null>(() => {
    const cam = this.continuityCamera();
    const ref = this.globalRef();
    if (!cam || !this.isGlobalRefValid()) return null;

    return this.calc.checkContinuity(
      ref.dateIso,
      ref.time,
      cam.offsetSegundos,
      this.continuityActualDate(),
      this.continuityActualTime(),
      cam.toleranciaSegundos ?? 15,
    );
  });

  // =========================================================================
  // 7. Área de Cópia, Impressão e Ocorrências (WhatsApp / Bloco de Notas)
  // =========================================================================
  readonly occurrenceNote = signal('');
  readonly customSummaryText = signal('');
  readonly summaryManuallyEdited = signal(false);

  readonly generatedSummaryText = computed(() => {
    const modeLabel = this.timeMode() === 'tempo_real' ? 'Tempo Real' : 'Tempo Fixo';
    const refLabel = this.globalRefFormatted();
    const marginLabel =
      this.marginOptions.find((m) => m.value === this.marginSeconds())?.label ?? 'Exato';
    const originName = this.sourceCameraName();
    const originDateBr = this.calc.isValidDate(this.eventDate())
      ? this.calc.formatDateBr(this.eventDate())
      : '--/--/----';
    const originTime = this.calc.isValidTime(this.eventTime()) ? this.eventTime() : '--:--:--';
    const realEv = this.realEventMoment();
    const note = this.occurrenceNote().trim();

    const lines: string[] = [
      `*RELATÓRIO DE SINCRONIZAÇÃO CFTV*`,
      `Referência (${modeLabel}): ${refLabel}`,
      `Origem: ${originName} | Vídeo: ${originDateBr} ${originTime}`,
      `Margem aplicada: ${marginLabel}`,
    ];

    if (realEv) {
      lines.push(`Horário Real Estimado: ${realEv.dateBr} ${realEv.time}`);
    }

    if (note) {
      lines.push(`Ocorrência: ${note}`);
    }

    const cards = this.cameraCards();
    if (cards.length > 0) {
      lines.push('', '*Horários por Câmera / DVR:*');
      for (const item of cards) {
        if (item.calculatedEvent) {
          lines.push(
            `- ${item.camera.nome} (${item.offsetFormatted}): ${item.calculatedEvent.dateBr} ${item.calculatedEvent.time} [${item.calculatedEvent.dayJumpLabel}]`,
          );
        } else {
          lines.push(`- ${item.camera.nome} (${item.offsetFormatted}): aguardando horário válido`);
        }
      }
    }

    return lines.join('\n');
  });

  readonly activeSummaryText = computed(() =>
    this.summaryManuallyEdited() ? this.customSummaryText() : this.generatedSummaryText(),
  );

  // =========================================================================
  // 8. Área de Relato Padronizado por Escopo (Layout Pronto)
  // =========================================================================
  readonly scopeOptions: SelectOption<ReportScope>[] = [
    { label: 'Câmera com defeito', value: 'defeito' },
    { label: 'Acidente', value: 'acidente' },
    { label: 'Furo (falha/brecha/omissão)', value: 'furo' },
    { label: 'Má conduta', value: 'ma_conduta' },
    { label: 'Sem escopo / Livre', value: 'livre' },
  ];

  readonly reportScope = signal<ReportScope>('defeito');
  readonly reportCustomScope = signal<string>('');
  readonly reportDvrName = signal<string>('');
  readonly reportEventDate = signal<string>(this.realNow().dateIso);
  readonly reportEventTime = signal<string>(this.realNow().time);
  readonly reportWhatHappened = signal<string>('');
  readonly reportDescription = signal<string>('');
  readonly customReportText = signal<string>('');
  readonly reportManuallyEdited = signal<boolean>(false);

  readonly generatedReportText = computed(() => {
    const scope = this.reportScope();
    const dvr = this.reportDvrName().trim() || 'Não informado';
    const dateBr = this.calc.isValidDate(this.reportEventDate())
      ? this.calc.formatDateBr(this.reportEventDate())
      : '--/--/----';
    const time = this.calc.isValidTime(this.reportEventTime())
      ? this.reportEventTime()
      : '--:--:--';
    const what = this.reportWhatHappened().trim() || 'Não informado';
    const desc = this.reportDescription().trim() || 'Sem descrição adicional.';

    if (scope === 'livre') {
      const customScope = this.reportCustomScope().trim();
      const parts: string[] = [];
      if (customScope) parts.push(`${customScope}`);
      parts.push(`DVR / Câmera: ${dvr}`);
      parts.push(`Data e Horário: ${dateBr} ${time}`);
      if (this.reportWhatHappened().trim()) parts.push(`Ocorrência: ${what}`);
      if (this.reportDescription().trim()) parts.push(`Descrição:\n${desc}`);
      return parts.join('\n');
    }

    const scopeTitle = SCOPE_LABELS[scope].toUpperCase();
    return [
      `*[${scopeTitle}]*`,
      `DVR / Câmera: ${dvr}`,
      `Data e Horário: ${dateBr} ${time}`,
      `O que ocorreu: ${what}`,
      `Descrição (o que foi e como foi):`,
      desc,
    ].join('\n');
  });

  readonly activeReportText = computed(() =>
    this.reportManuallyEdited() ? this.customReportText() : this.generatedReportText(),
  );

  constructor() {
    const timer = setInterval(() => {
      this.realNow.set(this.calc.extractLocalDateAndTime(new Date()));
    }, 1000);

    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  // =========================================================================
  // Ações de Tempo Global & Calculadora
  // =========================================================================
  onTimeModeChange(mode: 'tempo_real' | 'tempo_fixo'): void {
    this.timeMode.set(mode);
    if (mode === 'tempo_fixo') {
      const now = this.realNow();
      if (!this.calc.isValidDate(this.fixedDate())) this.fixedDate.set(now.dateIso);
      if (!this.calc.isValidTime(this.fixedTime())) this.fixedTime.set(now.time);
    }
  }

  syncCalculatorToNow(): void {
    const ref = this.globalRef();
    this.sourceCameraId.set('REAL');
    this.eventDate.set(ref.dateIso);
    this.eventTime.set(ref.time);
  }

  useCameraAsBase(card: CameraCardViewModel): void {
    this.sourceCameraId.set(card.camera.id);
    if (card.calculatedEvent) {
      this.eventDate.set(card.calculatedEvent.dateIso);
      this.eventTime.set(card.calculatedEvent.time);
    } else if (card.expectedNow) {
      this.eventDate.set(card.expectedNow.dateIso);
      this.eventTime.set(card.expectedNow.time);
    }
    this.notify.info(`"${card.camera.nome}" definida como câmera de origem.`);
  }

  onCardEventDateChange(card: CameraCardViewModel, newDate: string | number): void {
    const fallbackTime = card.calculatedEvent?.time ?? this.eventTime();
    if (this.sourceCameraId() !== card.camera.id) {
      this.sourceCameraId.set(card.camera.id);
      this.eventTime.set(fallbackTime);
    }
    this.eventDate.set(String(newDate ?? ''));
  }

  onCardEventTimeChange(card: CameraCardViewModel, newTime: string | number): void {
    const fallbackDate = card.calculatedEvent?.dateBr ?? this.eventDate();
    if (this.sourceCameraId() !== card.camera.id) {
      this.sourceCameraId.set(card.camera.id);
      this.eventDate.set(fallbackDate);
    }
    this.eventTime.set(String(newTime ?? ''));
  }

  // =========================================================================
  // Ações CRUD Câmera
  // =========================================================================
  openAddCamera(): void {
    const ref = this.globalRef();
    this.editingCameraId.set(null);
    this.formNome.set('');
    this.formCamDate.set(ref.dateIso);
    this.formCamTime.set(ref.time);
    this.formRefDate.set(ref.dateIso);
    this.formRefTime.set(ref.time);
    this.formTolerance.set(15);
    this.formDesiredDate.set('');
    this.formDesiredTime.set('');
    this.cameraDialogOpen.set(true);
  }

  openEditCamera(camera: Camera): void {
    this.editingCameraId.set(camera.id);
    this.formNome.set(camera.nome);
    this.formCamDate.set(camera.dataAtualCamera);
    this.formCamTime.set(camera.horaAtualCamera);
    this.formRefDate.set(camera.dataReferenciaCaptura);
    this.formRefTime.set(camera.horaReferenciaCaptura);
    this.formTolerance.set(camera.toleranciaSegundos ?? 15);
    this.formDesiredDate.set(camera.dataVideoDesejado ?? '');
    this.formDesiredTime.set(camera.horaVideoDesejado ?? '');
    this.cameraDialogOpen.set(true);
  }

  captureReferenceNow(): void {
    const now = this.timeMode() === 'tempo_real'
      ? this.calc.extractLocalDateAndTime(new Date())
      : this.globalRef();

    this.formRefDate.set(now.dateIso);
    this.formRefTime.set(now.time);
    this.notify.info(`Referência congelada em ${this.calc.formatDateBr(now.dateIso)} ${now.time}`);
  }

  saveCamera(): void {
    const nome = this.formNome().trim();
    if (!nome) {
      this.notify.warn('Informe o nome da câmera ou DVR.');
      return;
    }

    const offset = this.previewOffsetSeconds();
    if (offset === null) {
      this.notify.warn('Informe data e hora válidas da câmera (HH:MM:SS) e da referência.');
      return;
    }

    const desiredDate = this.formDesiredDate().trim();
    const desiredTime = this.formDesiredTime().trim();
    if (desiredTime && !this.calc.isValidTime(desiredTime)) {
      this.notify.warn('O horário opcional do vídeo desejado deve estar no formato HH:MM:SS.');
      return;
    }

    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    const checkStr = `${nowStamp.dateIso} ${nowStamp.time}`;
    const tolerance = Math.max(0, Number(this.formTolerance()) || 15);

    const payload: Omit<Camera, 'id'> = {
      nome,
      dataAtualCamera: this.formCamDate(),
      horaAtualCamera: this.formCamTime(),
      dataReferenciaCaptura: this.formRefDate(),
      horaReferenciaCaptura: this.formRefTime(),
      offsetSegundos: offset,
      toleranciaSegundos: tolerance,
      ultimaConferenciaEm: checkStr,
      statusContinuidade: 'batendo',
      ultimaDiferencaSegundos: 0,
      dataVideoDesejado: desiredDate || undefined,
      horaVideoDesejado: desiredTime || undefined,
    };

    const editingId = this.editingCameraId();
    if (editingId) {
      this.storage.atualizar(editingId, payload);
      if (desiredDate && desiredTime) {
        this.sourceCameraId.set(editingId);
        this.eventDate.set(desiredDate);
        this.eventTime.set(desiredTime);
      }
      this.notify.success(`Câmera "${nome}" atualizada!`);
    } else {
      const created = this.storage.adicionar(payload);
      if (desiredDate && desiredTime) {
        this.sourceCameraId.set(created.id);
        this.eventDate.set(desiredDate);
        this.eventTime.set(desiredTime);
      }
      this.notify.success(`Câmera "${nome}" adicionada!`);
    }

    this.cameraDialogOpen.set(false);
  }

  confirmDeleteCamera(camera: Camera): void {
    this.cameraToDelete.set(camera);
    this.deleteDialogOpen.set(true);
  }

  deleteCamera(): void {
    const cam = this.cameraToDelete();
    if (!cam) return;
    if (this.sourceCameraId() === cam.id) {
      this.sourceCameraId.set('REAL');
    }
    this.hiddenCameraIds.update((list) => list.filter((id) => id !== cam.id));
    this.storage.remover(cam.id);
    this.deleteDialogOpen.set(false);
    this.cameraToDelete.set(null);
    this.notify.success(`Câmera "${cam.nome}" removida.`);
  }

  onActiveCamerasChange(selectedIds: string[]): void {
    const selectedSet = new Set(selectedIds ?? []);
    const hidden = this.storage
      .cameras()
      .filter((c) => !selectedSet.has(c.id))
      .map((c) => c.id);
    this.hiddenCameraIds.set(hidden);
  }

  hideCameraFromSync(cameraId: string): void {
    this.hiddenCameraIds.update((list) => (list.includes(cameraId) ? list : [...list, cameraId]));
  }

  showAllCameras(): void {
    this.hiddenCameraIds.set([]);
  }

  deleteAllActiveCameras(): void {
    const activeIds = new Set(this.activeCameraIds());
    for (const id of activeIds) {
      if (this.sourceCameraId() === id) {
        this.sourceCameraId.set('REAL');
      }
      this.storage.remover(id);
    }
    this.hiddenCameraIds.update((list) => list.filter((id) => !activeIds.has(id)));
    this.deleteAllDialogOpen.set(false);
    this.notify.success('Câmeras selecionadas removidas.');
  }

  // =========================================================================
  // Ações de Conferência de Continuidade ("Ainda Está Batendo?")
  // =========================================================================
  openContinuityCheck(card: CameraCardViewModel): void {
    this.continuityCamera.set(card.camera);
    if (card.expectedNow) {
      this.continuityActualDate.set(card.expectedNow.dateIso);
      this.continuityActualTime.set(card.expectedNow.time);
    } else {
      this.continuityActualDate.set(card.camera.dataAtualCamera);
      this.continuityActualTime.set(card.camera.horaAtualCamera);
    }
    this.continuityDialogOpen.set(true);
  }

  fillContinuityWithExpected(): void {
    const res = this.continuityResult();
    const cam = this.continuityCamera();
    const ref = this.globalRef();
    if (!cam) return;
    const expected = res
      ? { dateIso: res.expectedDateIso, time: res.expectedTime }
      : this.calc.calculateExpectedDvrTime(ref.dateIso, ref.time, cam.offsetSegundos);

    if (expected) {
      this.continuityActualDate.set(expected.dateIso);
      this.continuityActualTime.set(expected.time);
    }
  }

  confirmContinuityInTolerance(): void {
    const cam = this.continuityCamera();
    const res = this.continuityResult();
    if (!cam || !res) return;

    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    this.storage.atualizar(cam.id, {
      ultimaConferenciaEm: `${nowStamp.dateIso} ${nowStamp.time}`,
      statusContinuidade: 'batendo',
      ultimaDiferencaSegundos: res.diffSeconds,
    });
    this.continuityDialogOpen.set(false);
    this.notify.success(`"${cam.nome}" confirmada: horário batendo!`);
  }

  updateOffsetFromContinuity(): void {
    const cam = this.continuityCamera();
    const res = this.continuityResult();
    const ref = this.globalRef();
    if (!cam || !res) return;

    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    this.storage.atualizar(cam.id, {
      offsetSegundos: res.suggestedOffsetSeconds,
      dataAtualCamera: this.continuityActualDate(),
      horaAtualCamera: this.continuityActualTime(),
      dataReferenciaCaptura: ref.dateIso,
      horaReferenciaCaptura: ref.time,
      ultimaConferenciaEm: `${nowStamp.dateIso} ${nowStamp.time}`,
      statusContinuidade: 'batendo',
      ultimaDiferencaSegundos: 0,
    });
    this.continuityDialogOpen.set(false);
    this.notify.success(
      `Desvio de "${cam.nome}" atualizado para ${this.calc.formatOffset(res.suggestedOffsetSeconds)}.`,
    );
  }

  keepPreviousOffsetFromContinuity(): void {
    const cam = this.continuityCamera();
    const res = this.continuityResult();
    if (!cam || !res) return;

    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    this.storage.atualizar(cam.id, {
      ultimaConferenciaEm: `${nowStamp.dateIso} ${nowStamp.time}`,
      statusContinuidade: 'divergente',
      ultimaDiferencaSegundos: res.diffSeconds,
    });
    this.continuityDialogOpen.set(false);
    this.notify.warn(
      `Desvio anterior mantido para "${cam.nome}" (variação registrada: ${res.diffFormatted}).`,
    );
  }

  // =========================================================================
  // Ações de Cópia, Impressão e Ocorrências
  // =========================================================================
  copyDirectTargetResult(): void {
    const direct = this.directTargetResult();
    if (!direct) return;
    const text = `${direct.name} (${direct.offsetLabel}): ${direct.result.dateBr} ${direct.result.time} [${direct.result.dayJumpLabel}]`;
    this.copyToClipboard(text, `Horário de "${direct.name}" copiado!`);
  }

  copyCameraResult(card: CameraCardViewModel): void {
    if (!card.calculatedEvent) {
      this.notify.warn('Informe um horário válido na calculadora antes de copiar.');
      return;
    }
    const text = `${card.camera.nome} (${card.offsetFormatted}): ${card.calculatedEvent.dateBr} ${card.calculatedEvent.time} [${card.calculatedEvent.dayJumpLabel}]`;
    this.copyToClipboard(text, `Horário de "${card.camera.nome}" copiado!`);
  }

  onSummaryTextChange(value: string | number): void {
    this.summaryManuallyEdited.set(true);
    this.customSummaryText.set(String(value ?? ''));
  }

  resetSummaryToAuto(): void {
    this.summaryManuallyEdited.set(false);
    this.customSummaryText.set('');
    this.occurrenceNote.set('');
    this.notify.info('Resumo restaurado para o cálculo automático.');
  }

  copySummary(): void {
    this.copyToClipboard(this.activeSummaryText(), 'Resumo copiado para a área de transferência!');
  }

  saveOccurrence(): void {
    const note = this.occurrenceNote().trim();
    if (!note) {
      this.notify.warn('Descreva o que ocorreu antes de salvar no histórico.');
      return;
    }
    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    this.storage.adicionarOcorrencia({
      criadoEm: `${this.calc.formatDateBr(nowStamp.dateIso)} ${nowStamp.time}`,
      referenciaModo: this.timeMode(),
      referenciaDataHora: this.globalRefFormatted(),
      cameraOrigemNome: this.sourceCameraName(),
      dataEvento: this.calc.isValidDate(this.eventDate())
        ? this.calc.formatDateBr(this.eventDate())
        : '--/--/----',
      horaEvento: this.eventTime(),
      margemSegundos: this.marginSeconds(),
      anotacao: note,
      resumoTexto: this.activeSummaryText(),
    });
    this.occurrenceNote.set('');
    this.notify.success('Ocorrência salva no histórico!');
  }

  copyOccurrence(item: OccurrenceRecord): void {
    this.copyToClipboard(item.resumoTexto, 'Ocorrência copiada!');
  }

  copyAllOccurrences(): void {
    const list = this.storage.occurrences();
    if (!list.length) return;
    const text = list.map((o, idx) => `#${idx + 1} (${o.criadoEm})\n${o.resumoTexto}`).join('\n\n---\n\n');
    this.copyToClipboard(text, `${list.length} ocorrências copiadas em lote!`);
  }

  // =========================================================================
  // Ações de Relato Padronizado por Escopo
  // =========================================================================
  pullDateTimeFromCalculator(): void {
    const realEv = this.realEventMoment();
    if (realEv) {
      this.reportEventDate.set(realEv.dateIso);
      this.reportEventTime.set(realEv.time);
    } else if (this.isEventInputValid()) {
      this.reportEventDate.set(this.eventDate());
      this.reportEventTime.set(this.eventTime());
    }
    if (this.sourceCameraId() !== 'REAL' && !this.reportDvrName().trim()) {
      this.reportDvrName.set(this.sourceCameraName());
    }
    this.notify.info('Data e horário puxados da calculadora!');
  }

  onReportTextChange(value: string | number): void {
    this.reportManuallyEdited.set(true);
    this.customReportText.set(String(value ?? ''));
  }

  resetReportText(): void {
    this.reportManuallyEdited.set(false);
    this.customReportText.set('');
  }

  sendReportToCopyArea(): void {
    this.summaryManuallyEdited.set(true);
    this.customSummaryText.set(this.activeReportText());
    this.notify.success('Relato enviado para a Área de Cópia e Impressão!');
  }

  copyReportText(): void {
    this.copyToClipboard(this.activeReportText(), 'Relato padronizado copiado!');
  }

  saveReport(): void {
    const dvr = this.reportDvrName().trim() || 'Não informado';
    const nowStamp = this.calc.extractLocalDateAndTime(new Date());
    const scope = this.reportScope();
    const escopoLabel =
      scope === 'livre'
        ? this.reportCustomScope().trim() || SCOPE_LABELS.livre
        : SCOPE_LABELS[scope];

    this.storage.adicionarRelato({
      criadoEm: `${this.calc.formatDateBr(nowStamp.dateIso)} ${nowStamp.time}`,
      escopo: scope,
      escopoLabel,
      nomeDvr: dvr,
      dataEvento: this.calc.isValidDate(this.reportEventDate())
        ? this.calc.formatDateBr(this.reportEventDate())
        : '--/--/----',
      horaEvento: this.reportEventTime(),
      oQueOcorreu: this.reportWhatHappened().trim(),
      descricao: this.reportDescription().trim(),
      textoMontado: this.activeReportText(),
    });
    this.notify.success('Relato salvo no histórico!');
  }

  copySavedReport(item: StandardReportRecord): void {
    this.copyToClipboard(item.textoMontado, 'Relato copiado!');
  }

  copyAllSavedReports(): void {
    const list = this.storage.reports();
    if (!list.length) return;
    const text = list.map((r, idx) => `#${idx + 1} (${r.criadoEm})\n${r.textoMontado}`).join('\n\n---\n\n');
    this.copyToClipboard(text, `${list.length} relatos copiados em lote!`);
  }

  printPage(): void {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  private copyToClipboard(text: string, successMessage: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => this.notify.success(successMessage),
        () => this.notify.error('Não foi possível copiar automaticamente.'),
      );
    } else {
      this.notify.info('Área de transferência indisponível neste ambiente.');
    }
  }
}
