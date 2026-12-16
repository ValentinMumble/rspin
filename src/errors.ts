/** What went wrong, in words to show. */
export const messageOf = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));
