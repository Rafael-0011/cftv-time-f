import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { TextareaModule } from 'primeng/textarea';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { BaseControl } from '../base/base-control';
import { FormFieldComponent } from '../form-field/form-field.component';

@Component({
  selector: 'app-input',
  imports: [
    FormsModule,
    InputTextModule,
    InputNumberModule,
    TextareaModule,
    IconFieldModule,
    InputIconModule,
    FormFieldComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-field
      [label]="label()" [forId]="controlId()" [required]="required()"
      [hint]="hint()" [error]="errorText"
    >
      @if (type() === 'number') {
        <p-inputnumber
          fluid
          [inputId]="controlId()"
          [placeholder]="placeholder()"
          [ngModel]="asNumber(value())"
          [ngModelOptions]="{ standalone: true }"
          (ngModelChange)="onNumberChange($event)"
          (onBlur)="markTouched()"
          [disabled]="disabled()"
          [readonly]="readonly()"
          [min]="min()"
          [max]="max()"
          [minFractionDigits]="minFractionDigits()"
          [maxFractionDigits]="maxFractionDigits()"
          locale="pt-BR"
          mode="decimal"
        />
      } @else if (type() === 'textarea') {
        <textarea
          pTextarea
          fluid
          [id]="controlId()"
          [rows]="rows()"
          [placeholder]="placeholder()"
          [value]="value() ?? ''"
          [disabled]="disabled()"
          [readOnly]="readonly()"
          [attr.maxlength]="maxLength()"
          [attr.aria-invalid]="!!errorText"
          (input)="onInput($event)"
          (blur)="markTouched()"
        ></textarea>
      } @else if (icon()) {
        <p-iconfield>
          <p-inputicon [class]="icon()" />
          <input
            pInputText fluid
            [id]="controlId()" [type]="type()"
            [placeholder]="placeholder()"
            [value]="value() ?? ''"
            [disabled]="disabled()"
            [readOnly]="readonly()"
            [attr.step]="type() === 'time' ? step() : null"
            [attr.inputmode]="inputMode() || null"
            [attr.maxlength]="maxLength()"
            [attr.aria-invalid]="!!errorText"
            (input)="onInput($event)"
            (blur)="markTouched()"
          />
        </p-iconfield>
      } @else {
        <input
          pInputText fluid
          [id]="controlId()" [type]="type()"
          [placeholder]="placeholder()"
          [value]="value() ?? ''"
          [disabled]="disabled()"
          [readOnly]="readonly()"
          [attr.step]="type() === 'time' ? step() : null"
          [attr.inputmode]="inputMode() || null"
          [attr.maxlength]="maxLength()"
          [attr.aria-invalid]="!!errorText"
          (input)="onInput($event)"
          (blur)="markTouched()"
        />
      }
    </app-form-field>
  `,
  styles: `:host { display: block; }`,
})
export class InputComponent extends BaseControl<string | number> {
  readonly type = input<'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'date' | 'time' | 'textarea'>('text');
  readonly placeholder = input<string>('');
  /** Classe de ícone PrimeIcons à esquerda. Ex.: 'pi pi-search' */
  readonly icon = input<string>('');
  readonly inputMode = input<string>('');
  readonly maxLength = input<number | null>(null);
  readonly rows = input<number>(3);
  readonly readonly = input<boolean>(false);
  readonly step = input<string>('1');
  /** Máscara regex com preservação de cursor: 'time' (HH:MM:SS) ou 'dateBr' (DD/MM/YYYY). */
  readonly mask = input<'time' | 'dateBr' | ''>('');
  readonly minFractionDigits = input<number>(0);
  readonly maxFractionDigits = input<number>(3);
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(null);

  override writeValue(val: string | number | null): void {
    if (this.mask() === 'dateBr' && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      const [y, m, d] = val.trim().split('-');
      super.writeValue(`${d}/${m}/${y}`);
      return;
    }
    super.writeValue(val);
  }

  protected asNumber(val: string | number | null | undefined): number | null {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return isNaN(n) ? null : n;
  }

  protected onNumberChange(num: number | null): void {
    this.update(num);
  }

  protected onInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const raw = inputEl.value;

    if (this.type() === 'number') {
      this.update(raw === '' ? null : Number(raw));
      return;
    }

    const activeMask = this.mask();
    if (activeMask === 'time' || activeMask === 'dateBr') {
      const inputEvent = event as InputEvent;
      const isDeleting =
        typeof inputEvent.inputType === 'string' && inputEvent.inputType.startsWith('delete');
      const { formatted, caret } = this.applyMaskedRegex(inputEl, activeMask, isDeleting);
      inputEl.value = formatted;
      if (typeof inputEl.setSelectionRange === 'function') {
        inputEl.setSelectionRange(caret, caret);
      }
      this.update(formatted);
      return;
    }

    this.update(raw);
  }

  /**
   * Formata HH:MM:SS ou DD/MM/YYYY via regex preservando a posição do cursor
   * para permitir edição no meio/início sem pular para o último caractere.
   */
  private applyMaskedRegex(
    inputEl: HTMLInputElement,
    maskType: 'time' | 'dateBr',
    isDeleting: boolean,
  ): { formatted: string; caret: number } {
    const raw = inputEl.value;
    const maxDigits = maskType === 'time' ? 6 : 8;
    const sep = maskType === 'time' ? ':' : '/';
    const rawCaret = inputEl.selectionStart ?? raw.length;
    const digitsBeforeCaret = raw.slice(0, rawCaret).replace(/\D/g, '').length;

    let digits = raw.replace(/\D/g, '');

    // Se o campo já estava completo e o usuário digitou no início/meio, substitui o dígito seguinte
    if (digits.length > maxDigits) {
      const extra = digits.length - maxDigits;
      if (digitsBeforeCaret < maxDigits) {
        digits = digits.slice(0, digitsBeforeCaret) + digits.slice(digitsBeforeCaret + extra);
      }
      digits = digits.slice(0, maxDigits);
    }

    const formatted =
      maskType === 'time'
        ? digits.replace(/^(\d{2})(\d)/, '$1:$2').replace(/^(\d{2}:\d{2})(\d)/, '$1:$2')
        : digits.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');

    let seenDigits = 0;
    let newCaret = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (seenDigits >= digitsBeforeCaret) break;
      newCaret = i + 1;
      if (/\d/.test(formatted[i])) {
        seenDigits++;
      }
    }

    if (!isDeleting && formatted[newCaret] === sep) {
      newCaret++;
    }

    return { formatted, caret: Math.min(newCaret, formatted.length) };
  }
}
