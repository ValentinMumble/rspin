/** The sign of a record you want: filled once it is on your wishlist. Stars are for ratings only. */
export function Bookmark({filled = false}: {filled?: boolean}) {
  return (
    <svg className="bookmark" viewBox="0 0 12 16" aria-hidden="true">
      <path
        d="M2 1.5h8a.8.8 0 0 1 .8.8v12L6 10.7l-4.8 3.6v-12A.8.8 0 0 1 2 1.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
