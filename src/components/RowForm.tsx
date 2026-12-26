import { Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSettings } from '@/data/hooks';
import { blankFields, type Category, type Fields, type Priority, type TableName, type Tables } from '@/data/schema';
import { store } from '@/data/store';
import { today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { Dialog } from './Dialog';
import {
  AmountInput,
  Choice,
  DomainChoice,
  Field,
  GroupField,
  IntegerInput,
  PriorityChoice,
  Stars,
  Switch,
  TagsInput,
  WeekdaysInput,
} from './fields';
import { removeWithUndo } from './toast';
import { Button, cx } from './ui';

type Key<T extends TableName> = Extract<keyof Fields<T>, string>;

export interface FieldDef<T extends TableName> {
  key: Key<T>;
  label: string;
  type:
    | 'text'
    | 'long'
    | 'date'
    | 'amount'
    | 'integer'
    | 'choice'
    | 'select'
    | 'tags'
    | 'stars'
    | 'domain'
    | 'priority'
    | 'switch'
    | 'weekdays';
  /** For choice and select. */
  options?: Record<string, string> | Category[];
  /** For select: name of the "nothing" choice, saved as null. */
  empty?: string;
  required?: boolean;
  /** The amount must be more than zero. */
  positive?: boolean;
  /** Zero is an answer, so it is shown. */
  showZero?: boolean;
  /** Words already used, offered while typing. */
  suggestions?: string[];
  placeholder?: string;
  hint?: string | ((values: Fields<T>) => string | undefined);
  half?: boolean;
  /** Hide the field when it makes no sense with the other values. */
  when?: (values: Fields<T>) => boolean;
}

interface Props<T extends TableName> {
  table: T;
  /** The row to change, or nothing to create one. */
  row?: Tables[T];
  draft?: Partial<Fields<T>>;
  /** Fixed id for a new row, when it must not be created twice (see ids.ts). */
  newId?: string;
  fields: FieldDef<T>[];
  titles: { create: string; edit: string; removed: string };
  /** Last adjustments before saving, for the values that depend on others. */
  prepare?: (values: Fields<T>, before: Tables[T] | undefined) => Fields<T>;
  /** Called after each change, to fill a field from another one. */
  derive?: (values: Fields<T>, changed: string) => Partial<Fields<T>>;
  extra?: (values: Fields<T>, set: (patch: Partial<Fields<T>>) => void) => ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  onClose: () => void;
  onSaved?: (row: Tables[T], isNew: boolean) => void;
}

function toOptions(options: FieldDef<TableName>['options']): { value: string; label: string }[] {
  if (Array.isArray(options)) return options.map(({ id, label }) => ({ value: id, label }));
  return Object.entries(options ?? {}).map(([value, label]) => ({ value, label }));
}

/** The form shared by most tables: it is described by a list of fields. */
export function RowForm<T extends TableName>(props: Props<T>) {
  const { table, row, draft, newId, fields, titles, prepare, derive, extra, actions, wide, onClose, onSaved } = props;
  const { currency } = useSettings();
  const [values, setValues] = useState<Fields<T>>(() =>
    row ? (structuredClone(row) as unknown as Fields<T>) : { ...blankFields(table, today()), ...draft },
  );
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (patch: Partial<Fields<T>>): void => {
    setTouched(true);
    setErrors({});
    setValues((before) => {
      const next = { ...before, ...patch };
      return derive ? { ...next, ...derive(next, Object.keys(patch)[0] ?? '') } : next;
    });
  };
  const visible = fields.filter((field) => field.when?.(values) ?? true);
  const firstTyped = visible.findIndex((field) => field.type === 'text' || field.type === 'amount');

  const save = (): void => {
    const found: Record<string, string> = {};
    for (const field of visible) {
      const value = values[field.key] as unknown;
      if (typeof value === 'number' && Number.isNaN(value))
        found[field.key] = tr(
          `Écris un nombre, par exemple 45,5 ${currency}.`,
          `Type a number, for example 45.5 ${currency}.`,
        );
      else if (
        field.required &&
        (value === null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && value.length === 0))
      ) {
        found[field.key] = tr('Ce champ est nécessaire.', 'This field is required.');
      } else if (field.positive && value === 0) found[field.key] = tr('Indique un montant.', 'Enter an amount.');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const trimmed = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
    ) as Fields<T>;
    const ready = prepare ? prepare(trimmed, row) : trimmed;
    if (row) {
      store.update(table, row.id, ready);
      onSaved?.({ ...row, ...ready }, false);
    } else {
      const created = store.create(table, ready, newId);
      onSaved?.(created, true);
    }
    onClose();
  };

  return (
    <Dialog
      title={row ? titles.edit : titles.create}
      onClose={onClose}
      onSubmit={save}
      unsaved={touched}
      wide={wide}
      footer={
        <>
          {row && (
            <Button
              look="danger"
              icon={Trash2}
              className="me-auto"
              onClick={() => {
                removeWithUndo(table, row.id, titles.removed);
                onClose();
              }}
            >
              {tr('Supprimer', 'Delete')}
            </Button>
          )}
          {actions}
          <Button look="primary" type="submit">
            {row ? tr('Enregistrer', 'Save') : tr('Ajouter', 'Add')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {visible.map((field, index) => (
          <OneField
            key={field.key}
            field={field as unknown as FieldDef<TableName>}
            hint={typeof field.hint === 'function' ? field.hint(values) : field.hint}
            value={values[field.key]}
            error={errors[field.key]}
            autoFocus={index === firstTyped && !row}
            onChange={(value) => set({ [field.key]: value } as Partial<Fields<T>>)}
          />
        ))}
        {extra && <div className="col-span-2">{extra(values, set)}</div>}
      </div>
    </Dialog>
  );
}

function OneField({
  field,
  hint,
  value,
  error,
  autoFocus,
  onChange,
}: {
  field: FieldDef<TableName>;
  hint?: string;
  value: unknown;
  error?: string;
  autoFocus: boolean;
  onChange: (value: unknown) => void;
}) {
  const span = field.half ? 'col-span-1' : 'col-span-2';
  switch (field.type) {
    case 'choice':
      return (
        <GroupField label={field.label} className={span}>
          <Choice value={value as string} options={toOptions(field.options)} onChange={onChange} />
        </GroupField>
      );
    case 'domain':
      return (
        <GroupField label={field.label} className={span}>
          <DomainChoice value={value as string | null} onChange={(id) => onChange(id === value ? null : id)} />
        </GroupField>
      );
    case 'priority':
      return (
        <GroupField label={field.label} className={span}>
          <PriorityChoice value={value as Priority} onChange={onChange} />
        </GroupField>
      );
    case 'stars':
      return (
        <GroupField label={field.label} className={span}>
          <Stars value={value as number | null} onChange={onChange} />
        </GroupField>
      );
    case 'weekdays':
      return (
        <GroupField label={field.label} className={span}>
          <WeekdaysInput value={value as number[]} onChange={onChange} />
          {(error || hint) && (
            <p role={error ? 'alert' : undefined} className={cx('mt-1.5 text-sm', error ? 'text-bad' : 'text-ink-2')}>
              {error || hint}
            </p>
          )}
        </GroupField>
      );
    case 'switch':
      return (
        <div className={span}>
          <Switch label={field.label} checked={value as boolean} onChange={onChange} />
        </div>
      );
    default:
      return (
        <Field label={field.label} hint={hint} error={error} className={span}>
          {(control) => {
            switch (field.type) {
              case 'long':
                return (
                  <textarea
                    {...control}
                    dir="auto"
                    rows={3}
                    className="field field-sizing-content min-h-20"
                    placeholder={field.placeholder}
                    value={value as string}
                    onChange={(event) => onChange(event.target.value)}
                  />
                );
              case 'date':
                return (
                  <input
                    {...control}
                    type="date"
                    className="field"
                    value={(value as string | null) ?? ''}
                    onChange={(event) => onChange(event.target.value || null)}
                  />
                );
              case 'amount':
                return (
                  <AmountInput
                    {...control}
                    data-autofocus={autoFocus || undefined}
                    showZero={field.showZero}
                    placeholder={field.placeholder}
                    value={value as number | null}
                    onChange={onChange}
                  />
                );
              case 'integer':
                return <IntegerInput {...control} value={value as number | null} onChange={onChange} />;
              case 'select':
                return (
                  <select
                    {...control}
                    className="field"
                    value={(value as string | null) ?? ''}
                    onChange={(event) => onChange(event.target.value || (field.empty ? null : ''))}
                  >
                    {field.empty && <option value="">{field.empty}</option>}
                    {!(field.empty && value === null) &&
                      !toOptions(field.options).some((option) => option.value === value) && (
                        <option value={value as string}>{tr('Choisir…', 'Choose…')}</option>
                      )}
                    {toOptions(field.options).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                );
              case 'tags':
                return <TagsInput id={control.id} value={value as string[]} onChange={onChange} />;
              default:
                return (
                  <>
                    <input
                      {...control}
                      dir="auto"
                      className="field"
                      data-autofocus={autoFocus || undefined}
                      autoComplete="off"
                      list={field.suggestions?.length ? `${control.id}-list` : undefined}
                      placeholder={field.placeholder}
                      value={value as string}
                      onChange={(event) => onChange(event.target.value)}
                    />
                    {!!field.suggestions?.length && (
                      <datalist id={`${control.id}-list`}>
                        {field.suggestions.map((word) => (
                          <option key={word} value={word} />
                        ))}
                      </datalist>
                    )}
                  </>
                );
            }
          }}
        </Field>
      );
  }
}
