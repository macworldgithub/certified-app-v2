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
export const IMAGE_LABELS = {
  frontImage: "Front Image",
  LHFImage: "LHF Image",
  leftImage: "Left Side Image",
  LHRImage: "LHR Image",
  rearImage: "Rear Bumper Image",
  RHRImage: "RHR Image",
  rightImage: "Right Side Image",
  RHFImage: "RHF Image",
  RoofImage: "Roof Image",
  UnderbonnetImage: "Bonnet Image",
  InsideBonnetImage: "Inside Bonnet Image",
  DriversSeatImage: "Driver's Seat Image",
  FrontPassengerSeatImage: "Front Passenger Seat Image",
  RearSeatImage: "Rear Seat Image",
  compliancePlateImage: "Compliance Plate Image",
  OdoImage: "Odometer Image",
  InfotainmentImage: "Infotainment Image",
  KeysImage: "Keys Image",
  engineImage: "Extra Engine Photo",
  plateImage: "Extra Number Plate Photo",
  interiorFrontImage: "Extra Front Interior Photo",
  interiorBackImage: "Extra Rear Interior Photo",
};
export const OPTIONAL_IMAGE_KEYS = [
  "engineImage",
  "plateImage",
  "interiorFrontImage",
  "interiorBackImage",
];
export const PHOTO_REQUIREMENTS_TEXT =
  "Required: all 18 vehicle photos below. Optional: service-book and extra vehicle photos. Additional damage entries are optional, but each entry needs an uploaded photo and a description. AI analysis is optional.";
export const imageKey = (value) => {
  const key = typeof value === "string" ? value : value?.original || value?.key;
  return typeof key === "string" ? key.trim() : "";
};
export const isUploadedImage = (value) =>
  !!imageKey(value) &&
  !/^(file:|content:|ph:|data:|blob:|assets-library:|filesystem:|\/|\[object)/i.test(
    imageKey(value),
  );
export function inspectionImages(inspection) {
  return {
    ...inspection.images,
    interiorFrontImage:
      inspection.images?.interiorFrontImage || inspection.images?.InteriorFront,
    interiorBackImage:
      inspection.images?.interiorBackImage || inspection.images?.InteriorBack,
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

export function inspectionPhotoIssues(inspection) {
  const issues = missingInspectionImages(inspection).map((field) => ({
    field,
    message: `${IMAGE_LABELS[field]} is required.`,
  }));
  const images = inspectionImages(inspection);
  for (const field of OPTIONAL_IMAGE_KEYS) {
    if (images[field] != null && !isUploadedImage(images[field]))
      issues.push({
        field,
        message: `${IMAGE_LABELS[field]} has not been uploaded. Replace or remove it.`,
      });
  }
  if (!Array.isArray(inspection.bookImages || []))
    issues.push({
      field: "bookImages",
      message: "Service-book photos must be uploaded photos.",
    });
  else
    (inspection.bookImages || []).forEach((image, index) => {
      if (!isUploadedImage(image))
        issues.push({
          field: "bookImages",
          index,
          message: `Service-book photo ${index + 1} has not been uploaded. Replace or remove it.`,
        });
    });
  if (!Array.isArray(inspection.damages || []))
    issues.push({
      field: "damages",
      message: "Damage entries must contain uploaded photos and descriptions.",
    });
  else
    (inspection.damages || []).forEach((damage, index) => {
      if (
        !isUploadedImage(damage?.key || damage?.damageImage) ||
        !String(damage?.description || damage?.damageDescription || "").trim()
      )
        issues.push({
          field: "damages",
          index,
          message: `Damage entry ${index + 1} needs an uploaded photo and a description. Complete or remove it.`,
        });
    });
  return issues;
}

export function normalizeWheelDiameter(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const text = String(value).trim();
  return /^\d+$/.test(text) ? `${text} Inch` : text;
}
