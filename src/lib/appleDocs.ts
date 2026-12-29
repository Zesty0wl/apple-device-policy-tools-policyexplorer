/** Apple's documentation page for a policy. Its address is the title without spaces or punctuation. */
export const appleDocsUrl = (title: string): string =>
  `https://developer.apple.com/documentation/devicemanagement/${title.toLowerCase().replace(/[^a-z0-9]/g, '')}`
