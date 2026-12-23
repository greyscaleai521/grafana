import { css, cx } from '@emotion/css';
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { type DateTime, type GrafanaTheme2, systemDateFormats } from '@grafana/data';
import { selectors } from '@grafana/e2e-selectors';
import { t } from '@grafana/i18n';

import { useStyles2 } from '../../../themes/ThemeContext';
import { IconButton } from '../../IconButton/IconButton';
import { Input } from '../../Input/Input';
import { commonFormat } from '../commonFormat';

export type CalendarTimeBound = 'from' | 'to';

export interface TimeOfDayParts {
  hour: number;
  minute: number;
  second: number;
}

interface Props {
  from: DateTime;
  to: DateTime;
  fromValue: string;
  toValue: string;
  fromInvalid?: boolean;
  toInvalid?: boolean;
  hourOnly?: boolean;
  calendar?: ReactNode;
  onFromValueChange: (value: string) => void;
  onToValueChange: (value: string) => void;
  onTimeChange: (bound: CalendarTimeBound, next: TimeOfDayParts) => void;
}

export function CalendarTimePicker({
  from,
  to,
  fromValue,
  toValue,
  fromInvalid,
  toInvalid,
  hourOnly = false,
  calendar,
  onFromValueChange,
  onToValueChange,
  onTimeChange,
}: Props) {
  const styles = useStyles2(getStyles);

  return (
    <div className={styles.container} data-testid="calendar-time-picker">
      <div className={cx(styles.fields, hourOnly && styles.fieldsHourOnly)} data-testid="absolute-time-fields">
        <BoundEditor
          bound="from"
          value={from}
          textValue={fromValue}
          invalid={fromInvalid}
          hourOnly={hourOnly}
          onTextChange={onFromValueChange}
          onTimeChange={onTimeChange}
        />
        <BoundEditor
          bound="to"
          value={to}
          textValue={toValue}
          invalid={toInvalid}
          hourOnly={hourOnly}
          onTextChange={onToValueChange}
          onTimeChange={onTimeChange}
        />
      </div>
      {calendar}
    </div>
  );
}

interface BoundEditorProps {
  bound: CalendarTimeBound;
  value: DateTime;
  textValue: string;
  invalid?: boolean;
  hourOnly: boolean;
  onTextChange: (value: string) => void;
  onTimeChange: (bound: CalendarTimeBound, next: TimeOfDayParts) => void;
}

function BoundEditor({ bound, value, textValue, invalid, hourOnly, onTextChange, onTimeChange }: BoundEditorProps) {
  const styles = useStyles2(getStyles);
  const inputId = useId();
  const parts = timeParts(value, textValue);
  const boundLabel =
    bound === 'from'
      ? t('time-picker.range-content.from-input', 'From')
      : t('time-picker.range-content.to-input', 'To');
  const lockedHint = t('time-picker.calendar.hires-locked', 'HiRes is off. Minutes and seconds are disabled.');
  const fieldTestId =
    bound === 'from' ? selectors.components.TimePicker.fromField : selectors.components.TimePicker.toField;
  const formattedDate = datePart(value, textValue);
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const dateValue = draftDate ?? formattedDate;

  return (
    <div className={styles.bound} data-testid={`calendar-time-${bound}`}>
      <label className={styles.label} htmlFor={inputId}>
        {boundLabel}
      </label>
      <Input
        id={inputId}
        className={styles.dateField}
        value={dateValue}
        invalid={invalid}
        placeholder={dateFormat()}
        data-testid={fieldTestId}
        onFocus={() => setDraftDate(formattedDate)}
        onBlur={() => setDraftDate(null)}
        onChange={(event) => {
          const nextDate = event.currentTarget.value;
          setDraftDate(nextDate);
          onTextChange(joinDateAndTime(nextDate, parts));
        }}
      />
      <TimeMaskInput
        label={t('time-picker.calendar.bound-time', '{{bound}} time', { bound: boundLabel })}
        parts={parts}
        hourOnly={hourOnly}
        lockedHint={lockedHint}
        onChange={(next) => onTimeChange(bound, next)}
      />
      {hourOnly ? <IconButton name="info-circle" size="sm" tooltip={lockedHint} /> : null}
    </div>
  );
}

interface TimeMaskInputProps {
  label: string;
  parts: TimeOfDayParts;
  hourOnly: boolean;
  lockedHint: string;
  onChange: (next: TimeOfDayParts) => void;
}

function TimeMaskInput({ label, parts, hourOnly, lockedHint, onChange }: TimeMaskInputProps) {
  const styles = useStyles2(getStyles);
  const inputRef = useRef<HTMLInputElement>(null);
  const committed = digitsFromParts(parts);
  const [draft, setDraft] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const digits = draft ?? committed;
  const maxDigit = hourOnly ? 2 : 6;

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || document.activeElement !== input) {
      return;
    }
    const caret = digitToCaret(Math.min(cursor, maxDigit));
    input.setSelectionRange(caret, caret);
  }, [cursor, digits, maxDigit]);

  const commitDigits = (nextDigits: string) => {
    const normalized = normalizeDigits(nextDigits, hourOnly ? parts : undefined);
    setDraft(normalized);
    const next = partsFromDigits(normalized);
    if (next.hour !== parts.hour || next.minute !== parts.minute || next.second !== parts.second) {
      onChange(next);
    }
  };

  const moveCursor = (next: number) => {
    setCursor(Math.max(0, Math.min(maxDigit, next)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Tab' || event.key === 'Escape') {
      return;
    }

    if (event.key >= '0' && event.key <= '9') {
      event.preventDefault();
      if (cursor >= maxDigit) {
        return;
      }
      const nextDigits = replaceDigit(digits, cursor, event.key);
      commitDigits(nextDigits);
      moveCursor(cursor + 1);
      return;
    }

    if (event.key === 'Backspace') {
      event.preventDefault();
      if (cursor === 0) {
        return;
      }
      const target = cursor - 1;
      commitDigits(replaceDigit(digits, target, '0'));
      moveCursor(target);
      return;
    }

    if (event.key === 'Delete') {
      event.preventDefault();
      if (cursor >= maxDigit) {
        return;
      }
      commitDigits(replaceDigit(digits, cursor, '0'));
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveCursor(cursor - 1);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveCursor(cursor + 1);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      moveCursor(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      moveCursor(maxDigit);
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
    }
  };

  const syncCursorFromInput = () => {
    const caret = inputRef.current?.selectionStart ?? 0;
    moveCursor(caretToDigit(caret));
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) {
      return;
    }
    const nextDigits = (pasted + digits.slice(pasted.length)).slice(0, 6).padEnd(6, '0');
    commitDigits(nextDigits);
    moveCursor(Math.min(maxDigit, pasted.length));
  };

  return (
    <input
      ref={inputRef}
      aria-label={label}
      title={hourOnly ? lockedHint : undefined}
      className={cx(styles.timeBox, hourOnly && styles.timeBoxLocked)}
      value={formatMask(digits)}
      inputMode="numeric"
      spellCheck={false}
      onFocus={() => {
        setDraft(committed);
        setCursor(0);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onClick={syncCursorFromInput}
      onChange={() => {
        // Digit edits are handled in onKeyDown so colons stay fixed.
      }}
    />
  );
}

function digitsFromParts(parts: TimeOfDayParts) {
  return `${pad(parts.hour)}${pad(parts.minute)}${pad(parts.second)}`;
}

function partsFromDigits(digits: string): TimeOfDayParts {
  const padded = digits.padEnd(6, '0').slice(0, 6);
  return {
    hour: clamp(Number(padded.slice(0, 2)), 23),
    minute: clamp(Number(padded.slice(2, 4)), 59),
    second: clamp(Number(padded.slice(4, 6)), 59),
  };
}

function normalizeDigits(digits: string, lockedParts?: TimeOfDayParts) {
  const next = partsFromDigits(digits);
  if (lockedParts) {
    next.minute = lockedParts.minute;
    next.second = lockedParts.second;
  }
  return digitsFromParts(next);
}

function formatMask(digits: string) {
  const padded = digits.padEnd(6, '0').slice(0, 6);
  return `${padded.slice(0, 2)}:${padded.slice(2, 4)}:${padded.slice(4, 6)}`;
}

function replaceDigit(digits: string, index: number, digit: string) {
  return `${digits.slice(0, index)}${digit}${digits.slice(index + 1)}`;
}

function caretToDigit(caret: number) {
  if (caret <= 1) {
    return caret;
  }
  if (caret <= 4) {
    return caret - 1;
  }
  if (caret <= 7) {
    return caret - 2;
  }
  return 6;
}

function digitToCaret(digit: number) {
  if (digit <= 1) {
    return digit;
  }
  if (digit <= 3) {
    return digit + 1;
  }
  if (digit <= 5) {
    return digit + 2;
  }
  return 8;
}

function clamp(value: number, max: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(max, value));
}

function timeParts(value: DateTime, textValue: string): TimeOfDayParts {
  if (value.isValid()) {
    return {
      hour: Number(value.format('HH')),
      minute: Number(value.format('mm')),
      second: Number(value.format('ss')),
    };
  }

  const match = textValue.match(/(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
  if (!match) {
    return { hour: 0, minute: 0, second: 0 };
  }

  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
    second: Number(match[3]),
  };
}

function dateFormat() {
  return (commonFormat ?? systemDateFormats.fullDate).split(' ')[0] || 'YYYY-MM-DD';
}

function datePart(value: DateTime, textValue: string) {
  if (value.isValid()) {
    return value.format(dateFormat());
  }

  return textValue.trim().split(/\s+/)[0] ?? '';
}

function joinDateAndTime(dateValue: string, parts: TimeOfDayParts) {
  return `${dateValue} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function getStyles(theme: GrafanaTheme2) {
  const fieldHeight = theme.spacing(theme.components.height.md);
  const fieldFontSize = theme.typography.size.md;

  return {
    container: css({
      display: 'flex',
      flexDirection: 'column',
      gap: theme.spacing(1),
      width: '100%',
      maxWidth: '100%',
      minWidth: 0,
    }),
    fields: css({
      display: 'grid',
      gridTemplateColumns: 'auto minmax(118px, 1.15fr) minmax(96px, 1fr)',
      columnGap: theme.spacing(1),
      rowGap: theme.spacing(1),
      alignItems: 'center',
    }),
    fieldsHourOnly: css({
      gridTemplateColumns: 'auto minmax(118px, 1.15fr) minmax(96px, 1fr) auto',
    }),
    bound: css({
      display: 'contents',
    }),
    label: css({
      margin: 0,
      color: theme.colors.text.primary,
      fontSize: theme.typography.bodySmall.fontSize,
      fontWeight: theme.typography.fontWeightMedium,
      lineHeight: fieldHeight,
    }),
    dateField: css({
      minWidth: 118,
      input: {
        textAlign: 'center',
      },
    }),
    timeBox: css({
      width: '100%',
      minWidth: 96,
      height: fieldHeight,
      padding: theme.spacing(0, 1),
      border: `1px solid ${theme.components.input.borderColor}`,
      borderRadius: theme.shape.radius.default,
      background: theme.components.input.background,
      color: theme.components.input.text,
      fontSize: fieldFontSize,
      fontVariantNumeric: 'tabular-nums',
      lineHeight: fieldHeight,
      textAlign: 'center',
      letterSpacing: '0.04em',
      cursor: 'text',
      '&:focus': {
        outline: 'none',
        borderColor: theme.colors.primary.border,
      },
    }),
    timeBoxLocked: css({
      background: theme.colors.background.secondary,
    }),
  };
}
