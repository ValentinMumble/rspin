const STARS = [1, 2, 3, 4, 5];

/** One to five stars, kept on Discogs for the owner. The cross after them, or the same star again, clears them. */
export function Stars({
  label,
  name,
  rating = 0,
  onRate,
}: {
  /** What the stars say, for screen readers. */
  label: string;
  /** What one is called: "Priority 3 of 5". */
  name: string;
  rating?: number;
  onRate: (rating: number) => void;
}) {
  return (
    <div className="stars" role="group" aria-label={label}>
      {STARS.map(star => (
        <button
          key={star}
          type="button"
          aria-pressed={star <= rating}
          aria-label={star === rating ? `${name} ${star} of 5: clear it` : `${name} ${star} of 5`}
          title={star === rating ? `Clear the ${name.toLowerCase()}` : `${name} ${star} of 5`}
          onClick={() => onRate(star === rating ? 0 : star)}
        >
          {star <= rating ? '★' : '☆'}
        </button>
      ))}
      {rating > 0 && (
        <button
          type="button"
          className="stars-clear"
          aria-label={`Clear the ${name.toLowerCase()}`}
          title={`Clear the ${name.toLowerCase()}`}
          onClick={() => onRate(0)}
        >
          ×
        </button>
      )}
    </div>
  );
}
