export {};

declare global {
  interface Window {
    syntaxstepDesktop?: {
      readonly isDesktop: true;
      readonly platform: string;
    };
  }
}
