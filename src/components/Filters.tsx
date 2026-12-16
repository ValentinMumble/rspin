import {flag} from '../countries';
import {SCENES, SCENE_ORDER} from '../scenes';
import {cssVars} from '../style';
import type {Filtering} from '../useFilters';

interface FiltersProps {
  filters: Filtering;
  hidden: boolean;
  /** Something went wrong with Spotify. */
  notice: string | null;
  /** How many albums show, or match the search. */
  result: string;
}

/** The scenes, then the countries. On phones they fold away behind the Filters button. */
export function Filters({filters, hidden, notice, result}: FiltersProps) {
  return (
    <>
      <div className="scenes" role="group" aria-label="Filter by scene" hidden={hidden}>
        <button
          type="button"
          className="chip chip-all"
          aria-pressed={filters.scenes.size === 0}
          onClick={filters.everyScene}
        >
          All scenes
        </button>
        {SCENE_ORDER.map(scene => (
          <button
            key={scene}
            type="button"
            className="chip"
            style={cssVars({'--scene': SCENES[scene].color})}
            aria-pressed={filters.scenes.has(scene)}
            onClick={() => filters.toggleScene(scene)}
          >
            {SCENES[scene].label}
          </button>
        ))}
        {notice && <span className="notice">{notice}</span>}
        <span className="result-count">{result}</span>
      </div>

      <div className="scenes countries" role="group" aria-label="Filter by country" hidden={hidden}>
        <button
          type="button"
          className="chip chip-all"
          aria-pressed={filters.countries.size === 0}
          onClick={filters.everyCountry}
        >
          All countries
        </button>
        {filters.knownCountries.map(({code, name, count}) => (
          <button
            key={code}
            type="button"
            className="chip chip-country"
            aria-pressed={filters.countries.has(code)}
            onClick={() => filters.toggleCountry(code)}
          >
            <span aria-hidden="true">{flag(code)}</span> {name}
            <span className="chip-count">{count}</span>
          </button>
        ))}
      </div>
    </>
  );
}
