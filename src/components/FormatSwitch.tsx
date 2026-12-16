import {FORMATS, type Format} from '../shops';

interface FormatSwitchProps {
  format: Format;
  onFormat: (format: Format) => void;
  label?: string;
}

/** Vinyl, CD, or either: what the shops are searched for, unless the label says otherwise. */
export function FormatSwitch({format, onFormat, label = 'Search the shops for'}: FormatSwitchProps) {
  return (
    <div className="view-switch" role="group" aria-label={label}>
      {FORMATS.map(({key, label: name}) => (
        <button key={key} type="button" aria-pressed={format === key} onClick={() => onFormat(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}
