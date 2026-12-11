// Reading settings (#132): text size, spacing and font. Saved in localStorage and set as data attributes on
// <html>; public/theme-init.js applies them before first paint, this component keeps them in sync afterwards.
// The fonts' @font-face rules are always in the stylesheet, but browsers only download a font once it is used.
import { useEffect, useRef, useState } from 'react';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/opendyslexic/400.css';
import '@fontsource/opendyslexic/700.css';
import { useI18n, type Lang } from './i18n/index.tsx';

export const TEXT_SIZES = [100, 115, 130, 150] as const;
export const SPACINGS = ['normal', 'wide'] as const;
export const FONTS = ['system', 'atkinson', 'opendyslexic'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export type Spacing = (typeof SPACINGS)[number];
export type Font = (typeof FONTS)[number];
export interface Reading {
  size: TextSize;
  spacing: Spacing;
  font: Font;
}

export const DEFAULT_READING: Reading = { size: 100, spacing: 'normal', font: 'system' };
export const READING_KEY = 'jobsuche:reading';
/** Display languages whose script neither reading font covers; the panel says so there. */
const SCRIPT_NOT_COVERED: ReadonlySet<Lang> = new Set<Lang>(['uk', 'ru', 'ar']);
const FONT_NAMES: Record<Exclude<Font, 'system'>, string> = { atkinson: 'Atkinson Hyperlegible', opendyslexic: 'OpenDyslexic' };

/** Any stored value; unknown or broken parts fall back to the defaults. */
export function parseReading(raw: unknown): Reading {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    size: TEXT_SIZES.includes(r.size as TextSize) ? (r.size as TextSize) : DEFAULT_READING.size,
    spacing: SPACINGS.includes(r.spacing as Spacing) ? (r.spacing as Spacing) : DEFAULT_READING.spacing,
    font: FONTS.includes(r.font as Font) ? (r.font as Font) : DEFAULT_READING.font,
  };
}

export function readReading(): Reading {
  try {
    return parseReading(JSON.parse(localStorage.getItem(READING_KEY) ?? 'null'));
  } catch {
    return DEFAULT_READING;
  }
}

const isDefault = (r: Reading) => r.size === 100 && r.spacing === 'normal' && r.font === 'system';

/** Sets the data attributes (left out for defaults) and saves the choice. */
export function applyReading(r: Reading) {
  const root = document.documentElement;
  const set = (name: string, value: string | null) => (value === null ? delete root.dataset[name] : (root.dataset[name] = value));
  set('textSize', r.size === 100 ? null : String(r.size));
  set('spacing', r.spacing === 'normal' ? null : r.spacing);
  set('font', r.font === 'system' ? null : r.font);
  try {
    if (isDefault(r)) localStorage.removeItem(READING_KEY);
    else localStorage.setItem(READING_KEY, JSON.stringify(r));
  } catch {
    // Not saved; still applies for this visit.
  }
}

/** One group of mutually exclusive options as native radio buttons, styled as a segmented switch. */
function Segments<T extends string>({ legend, name, value, options, onChange, stacked = false }: { legend: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; stacked?: boolean }) {
  return (
    <fieldset className="reading-group">
      <legend>{legend}</legend>
      <div className={stacked ? 'segments stacked' : 'segments'}>
        {options.map((o) => (
          <label key={o.value} className="segment">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** "Aa" button in the header that opens the reading settings (Escape and a click outside close it). */
export function ReadingSelect() {
  const { t, lang } = useI18n();
  const [reading, setReading] = useState<Reading>(readReading);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => applyReading(reading), [reading]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const update = (patch: Partial<Reading>) => setReading((r) => ({ ...r, ...patch }));
  const sizeIndex = TEXT_SIZES.indexOf(reading.size);
  const step = (by: number) => update({ size: TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, sizeIndex + by))] });

  return (
    <div
      className="reading-select"
      ref={rootRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="switch-button reading-button"
        aria-expanded={open}
        aria-controls="reading-panel"
        aria-label={t.reading.label}
        title={t.reading.label}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">Aa</span>
      </button>
      {open && (
        <div id="reading-panel" ref={panelRef} className="reading-panel" role="group" aria-label={t.reading.label} tabIndex={-1}>
          <div className="reading-group">
            <span className="reading-legend" id="reading-size-label">
              {t.reading.textSize}
            </span>
            <div className="size-stepper" role="group" aria-labelledby="reading-size-label">
              <button type="button" className="small-button" aria-label={t.reading.smaller} disabled={sizeIndex === 0} onClick={() => step(-1)}>
                A−
              </button>
              <output aria-live="polite">{new Intl.NumberFormat(t.locale, { style: 'percent' }).format(reading.size / 100)}</output>
              <button type="button" className="small-button" aria-label={t.reading.larger} disabled={sizeIndex === TEXT_SIZES.length - 1} onClick={() => step(1)}>
                A+
              </button>
            </div>
          </div>
          <Segments
            legend={t.reading.spacing}
            name="reading-spacing"
            value={reading.spacing}
            options={[
              { value: 'normal', label: t.reading.normal },
              { value: 'wide', label: t.reading.wide },
            ]}
            onChange={(spacing) => update({ spacing })}
          />
          <Segments
            legend={t.reading.font}
            name="reading-font"
            value={reading.font}
            options={[
              { value: 'system', label: t.reading.system },
              { value: 'atkinson', label: FONT_NAMES.atkinson },
              { value: 'opendyslexic', label: FONT_NAMES.opendyslexic },
            ]}
            onChange={(font) => update({ font })}
            stacked
          />
          {SCRIPT_NOT_COVERED.has(lang) && <p className="reading-note">{t.reading.fontNote}</p>}
          <button type="button" className="small-button" disabled={isDefault(reading)} onClick={() => setReading(DEFAULT_READING)}>
            {t.reading.reset}
          </button>
        </div>
      )}
    </div>
  );
}
