declare module 'hyphen/hyphen.js' {
  export default function createHyphenator(patterns: unknown[], options: {hyphenChar: string}): (word:string)=>string;
}
declare module 'hyphen/patterns/*' {
  const pattern: unknown[];
  export default pattern;
}
