// Keep these keys aligned with the backend inspection requirements.
export const WHEEL_DIAMETER_OPTIONS = Array.from(
  { length: 12 },
  (_, index) => `${index + 13} Inch`,
);
export const REQUIRED_IMAGE_KEYS = [
  "frontImage",
  "LHFImage",
  "leftImage",
  "LHRImage",
  "rearImage",
  "RHRImage",
  "rightImage",
  "RHFImage",
  "RoofImage",
  "UnderbonnetImage",
  "InsideBonnetImage",
  "DriversSeatImage",
  "FrontPassengerSeatImage",
  "RearSeatImage",
  "compliancePlateImage",
  "OdoImage",
  "InfotainmentImage",
  "KeysImage",
];
export const imageKey = (value) =>
  typeof value === "string"
    ? value.trim()
    : String(value?.original || value?.key || "").trim();
export const isUploadedImage = (value) =>
  !!imageKey(value) &&
  !/^(file:|content:|ph:|\/|\[object)/i.test(imageKey(value));
export function inspectionImages(inspection) {
  return {
    ...inspection.images,
    OdoImage: isUploadedImage(inspection.images?.OdoImage)
      ? inspection.images.OdoImage
      : inspection.odometerImage,
    compliancePlateImage: isUploadedImage(
      inspection.images?.compliancePlateImage,
    )
      ? inspection.images.compliancePlateImage
      : inspection.images?.VINPlate,
  };
}
export const missingInspectionImages = (inspection) => {
  const images = inspectionImages(inspection);
  return REQUIRED_IMAGE_KEYS.filter((key) => !isUploadedImage(images[key]));
};

export function normalizeWheelDiameter(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const text = String(value).trim();
  return /^\d+$/.test(text) ? `${text} Inch` : text;
}
