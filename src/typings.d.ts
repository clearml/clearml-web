/* SystemJS module definition */
declare let module: NodeModule;
interface NodeModule {
  id: string;
}

declare module '*.json' {
    const value: any;
    export default value;
}

// Ambient declarations for untyped third-party modules (no @types available).
declare module 'semver/functions/gte' {
  const gte: (v1: string, v2: string) => boolean;
  export default gte;
}
declare module 'semver/functions/gt' {
  const gt: (v1: string, v2: string) => boolean;
  export default gt;
}
declare module 'd3-interpolate' {
  export function interpolateBasis(values: number[]): (t: number) => number;
}
declare module 'lucene';
declare module 'url' {
  export interface UrlWithStringQuery {
    protocol: string | null;
    host: string | null;
    pathname: string | null;
  }
  export function parse(urlStr: string): UrlWithStringQuery;
}
