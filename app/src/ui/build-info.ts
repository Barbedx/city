// Version of the running build, put in by vite.config.ts (tools/build-label.ts).
declare const __BUILD_LABEL__: string;

export const BUILD_LABEL = typeof __BUILD_LABEL__ === 'string' ? __BUILD_LABEL__ : 'dev';

declare const __MODEL_VERSIONS__: { cars: string | null; people: string | null };

export const MODEL_VERSIONS =
  typeof __MODEL_VERSIONS__ === 'object' ? __MODEL_VERSIONS__ : { cars: null, people: null };
