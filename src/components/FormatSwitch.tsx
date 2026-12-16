import {FORMATS, type Format} from '../shops';

interface FormatSwitchProps {
  format: Format;
  onFormat: (format: Format) => void;
}

/** What the shops are searched for: vinyl, CD, or either. */
export function FormatSwitch({format, onFormat}: FormatSwitchProps) {
  return (
    <div className="view-switch" role="group" aria-label="Search the shops for">
      {FORMATS.map(({key, label}) => (
        <button key={key} type="button" aria-pressed={format === key} onClick={() => onFormat(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}
