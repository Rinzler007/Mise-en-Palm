import type { Recipe, ResearchEvent, Settings } from "./types";
export type User = { id: number; username: string };
export type WorkspaceState = {
  recipes: Recipe[];
  settings: Settings;
  events: ResearchEvent[];
  plan: Record<string, string | string[]>;
  shoppingChecked: string[];
};
export type Workspace = WorkspaceState & {
  revision: number;
  initialized: boolean;
};
let csrfToken = "";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
// Send JSON through the same-origin Django API. Cookies identify the account;
// the latest session response supplies the token needed for protected writes.
// Errors are returned to the UI so unsaved work remains visible and exportable.
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(
      "Cannot reach the server. Your changes have not been saved yet.",
      0,
    );
  }
  const data = await response.json().catch(() => ({
    detail: "The server could not process this request. Please try again.",
  }));
  if (!response.ok) {
    const text =
      typeof data.detail === "string"
        ? data.detail
        : response.status === 403
          ? "Your session expired or the request was rejected. Export unsaved changes before signing in again."
          : JSON.stringify(data);
    throw new ApiError(text, response.status);
  }
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data as T;
}

export async function downloadRecipeDocument(
  recipes: Recipe[],
  format: "docx" | "pdf",
) {
  let response: Response;
  try {
    response = await fetch("/api/recipe-documents/export/", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
      body: JSON.stringify({ recipes, format }),
    });
  } catch {
    throw new Error("Cannot reach the server to prepare the recipe document.");
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : "The recipe document could not be prepared. Please sign in again or retry.",
    );
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    recipes.length === 1
      ? `${recipes[0].title.replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 70) || "recipe"}.${format}`
      : `mise-en-palm-recipes.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readWordRecipes(file: File): Promise<Recipe[]> {
  const data = new FormData();
  data.append("file", file);
  let response: Response;
  try {
    response = await fetch("/api/recipe-documents/import/", {
      method: "POST",
      credentials: "same-origin",
      headers: { "X-CSRFToken": csrfToken },
      body: data,
    });
  } catch {
    throw new Error("Cannot reach the server to read the Word document.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      typeof result.detail === "string"
        ? result.detail
        : "The Word recipe could not be read. Keep the document’s recipe tables and field labels when editing it.",
    );
  return result.recipes;
}

export async function uploadRecipePhoto(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/photos/", {
    method: "POST",
    credentials: "same-origin",
    headers: csrfToken ? { "X-CSRFToken": csrfToken } : {},
    body,
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.detail === "string" ? data.detail : JSON.stringify(data),
    );
  return data.url;
}
