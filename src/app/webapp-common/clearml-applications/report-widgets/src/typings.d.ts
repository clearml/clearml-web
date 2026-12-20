declare module 'd3-interpolate' {
  export function interpolateBasis(values: number[]): (t: number) => number;
}

declare module 'url' {
  export interface UrlWithStringQuery {
    protocol: string | null;
    host: string | null;
    pathname: string | null;
  }
  export function parse(urlStr: string): UrlWithStringQuery;
}
