/** "Wing area, aspect ratio and mean chord", from labels in sentence case. */
export const listOf = (words: string[]) =>
  new Intl.ListFormat("en-GB").format(
    words.map((word, i) =>
      // A symbol or initialism such as "CL max" keeps its capitals.
      i && !/^[A-Z][A-Z0-9(/]/.test(word)
        ? word.charAt(0).toLowerCase() + word.slice(1)
        : word
    )
  );
