/** `version` from package.json, set by Vite's `define` at build time. */
declare const __APP_VERSION__: string;
/** The short commit the app was built from, or '' if unknown. */
declare const __APP_COMMIT__: string;
/** Whether this build carries the dev toolbox: any build not from `main` (#268). */
declare const __DEV_TOOLS__: boolean;
