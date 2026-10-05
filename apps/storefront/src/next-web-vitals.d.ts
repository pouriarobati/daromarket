declare module 'next/dist/compiled/web-vitals' {
  export type Rating = 'good' | 'needs-improvement' | 'poor';
  export type NavigationType =
    | 'navigate'
    | 'reload'
    | 'back-forward'
    | 'back-forward-cache'
    | 'prerender'
    | 'restore';

  export interface Metric {
    name: 'CLS' | 'FCP' | 'FID' | 'INP' | 'LCP' | 'TTFB';
    value: number;
    rating: Rating;
    navigationType: NavigationType;
    id: string;
    delta: number;
    entries: PerformanceEntry[];
  }
}
