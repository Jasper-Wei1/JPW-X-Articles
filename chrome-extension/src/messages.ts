import type { XArticlesExtensionPayload } from "../../src/extension-payload";

export interface EditorProbe {
  blank: boolean;
  bodyCharacters: number;
  titleCharacters: number;
}

export interface ImportResult {
  importedBlocks: number;
  warnings: string[];
}

export type XapRequest =
  | { type: "xap:probe" }
  | { payload: XArticlesExtensionPayload; type: "xap:import" };

export type XapResponse =
  | { data: EditorProbe | ImportResult; ok: true }
  | { error: string; ok: false };
