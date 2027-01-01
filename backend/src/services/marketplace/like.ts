/** A "contains" pattern for LIKE that treats %, _ and \\ in the search text as ordinary characters. */
export const likePattern = (text: string) => `%${text.trim().toLowerCase().replaceAll(/[%_\\]/g, String.raw`\$&`)}%`;
