import { API_URL, ApiError } from "./client";
import { readSession } from "./session";

/** Fetches a file that needs the sign-in token and hands it to the browser as a download. */
export async function downloadFile(path, filename) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${readSession().accessToken}` },
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the backend running?");
  }
  if (!response.ok) throw new ApiError(response.status, "The file could not be downloaded.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
