import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { BaseControl } from '../base/base-control';
import { ButtonComponent } from '../button/button.component';
import { FormFieldComponent } from '../form-field/form-field.component';

export interface SelectOption<V = unknown> {
  label: string;
  value: V;
  disabled?: boolean;
}

@Component({
  selector: 'app-select',
  imports: [FormsModule, SelectModule, ButtonComponent, FormFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-field
      [label]="label()" [forId]="controlId()" [required]="required()"
      [hint]="hint()" [error]="errorText"
    >
      <p-select
        [inputId]="controlId()"
        [options]="options()"
        [optionLabel]="optionLabel()"
        [optionValue]="optionValue()"
        [optionDisabled]="'disabled'"
        [loading]="loading()"
        [emptyMessage]="emptyMessage()"
        [emptyFilterMessage]="emptyFilterMessage()"
        [placeholder]="placeholder()"
        [filter]="filter()"
        [showClear]="showClear()"
        [appendTo]="appendTo()"
        [disabled]="disabled()"
        [ngModel]="value()"
        [ngModelOptions]="{ standalone: true }"
        (ngModelChange)="update($event)"
        (onBlur)="markTouched()"
        [invalid]="!!errorText"
        fluid
      >
        <ng-template #empty>
          @if (!options().length && emptyActionLabel()) {
            <div class="select-empty-state">
              <span>{{ emptyMessage() }}</span>
              <app-button
                [label]="emptyActionLabel()"
                [icon]="emptyActionIcon()"
                size="small"
                (clicked)="emitEmptyAction($event)"
              />
            </div>
          } @else {
            {{ options().length ? emptyFilterMessage() : emptyMessage() }}
          }
        </ng-template>
        <ng-template #emptyfilter>
          @if (options().length) {
            {{ emptyFilterMessage() }}
          }
        </ng-template>
      </p-select>
    </app-form-field>
  `,
  styles: `
    :host { display: block; }
    .select-empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem;
      text-align: center;
    }
  `,
})
export class SelectComponent<V = unknown> extends BaseControl<V> {
  readonly options = input<SelectOption<V>[] | any[]>([]);
  readonly optionLabel = input<string>('label');
  readonly optionValue = input<string>('value');
  readonly placeholder = input<string>('Selecione...');
  readonly filter = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly emptyMessage = input<string>('No results found');
  readonly emptyFilterMessage = input<string>('No results found');
  readonly emptyActionLabel = input<string>('');
  readonly emptyActionIcon = input<string>('pi pi-plus');
  readonly showClear = input<boolean>(false);
  /** 'body' evita problemas de z-index dentro de dialogs. */
  readonly appendTo = input<'body' | 'self'>('body');
  readonly emptyAction = output<void>();

  protected emitEmptyAction(event: MouseEvent): void {
    event.stopPropagation();
    this.emptyAction.emit();
  }
}
