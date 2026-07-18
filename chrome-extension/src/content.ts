import { buildImportPlan } from "./import-plan";
import type { XapRequest, XapResponse } from "./messages";
import { importIntoEditor, probeEditor } from "./x-editor";

chrome.runtime.onMessage.addListener((message: XapRequest, _sender, sendResponse) => {
  if (message.type === "xap:probe") {
    respond(sendResponse, () => probeEditor());
    return false;
  }

  if (message.type === "xap:import") {
    void importIntoEditor(buildImportPlan(message.payload))
      .then((data) => sendResponse({ data, ok: true } satisfies XapResponse))
      .catch((error: unknown) => sendResponse({
        error: error instanceof Error ? error.message : String(error),
        ok: false
      } satisfies XapResponse));
    return true;
  }

  return false;
});

function respond<T>(
  sendResponse: (response: XapResponse) => void,
  action: () => T
): void {
  try {
    sendResponse({ data: action(), ok: true } as XapResponse);
  } catch (error) {
    sendResponse({
      error: error instanceof Error ? error.message : String(error),
      ok: false
    });
  }
}
