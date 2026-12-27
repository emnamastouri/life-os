import { Eye, EyeOff, Star, X } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useSettings } from '@/data/hooks';
import type { Priority } from '@/data/schema';
import { weekdayName } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { PRIORITIES } from '@/lib/labels';
import { parseAmount } from '@/lib/text';
import { colorVar, cx, Dot } from './ui';

export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': note ? `${id}-note` : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={cx('mt-1 text-sm', error ? 'text-bad' : 'text-ink-3')}>
          {note}
        </p>
      )}
    </div>
  );
}

/** A group of buttons is not a single control, so it gets a group label instead of <label>. */
export function GroupField({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cx('min-w-0', className)}>
      <p id={id} className="mb-1 text-sm font-medium text-ink-2">
        {label}
      </p>
      {children}
    </div>
  );
}

/** A password, with a button to check what was typed. */
export function PasswordInput({
  value,
  onChange,
  ...control
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'className'> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const [isShown, setShown] = useState(false);
  const Icon = isShown ? EyeOff : Eye;
  return (
    <div className="relative">
      <input
        {...control}
        type={isShown ? 'text' : 'password'}
        className="field pe-12"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        aria-pressed={isShown}
        aria-label={tr('Afficher le mot de passe', 'Show the password')}
        onClick={() => setShown(!isShown)}
        className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-e-xl text-ink-3 hover:text-ink"
      >
        <Icon aria-hidden size={19} />
      </button>
    </div>
  );
}

export function Choice<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T | null;
  options: { value: T; label: string; color?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cx(
            'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-[background-color,border-color,color,scale] duration-200 active:scale-95 sm:min-h-9',
            option.value === value
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink',
          )}
        >
          {option.color && <Dot color={option.color} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Several days of the week, 1 = Monday. */
export function WeekdaysInput({ value, onChange }: { value: number[]; onChange: (value: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
        const isOn = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(isOn ? value.filter((other) => other !== day) : [...value, day].sort())}
            className={cx(
              'min-h-10 min-w-11 rounded-full border px-2.5 text-sm font-semibold transition-[background-color,border-color,color,scale] duration-200 active:scale-95 sm:min-h-9',
              isOn
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink',
            )}
          >
            {weekdayName(day)}
          </button>
        );
      })}
    </div>
  );
}

export function DomainChoice({ value, onChange }: { value: string | null; onChange: (value: string) => void }) {
  const { domains } = useSettings();
  return (
    <Choice
      value={value}
      onChange={onChange}
      options={domains.map(({ id, label, color }) => ({ value: id, label, color: colorVar(color) }))}
    />
  );
}

const PRIORITY_ORDER: Priority[] = [1, 2, 3, 0];

export function PriorityChoice({ value, onChange }: { value: Priority; onChange: (value: Priority) => void }) {
  return (
    <Choice
      value={value}
      onChange={onChange}
      options={PRIORITY_ORDER.map((priority) => ({ value: priority, label: PRIORITIES[priority] }))}
    />
  );
}

/** Accepts "12,5" as well as "12.5". `onChange` receives NaN while the text is not a valid amount. */
export function AmountInput({
  value,
  onChange,
  showZero = false,
  unit,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number | null;
  onChange: (value: number | null) => void;
  /** When zero means something ("free"), instead of "nothing typed yet". */
  showZero?: boolean;
  /** Instead of the currency. */
  unit?: string;
}) {
  const { currency } = useSettings();
  const [typed, setTyped] = useState('');
  const read = (text: string): number | null => (text.trim() ? (parseAmount(text) ?? Number.NaN) : null);
  // Show what was typed, unless the amount was changed from outside (computed from a rate, for example).
  const text = Object.is(read(typed), value)
    ? typed
    : value || (showZero && value === 0)
      ? String(value).replace('.', ',')
      : '';
  return (
    <div className="relative">
      <input
        {...rest}
        className="field pe-12"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setTyped(event.target.value);
          onChange(read(event.target.value));
        }}
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-ink-3">
        {unit ?? currency}
      </span>
    </div>
  );
}

export function IntegerInput({
  value,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <input
      {...rest}
      className="field"
      inputMode="numeric"
      autoComplete="off"
      value={value ?? ''}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, 5);
        onChange(digits ? Number(digits) : null);
      }}
    />
  );
}

export function TagsInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [text, setText] = useState('');
  const add = (): void => {
    const tags = text
      .split(/[,،\s]+/)
      .map((tag) => tag.replace(/^#/, ''))
      .filter((tag) => tag && !value.includes(tag));
    if (tags.length > 0) onChange([...value, ...new Set(tags)]);
    setText('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((tag) => (
        <span key={tag} className="pop-in inline-flex items-center rounded-full bg-sunken ps-3 text-sm font-medium">
          #{tag}
          <button
            type="button"
            aria-label={tr(`Retirer ${tag}`, `Remove ${tag}`)}
            className="flex size-8 items-center justify-center text-ink-3 hover:text-ink"
            onClick={() => onChange(value.filter((other) => other !== tag))}
          >
            <X aria-hidden size={14} />
          </button>
        </span>
      ))}
      <input
        id={id}
        dir="auto"
        className="field w-40 grow"
        placeholder={tr('Ajouter, puis Entrée', 'Add, then Enter')}
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if ((event.key === 'Enter' || event.key === ',' || event.key === '،') && text.trim()) {
            event.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
}

export function Stars({ value, onChange }: { value: number | null; onChange?: (value: number | null) => void }) {
  if (!onChange) {
    return value ? (
      <span className="inline-flex items-center gap-1 text-sm font-medium">
        <Star aria-hidden size={14} className="fill-(--c-yellow) text-(--c-yellow)" />
        {value}/5
      </span>
    ) : null;
  }
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-pressed={value === star}
          aria-label={tr(`${star} sur 5`, `${star} out of 5`)}
          className="flex size-11 items-center justify-center rounded-xl transition-[background-color,scale] hover:bg-sunken active:scale-80"
          onClick={() => onChange(value === star ? null : star)}
        >
          <Star
            aria-hidden
            size={24}
            className={value && star <= value ? 'fill-(--c-yellow) text-(--c-yellow)' : 'text-line-strong'}
          />
        </button>
      ))}
    </div>
  );
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 sm:min-h-10">
      <span className="font-medium">{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong transition-colors duration-250 before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-white before:shadow-sm before:transition-[translate,width] before:duration-300 before:ease-spring checked:bg-fill checked:before:translate-x-5 active:before:w-6 checked:active:before:translate-x-4"
      />
    </label>
  );
}
