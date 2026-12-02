import ReactNativeBlobUtil from "react-native-blob-util";
import { PermissionsAndroid, Platform } from "react-native";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
import {
  inspectionJson,
  newRequestId,
  logFailure,
  networkError,
  safeEndpoint,
  reportPhotoFailure,
} from "./inspectionNetwork";

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];

export async function pickInspectionPhotos(source, selectionLimit = 1) {
  if (source === "camera" && Platform.OS === "android") {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED)
      throw new Error(
        "Camera permission is denied. Enable Camera in Settings or choose a photo from Gallery.",
      );
  }
  const options = {
    mediaType: "photo",
    quality: 0.8,
    maxWidth: 2560,
    maxHeight: 2560,
    includeBase64: false,
    selectionLimit,
    assetRepresentationMode: "compatible",
  };
  const result = await (source === "camera"
    ? launchCamera(options)
    : launchImageLibrary(options));
  if (result.didCancel) return [];
  if (result.errorCode) {
    logFailure({
      stage: "photo-picker",
      source,
      code: result.errorCode,
      error: result.errorMessage,
    });
    throw new Error(
      result.errorCode === "permission"
        ? "Photo access was denied. Allow access in Settings or choose another source."
        : `Unable to open ${source}: ${result.errorMessage || result.errorCode}`,
    );
  }
  if (!result.assets?.length || result.assets.some((asset) => !asset.uri))
    throw new Error(
      "No readable photo was returned. Please choose the photo again.",
    );
  return result.assets;
}

export function photoType(asset) {
  const extension = String(asset.uri || "")
    .split("?")[0]
    .split(".")
    .pop()
    .toLowerCase();
  const type =
    asset.type ||
    {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      heic: "image/heic",
      heif: "image/heif",
    }[extension];
  if (!PHOTO_TYPES.includes(type))
    throw new Error(
      "Choose a JPEG, PNG, WebP or HEIC photo. The photo format could not be verified.",
    );
  return type;
}

// Stream native file bytes. No fetch(file://), base64 expansion, or multipart boundary is involved.
export async function uploadInspectionPhoto(asset) {
  if (!asset?.uri || !/^(file:\/\/|content:\/\/|\/)/.test(asset.uri))
    throw new Error("The photo file is unavailable. Please choose it again.");
  const fileType = photoType(asset);
  const path = asset.uri.startsWith("file://")
    ? decodeURIComponent(asset.uri.slice(7))
    : asset.uri;
  let fileSize = asset.fileSize;
  try {
    fileSize = Number((await ReactNativeBlobUtil.fs.stat(path)).size);
  } catch (error) {
    // Android document providers may not expose stat; picker size is acceptable.
    if (!fileSize)
      throw new Error(
        "The photo could not be read. Please choose it again from Gallery.",
      );
  }
  if (!fileSize)
    throw new Error("The photo is empty. Please take or choose another photo.");
  if (fileSize > MAX_PHOTO_BYTES)
    throw new Error("This photo exceeds 20 MB. Please choose a smaller photo.");
  const { url, key } = await inspectionJson("/inspections/presigned", {
    method: "POST",
    body: JSON.stringify({ fileType, fileSize }),
  });
  if (!url?.startsWith("https://") || !key)
    throw new Error("The server returned an invalid photo upload address.");
  const requestId = newRequestId();
  for (let attempt = 1; attempt <= 3; attempt++) {
    let status = 0,
      body = "",
      storageRequestId;
    try {
      const response = await ReactNativeBlobUtil.config({
        timeout: 120000,
      }).fetch(
        "PUT",
        url,
        { "Content-Type": fileType },
        ReactNativeBlobUtil.wrap(path),
      );
      status = response.info().status;
      storageRequestId = response.info().headers?.["x-amz-request-id"];
      if (status >= 200 && status < 300) return key;
      body = await response.text();
      throw networkError({ status, body, requestId, stage: "Photo upload" });
    } catch (cause) {
      const details = {
        requestId,
        storageRequestId,
        stage: "photo-upload",
        method: "PUT",
        endpoint: safeEndpoint(url),
        status,
        responseBody: body,
        fileType,
        fileSize,
        attempt,
        error: cause.message,
      };
      logFailure(details);
      await reportPhotoFailure(details);
      // A PUT to the same key is idempotent. Never retry validation/auth failures.
      if (
        attempt === 3 ||
        (status && status !== 408 && status !== 429 && status < 500)
      ) {
        throw cause.requestId
          ? cause
          : networkError({ requestId, stage: "Photo upload", cause });
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}
