import {useOffer} from '../offers';
import {fromFrance, SHOPS, type Format} from '../shops';

interface ShopLinksProps {
  artist: string;
  title: string;
  format: Format;
}

const exact = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR'});
const round = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});

/**
 * One link per shop, each on its search for a used copy of this record. Discogs' lowest price is the world's, not
 * France's like the link: it cannot be asked for one country, so it stands apart from the link.
 */
export function ShopLinks({artist, title, format}: ShopLinksProps) {
  const offer = useOffer(artist, title, format);
  return (
    <div className="shops" role="group" aria-label={`Find a used copy of ${title}`}>
      {SHOPS.map(({name, url}) => {
        const discogs = name === 'Discogs';
        return (
          <a
            key={name}
            href={discogs && offer ? fromFrance(offer.url) : url(artist, title, format)}
            target="_blank"
            rel="noreferrer"
            title={discogs ? 'Copies sold from France' : undefined}
          >
            {name}
          </a>
        );
      })}
      {/* There from the start, or every row would move as its prices come in. */}
      <span
        className="shops-price"
        title={
          offer
            ? `Discogs: ${offer.copies} copies from ${exact.format(offer.euros)} worldwide, before shipping`
            : undefined
        }
      >
        {offer && `from ${(offer.euros < 1 ? exact : round).format(offer.euros)} worldwide`}
      </span>
    </div>
  );
}
