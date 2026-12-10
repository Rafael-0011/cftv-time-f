import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type BadgeSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="status-pill"
      [class.status-danger]="severity() === 'danger'"
      [class.status-success]="severity() === 'success'"
      [class.status-warn]="severity() === 'warn'"
      [class.status-info]="severity() === 'info'"
      [class.status-secondary]="severity() === 'secondary'"
      [class.status-contrast]="severity() === 'contrast'"
      [class.rounded-full]="rounded()"
    >
      @if (iconClass(); as ic) {
        <i [class]="ic" class="badge-icon"></i>
      }
      <span class="badge-text">{{ label() }}</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.65rem;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.015em;
      border-radius: 6px;
      line-height: 1.25;
      white-space: nowrap;
      transition: all 0.15s ease;
    }

    .rounded-full {
      border-radius: 9999px;
    }

    .badge-icon {
      font-size: 0.75rem;
      line-height: 1;
      display: inline-block;
    }

    .badge-text {
      line-height: 1;
    }

    .status-danger {
      background-color: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
    }

    .status-success {
      background-color: var(--verde-claro, #E8F5E9);
      color: var(--texto-preto, #111111);
      border: 1px solid var(--verde-medio, #66BB6A);
    }

    .status-warn {
      background-color: #fffbeb;
      color: var(--texto-preto, #111111);
      border: 1px solid #f59e0b;
    }

    .status-info {
      background-color: var(--verde-claro, #E8F5E9);
      color: var(--verde-escuro, #1B5E20);
      border: 1px solid var(--verde-medio, #66BB6A);
    }

    .status-secondary {
      background-color: #f1f5f9;
      color: var(--texto-preto, #111111);
      border: 1px solid #cbd5e1;
    }

    .status-contrast {
      background-color: var(--verde-escuro, #1B5E20);
      color: #ffffff;
      border: 1px solid var(--verde-escuro, #1B5E20);
    }
  `
})
export class StatusBadgeComponent {
  readonly label = input.required<string>();
  readonly severity = input<BadgeSeverity>('secondary');
  readonly icon = input<string>('');
  readonly rounded = input<boolean>(true);

  protected readonly iconClass = computed(() => {
    const ic = this.icon();
    if (!ic) return '';
    return ic.startsWith('pi ') ? ic : `pi ${ic}`;
  });
}
