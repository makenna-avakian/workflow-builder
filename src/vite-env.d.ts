/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional URL of your drafting backend (see examples/server). Never an API key. */
  readonly VITE_DRAFT_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
