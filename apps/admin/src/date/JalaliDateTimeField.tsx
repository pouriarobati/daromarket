import { useEffect, useId, useMemo, useState } from 'react';
import {
  formatPersianDateTime,
  nowInAdminTimeZone,
  persianDateTimeParts,
  persianDateTimeToIso,
  persianMonthLength,
  persianMonthName,
  persianMonthStartWeekday,
  shiftPersianMonth,
  toPersianNumber,
  type PersianDateTime,
} from './persian.js';

const weekDays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

function initialValue(value?: string): PersianDateTime {
  if (!value) return nowInAdminTimeZone();
  return persianDateTimeParts(value);
}

function two(value: number): string {
  return String(value).padStart(2, '0');
}

export function JalaliDateTimeField({
  name,
  label,
  defaultValue,
  required = true,
  disabled = false,
  onValueChange,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  onValueChange?: (isoValue: string) => void;
}) {
  const id = useId();
  const [selected, setSelected] = useState<PersianDateTime>(() => initialValue(defaultValue));
  const [view, setView] = useState(() => {
    const initial = initialValue(defaultValue);
    return { year: initial.year, month: initial.month };
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const next = initialValue(defaultValue);
    setSelected(next);
    setView({ year: next.year, month: next.month });
  }, [defaultValue]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const isoValue = useMemo(() => persianDateTimeToIso(selected), [selected]);

  useEffect(() => {
    onValueChange?.(isoValue);
  }, [isoValue, onValueChange]);

  const monthLength = useMemo(
    () => persianMonthLength(view.year, view.month),
    [view.year, view.month],
  );
  const startWeekday = useMemo(
    () => persianMonthStartWeekday(view.year, view.month),
    [view.year, view.month],
  );
  const calendarDays = useMemo(
    () => [
      ...Array<null>(startWeekday).fill(null),
      ...Array.from({ length: monthLength }, (_, index) => index + 1),
    ],
    [startWeekday, monthLength],
  );

  function moveMonth(delta: number) {
    setView((current) => shiftPersianMonth(current.year, current.month, delta));
  }

  function selectDay(day: number) {
    setSelected((current) => ({
      ...current,
      year: view.year,
      month: view.month,
      day,
    }));
  }

  function updateTime(value: string) {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) return;

    setSelected((current) => ({
      ...current,
      hour: Number(match[1]),
      minute: Number(match[2]),
    }));
  }

  const selectedInView = selected.year === view.year && selected.month === view.month;

  return (
    <div className="jalali-field">
      <label id={id + '-label'}>{label}</label>
      <input type="hidden" name={name} value={isoValue} />
      <button
        type="button"
        className="jalali-field__trigger"
        aria-labelledby={id + '-label'}
        aria-expanded={open}
        aria-controls={id + '-picker'}
        aria-required={required}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{formatPersianDateTime(isoValue)}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div id={id + '-picker'} className="jalali-picker" role="dialog" aria-modal="false">
          <div className="jalali-picker__header">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="ماه قبل">
              ‹
            </button>

            <strong>
              {persianMonthName(view.year, view.month)} {toPersianNumber(view.year)}
            </strong>
            <button type="button" onClick={() => moveMonth(1)} aria-label="ماه بعد">
              ›
            </button>
          </div>
          <div className="jalali-picker__weekdays" aria-hidden="true">
            {weekDays.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="jalali-picker__days">
            {calendarDays.map((day, index) =>
              day === null ? (
                <span key={'blank-' + index} />
              ) : (
                <button
                  key={day}
                  type="button"
                  className={
                    selectedInView && selected.day === day
                      ? 'jalali-picker__day is-selected'
                      : 'jalali-picker__day'
                  }
                  aria-pressed={selectedInView && selected.day === day}
                  onClick={() => selectDay(day)}
                >
                  {toPersianNumber(day)}
                </button>
              ),
            )}
          </div>
          <div className="jalali-picker__time">
            <label>
              ساعت
              <input
                type="time"
                value={two(selected.hour) + ':' + two(selected.minute)}
                onChange={(event) => updateTime(event.currentTarget.value)}
                step={60}
              />
            </label>
            <small>منطقه زمانی: تهران</small>
          </div>
          <div className="jalali-picker__actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                const now = nowInAdminTimeZone();
                setSelected(now);
                setView({ year: now.year, month: now.month });
              }}
            >
              اکنون
            </button>
            <button type="button" className="button button--primary" onClick={() => setOpen(false)}>
              تأیید
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
