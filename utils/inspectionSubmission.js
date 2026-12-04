import {
  VEHICLE_IMAGE_KEYS,
  OPTIONAL_IMAGE_KEYS,
  inspectionPhotoIssues,
  imageKey,
  inspectionImages,
  normalizeWheelDiameter,
  isUploadedImage,
} from "./inspectionRequirements";
const text = (value) => String(value ?? "").trim();
const yes = (value) => value === true || value === "true" || value === "Yes";
export function toIsoDate(value) {
  const date = text(value);
  if (!date) return undefined;
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) return date.split("T")[0];
  const parts = date.split("/");
  if (parts.length === 3)
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  if (parts.length === 2) return `${parts[1]}-${parts[0].padStart(2, "0")}-01`;
  return undefined;
}
export function prepareImageAnalysis(image) {
  const damages = (Array.isArray(image?.damages) ? image.damages : []).map(
    (damage) => ({
      boundingBox: (damage.boundingBox || damage.bbox || [0, 0, 0, 0])
        .map(Number)
        .slice(0, 4),
      description: text(damage.description || damage.text),
      type: text(damage.type || "unknown"),
    }),
  );
  return {
    original: imageKey(image),
    ...(image?.analyzed ? { analyzed: image.analyzed } : {}),
    damages,
  };
}
export function buildSubmissionPayload(inspection, inspectorEmail) {
  if (!inspectorEmail)
    throw new Error("Please sign in again before submitting this inspection.");
  const issues = inspectionPhotoIssues(inspection);
  if (issues.length)
    throw new Error(issues.map((issue) => issue.message).join("\n"));
  const books = inspection.bookImages || [];
  const images = inspectionImages(inspection);
  // New inspections omit unattached photos; edits use null to clear saved photos.
  const emptyImage = inspection._id ? null : undefined;
  const payload = {
    vin: text(inspection.vin),
    make: text(inspection.make),
    carModel: text(inspection.model),
    year: text(inspection.year),
    engineNumber: text(
      inspection.engineNumber || `NOT_SET_${inspection.vin || "UNKNOWN"}`,
    ),
    mileAge: Number(inspection.odometer || inspection.mileAge) || 0,
    registrationPlate: text(inspection.registrationPlate),
    registrationExpiry: toIsoDate(inspection.registrationExpiry),
    buildDate: toIsoDate(inspection.buildDate),
    complianceDate: toIsoDate(inspection.complianceDate),
    inspectorEmail,
    ...Object.fromEntries(
      [...VEHICLE_IMAGE_KEYS, ...OPTIONAL_IMAGE_KEYS].map((key) => [
        key,
        isUploadedImage(images[key])
          ? prepareImageAnalysis(images[key])
          : emptyImage,
      ]),
    ),
    odometer:
      inspection.odometer !== "" && inspection.odometer != null
        ? Number(inspection.odometer)
        : undefined,
    odometerImage: imageKey(images.OdoImage),
    frontWheelDiameter: normalizeWheelDiameter(inspection.frontWheelDiameter),
    rearWheelDiameter: normalizeWheelDiameter(inspection.rearWheelDiameter),
    keysPresent: text(inspection.keysPresent || "1"),
    serviceBookPresent: yes(inspection.serviceBookPresent),
    bookImages: books.map(imageKey),
    serviceHistoryPresent: yes(inspection.serviceHistoryPresent),
    lastServiceDate: toIsoDate(inspection.lastServiceDate),
    odometerAtLastService: Number(inspection.odometerAtLastService) || 0,
    tyreConditionFrontLeft: text(
      inspection.frontLeftWheelCondition || inspection.tyreConditionFrontLeft,
    ),
    tyreConditionFrontRight: text(
      inspection.frontRightWheelCondition || inspection.tyreConditionFrontRight,
    ),
    tyreConditionRearRight: text(
      inspection.rearRightWheelCondition || inspection.tyreConditionRearRight,
    ),
    tyreConditionRearLeft: text(
      inspection.rearLeftWheelCondition || inspection.tyreConditionRearLeft,
    ),
    damagePresent: yes(inspection.damagePresent),
    roadTest: yes(inspection.roadTest),
    damages: (inspection.damages || []).map((damage) => ({
      ...(damage._id ? { _id: damage._id } : {}),
      damageImage: damage.key || damage.damageImage,
      damageDescription: text(damage.description || damage.damageDescription),
      damageSeverity: text(
        damage.severity || damage.damageSeverity || "minor",
      ).replace(/^./, (letter) => letter.toUpperCase()),
      repairRequired: yes(damage.repairRequired) ? "Yes" : "No",
    })),
  };
  for (const field of [
    "fuelType",
    "driveTrain",
    "transmission",
    "bodyType",
    "color",
    "serviceCenterName",
    "serviceRecordDocumentKey",
    "roadTestComments",
    "generalComments",
  ])
    payload[field] = text(inspection[field]);
  return payload;
}
