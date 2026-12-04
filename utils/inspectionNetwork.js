import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import API_BASE_URL from "./config";

export const newRequestId = () =>
  `inspection-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
export const safeEndpoint = (url) => String(url).split("?")[0];
export function sanitizeLog(value) {
  if (Array.isArray(value)) return value.map(sanitizeLog);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        /token|authorization|password|secret|cookie|api[-_]?key|signature|credential|base64/i.test(
          key,
        )
          ? "[REDACTED]"
          : sanitizeLog(item),
      ]),
    );
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object")
        return JSON.stringify(sanitizeLog(parsed));
    } catch {}
    if (/^data:.*;base64,/i.test(value)) return "[BASE64 DATA REDACTED]";
  }
  return typeof value === "string"
    ? value
        .replace(/(https?:\/\/[^\s?"<>]+)\?[^\s"<>]*/g, "$1?[REDACTED]")
        .replace(/Bearer [A-Za-z0-9._~+\/=-]+/g, "Bearer [REDACTED]")
    : value;
}
export const diagnosticBody = (body) => {
  if (typeof body !== "string") return body;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
};
export const logFailure = (details) =>
  console.error("[inspection-network]", sanitizeLog(details));

export function networkError({
  status = 0,
  body = "",
  requestId,
  stage = "Request",
  cause,
}) {
  let detail = "",
    serviceError = false;
  try {
    const data = JSON.parse(body);
    detail = [].concat(data.message || []).join("; ");
    serviceError = [
      "AI_BILLING_LIMIT",
      "INTEGRATION_NOT_CONFIGURED",
      "INTEGRATION_RESPONSE_INVALID",
      "INTEGRATION_TIMEOUT",
      "INTEGRATION_AUTH_FAILED",
      "INTEGRATION_RATE_LIMIT",
      "INTEGRATION_UNAVAILABLE",
    ].includes(data.code);
  } catch {}
  const message =
    serviceError && detail
      ? detail
      : status === 401
        ? "Your session has expired. Please sign in again."
        : status === 403
          ? stage === "Photo upload"
            ? "Photo storage refused this upload. Please choose the photo again. If it persists, contact support."
            : "Inspections or photo access is unavailable for this account. Contact your manager."
          : status === 413
            ? "This photo is too large. Choose a smaller photo."
            : status === 415
              ? "This photo format is unsupported. Choose a JPEG or PNG photo."
              : status === 429
                ? "Too many requests. Wait a moment and try again."
                : status >= 500
                  ? `${stage} could not be completed by the server. Please try again.`
                  : status
                    ? `${stage} failed (${status}). ${detail || "Please try again."}`
                    : `${stage} could not reach the server${cause?.name === "AbortError" ? " before the timeout" : ""}. Check your connection and try again. Your inspection has been kept.`;
  return Object.assign(new Error(`${message} Reference: ${requestId}`), {
    status,
    body,
    requestId,
    cause,
  });
}

// Returns an unread Response, allowing existing JSON and binary callers to share diagnostics.
export async function inspectionFetch(url, options = {}) {
  const requestId = newRequestId();
  const { timeout = 60000, stage = "Inspection request", ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let status = 0,
    body = "",
    responseId = requestId;
  let requestHeaders = {};
  const responseHeaders = {};
  try {
    const token = await AsyncStorage.getItem("authToken");
    requestHeaders = {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
      "X-Request-ID": requestId,
    };
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: requestHeaders,
    });
    status = response.status;
    response.headers?.forEach?.((value, name) => { responseHeaders[name] = value; });
    responseId = response.headers.get("x-request-id") || requestId;
    if (!response.ok) {
      body = await response.text();
      throw networkError({
        status,
        body,
        requestId: responseId,
        stage,
      });
    }
    return response;
  } catch (cause) {
    logFailure({
      requestId: responseId,
      method: init.method || "GET",
      endpoint: safeEndpoint(url),
      status,
      request: { headers: requestHeaders, body: diagnosticBody(init.body) },
      responseBody: body,
      responseHeaders,
      error: cause.message,
    });
    if (cause.requestId) throw cause;
    throw networkError({
      status,
      body,
      requestId: responseId,
      stage,
      cause,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectionJson(path, options = {}) {
  const response = await inspectionFetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  return response.json();
}

export const inspectionAxios = axios.create({ timeout: 60000 });
inspectionAxios.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("authToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers["X-Request-ID"] = newRequestId();
  return config;
});
inspectionAxios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status || 0;
    const body =
      typeof error.response?.data === "string"
        ? error.response.data
        : JSON.stringify(error.response?.data || "");
    const requestId =
      error.response?.headers?.["x-request-id"] ||
      error.config?.headers?.["X-Request-ID"] ||
      newRequestId();
    logFailure({
      requestId,
      method: error.config?.method,
      endpoint: safeEndpoint(error.config?.url),
      status,
      request: {
        headers: error.config?.headers,
        body: diagnosticBody(error.config?.data),
      },
      responseBody: body,
      responseHeaders: error.response?.headers,
      error: error.message,
    });
    return Promise.reject(
      networkError({
        status,
        body,
        requestId,
        cause: error,
        stage: "Inspection request",
      }),
    );
  },
);

// Direct S3 requests do not pass through the API. Mirror their failure diagnostics to the server.
export async function reportPhotoFailure(details) {
  try {
    await inspectionJson("/inspections/photo-upload-failure", {
      method: "POST",
      timeout: 5000,
      body: JSON.stringify(sanitizeLog(details)),
    });
  } catch {
    /* Local diagnostics remain available when the API is offline too. */
  }
}
