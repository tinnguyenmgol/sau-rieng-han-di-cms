/// <reference types="astro/client" />
declare const __APP_VERSION__: string;
declare namespace App {
  interface Locals { preview: boolean; themePreview?: string | null; site?: import('./services/site.ts').Site }
}
declare module 'cloudflare:workers' { export const env: unknown }
