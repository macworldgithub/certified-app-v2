import React, { useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  TextInput,
} from "react-native";
import tw from "tailwind-react-native-classnames";
import { useSelector, useDispatch } from "react-redux";
import AppIcon from "../components/AppIcon";
import SafeAreaWrapper from "../components/SafeAreaWrapper";

import {
  resetInspection,
  setInspectionData,
  setImages,
} from "../redux/slices/inspectionSlice";
import API_BASE_URL from "../../utils/config";
import SignedImage from "../components/SignedImage";
import { inspectionFetch, newRequestId } from "../../utils/inspectionNetwork";
import { INSPECTION_FLOW } from "../../utils/InspectionFlowConfig";
import {
  IMAGE_LABELS,
  OPTIONAL_IMAGE_KEYS,
  PHOTO_REQUIREMENTS_TEXT,
  imageKey,
  inspectionPhotoIssues,
  inspectionImages,
  isUploadedImage,
} from "../../utils/inspectionRequirements";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { buildSubmissionPayload } from "../../utils/inspectionSubmission";

export default function ReviewInspection({ navigation }) {
  const dispatch = useDispatch();
  const [editingField, setEditingField] = useState(null);
  const inspection = useSelector((state) => state.inspection);
  const images = inspectionImages(inspection);
  const user = useSelector((state) => state.auth.user);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [tempValues, setTempValues] = useState({});
  const photoIssues = inspectionPhotoIssues(inspection);
  const {
    _id,
    vin,
    make,
    model,
    year,
    mileAge,
    registrationPlate,
    registrationExpiry,
    buildDate,
    complianceDate,
    odometer,
    fuelType,
    driveTrain,
    transmission,
    bodyType,
    color,
    frontWheelDiameter,
    rearWheelDiameter,
    keysPresent,
    serviceBookPresent,
    serviceHistoryPresent,
    tyreConditionFrontLeft,
    tyreConditionFrontRight,
    tyreConditionRearRight,
    tyreConditionRearLeft,
    frontLeftWheelCondition,
    frontRightWheelCondition,
    rearLeftWheelCondition,
    rearRightWheelCondition,
    damagePresent,
    damages,
    roadTest,
    roadTestComments,
    generalComments,
  } = inspection;

  const handleSubmit = async () => {
    if (submitLock.current) return;
    if (photoIssues.length) {
      Alert.alert(
        "Photo Requirements",
        photoIssues.map((issue) => issue.message).join("\n"),
      );
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    try {
      const storedUser = JSON.parse(
        (await AsyncStorage.getItem("userData")) || "null",
      );
      const inspectorEmail = user?.email || storedUser?.email;
      const payload = buildSubmissionPayload(inspection, inspectorEmail);

      const isEdit = !!_id;
      const apiUrl = isEdit
        ? `${API_BASE_URL}/inspections/${_id}`
        : `${API_BASE_URL}/inspections`;
      const apiMethod = isEdit ? "PUT" : "POST";

      // Persist the payload and stable key before sending; an uncertain result can be safely retried.
      const draftKey = `inspection-submission:${inspectorEmail}:${inspection._id || inspection.vin}`;
      const previous = JSON.parse(
        (await AsyncStorage.getItem(draftKey)) || "null",
      );
      const serialized = JSON.stringify(payload);
      const idempotencyKey =
        previous?.serialized === serialized
          ? previous.idempotencyKey
          : newRequestId();
      await AsyncStorage.setItem(
        draftKey,
        JSON.stringify({ serialized, idempotencyKey }),
      );
      const response = await inspectionFetch(apiUrl, {
        method: apiMethod,
        stage: "Inspection submission",
        timeout: 60000,
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKey,
          "X-Inspection-Submission": "true",
        },
        body: serialized,
      });

      await response.json();
      await AsyncStorage.removeItem(draftKey);

      Alert.alert("Success", "Inspection submitted successfully!");

      dispatch(resetInspection());

      navigation.reset({
        index: 0,
        routes: [{ name: "MainTabs", params: { screen: "InspectionList" } }],
      });
    } catch (err) {
      console.error("Submission error:", err);
      Alert.alert(
        "Submission Failed",
        err.message ||
          "Please check your connection and try again. Your inspection has been kept.",
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const renderSection = (title, children) => (
    <View style={tw`mb-6 bg-white border border-gray-200 rounded-xl p-4`}>
      <Text style={tw`text-gray-500 text-sm font-medium mb-3 uppercase`}>
        {title}
      </Text>
      {children}
    </View>
  );

  // Editable text field — dispatches to Redux on change
  const renderEditField = (label, field, value, keyboardType = "default") => {
    const isEditing = editingField === field;
    const tempValue = tempValues[field] ?? String(value ?? "");
    const setTempValue = (next) =>
      setTempValues((values) => ({ ...values, [field]: next }));

    return (
      <View style={tw`py-2 border-b border-gray-100`}>
        <View style={tw`flex-row justify-between items-center mb-1`}>
          <Text style={tw`text-gray-400 text-xs`}>{label}</Text>

          <View style={tw`flex-row items-center`}>
            {!isEditing ? (
              <TouchableOpacity onPress={() => setEditingField(field)}>
                <AppIcon name="edit" size={16} color="#6B7280" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  dispatch(setInspectionData({ field, value: tempValue }));
                  setEditingField(null);
                }}
                style={tw`ml-2`}
              >
                <AppIcon name="check" size={18} color="#059669" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <TextInput
          value={String((isEditing ? tempValue : value) ?? "")}
          editable={isEditing}
          onChangeText={(text) => setTempValue(text)}
          keyboardType={keyboardType}
          placeholder={`Enter ${label}`}
          placeholderTextColor="#9CA3AF"
          style={tw.style(
            "text-base py-1",
            isEditing ? "text-gray-800 font-medium" : "text-gray-500",
          )}
        />
      </View>
    );
  };

  // Toggle field — shows option buttons (e.g. Pass/Fail, Yes/No)
  const renderToggleField = (
    label,
    field,
    value,
    options = ["Pass", "Fail"],
  ) => {
    const isEditing = editingField === field;
    const tempValue = tempValues[field] ?? value;
    const setTempValue = (next) =>
      setTempValues((values) => ({ ...values, [field]: next }));

    return (
      <View style={tw`py-2.5 border-b border-gray-100`}>
        <View style={tw`flex-row justify-between items-center mb-2`}>
          <Text style={tw`text-gray-400 text-xs`}>{label}</Text>

          <View style={tw`flex-row items-center`}>
            {!isEditing ? (
              <TouchableOpacity onPress={() => setEditingField(field)}>
                <AppIcon name="edit" size={16} color="#6B7280" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  dispatch(setInspectionData({ field, value: tempValue }));
                  setEditingField(null);
                }}
                style={tw`ml-2`}
              >
                <AppIcon name="check" size={18} color="#059669" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={tw`flex-row flex-wrap`}>
          {options.map((opt) => (
            <TouchableOpacity
              key={opt}
              disabled={!isEditing}
              onPress={() => setTempValue(opt)}
              style={tw.style(
                "mr-2 px-4 py-1.5 rounded-full border",
                tempValue === opt
                  ? "bg-green-700 border-green-700"
                  : "bg-white border-gray-300",
                !isEditing && "opacity-50",
              )}
            >
              <Text
                style={tw.style(
                  "text-sm font-medium",
                  tempValue === opt ? "text-white" : "text-gray-600",
                )}
              >
                {opt}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const IMAGE_FIELDS = INSPECTION_FLOW.map((step, index) => ({
    key: step.key,
    label: IMAGE_LABELS[step.key] || step.title,
    index,
  }));
  const uploadedCount = IMAGE_FIELDS.filter((img) =>
    isUploadedImage(images[img.key]),
  ).length;

  const renderImageCard = (label, imageObj, stepIndex) => {
    const s3Key = isUploadedImage(imageObj) ? imageKey(imageObj) : null;

    return (
      <View
        key={INSPECTION_FLOW[stepIndex].key}
        style={tw`w-full mb-4 bg-gray-50 border border-gray-200 rounded-xl overflow-hidden`}
      >
        <View
          style={tw`px-3 py-2 bg-white border-b border-gray-200 flex-row justify-between items-center`}
        >
          <Text style={tw`text-gray-800 font-semibold text-sm`}>
            {label} (Optional)
          </Text>

          <View
            style={tw.style(
              "px-2 py-1 rounded-full",
              s3Key ? "bg-green-100" : "bg-gray-100",
            )}
          >
            <Text
              style={tw.style(
                "text-xs font-semibold",
                s3Key ? "text-green-700" : "text-gray-600",
              )}
            >
              {s3Key ? "Uploaded" : "Not added"}
            </Text>
          </View>
        </View>

        {s3Key ? (
          <SignedImage
            s3Key={s3Key}
            style={tw`w-full h-44 mt-0 rounded-none`}
            resizeMode="cover"
          />
        ) : (
          <View style={tw`w-full h-44 bg-gray-100 items-center justify-center`}>
            <Text style={tw`text-gray-400 font-medium`}>No Image Uploaded</Text>
          </View>
        )}
        <TouchableOpacity
          onPress={() =>
            navigation.navigate("CaptureWithSilhouette", {
              stepIndex,
              returnToReview: true,
            })
          }
          style={tw`p-3`}
        >
          <Text style={tw`text-green-800 text-center font-semibold`}>
            {s3Key ? "Replace Photo" : "Add Photo — Camera or Gallery"}
          </Text>
        </TouchableOpacity>
        {imageObj != null && (
          <TouchableOpacity
            accessibilityLabel={`Remove ${label}`}
            onPress={() => {
              const key = INSPECTION_FLOW[stepIndex].key;
              const updated = { ...inspection.images, [key]: null };
              if (key === "compliancePlateImage") updated.VINPlate = null;
              if (key === "OdoImage")
                dispatch(
                  setInspectionData({ field: "odometerImage", value: null }),
                );
              dispatch(setImages(updated));
            }}
            style={tw`p-3`}
          >
            <Text style={tw`text-red-700 text-center`}>Remove photo</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderOptionalPhoto = (label, value, key, onRemove) => (
    <View key={key} style={tw`mb-4 border border-gray-200 rounded-xl p-3`}>
      <Text style={tw`text-gray-800 font-semibold mb-2`}>
        {label} (Optional)
      </Text>
      {isUploadedImage(value) ? (
        <SignedImage s3Key={imageKey(value)} style={tw`w-full h-32`} />
      ) : (
        <Text style={tw`text-red-700`}>
          Photo not uploaded. Replace or remove it before submitting.
        </Text>
      )}
      <TouchableOpacity onPress={onRemove} style={tw`py-3`}>
        <Text style={tw`text-red-700`}>Remove optional photo</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaWrapper>
      <SafeAreaView style={tw`flex-1 bg-gray-50`}>
        {/* Header */}
        <View
          style={tw`flex-row items-center px-4 pt-4 pb-3 bg-white border-b border-gray-200`}
        >
          <TouchableOpacity onPress={() => navigation.goBack()} style={tw`p-2`}>
            <AppIcon name="arrow-left" size={24} color="#065f46" />
          </TouchableOpacity>
          <Text style={tw`text-lg font-bold text-green-800 ml-2`}>
            Review Inspection
          </Text>
        </View>

        <ScrollView
          style={tw`flex-1`}
          contentContainerStyle={tw`pb-36 px-4`}
          showsVerticalScrollIndicator={false}
        >
          {renderSection(
            "Photo Requirements",
            <>
              <Text style={tw`text-gray-800 mb-2`}>
                {PHOTO_REQUIREMENTS_TEXT}
              </Text>
              <Text style={tw`text-gray-700`}>
                Optional vehicle photos uploaded: {uploadedCount} /{" "}
                {IMAGE_FIELDS.length}
              </Text>
              {photoIssues.map((issue, index) => (
                <Text
                  key={`${issue.field}-${index}`}
                  style={tw`text-red-700 mt-2`}
                >
                  {issue.message}
                </Text>
              ))}
            </>,
          )}
          {/* VEHICLE INFO */}
          {renderSection(
            "Vehicle Information",
            <>
              {renderEditField("VIN", "vin", vin)}
              {renderEditField("Make", "make", make)}
              {renderEditField("Model", "model", model)}
              {renderEditField("Year", "year", year)}
              {renderEditField(
                "Registration Plate",
                "registrationPlate",
                registrationPlate,
              )}
              {renderEditField(
                "Registration Expiry",
                "registrationExpiry",
                registrationExpiry,
              )}
              {renderEditField("Build Date", "buildDate", buildDate)}
              {renderEditField(
                "Compliance Date",
                "complianceDate",
                complianceDate,
              )}
            </>,
          )}

          {/* BASIC DETAILS */}
          {renderSection(
            "Basic Details",
            <>
              {renderEditField(
                "Odometer Reading",
                "mileAge",
                odometer || mileAge,
                "numeric",
              )}
              {renderToggleField("Fuel Type", "fuelType", fuelType, [
                "Petrol",
                "Diesel",
                "Electric",
                "Hybrid",
              ])}
              {renderToggleField("Drive Train", "driveTrain", driveTrain, [
                "FWD",
                "RWD",
                "AWD",
                "4WD",
              ])}
              {renderToggleField("Transmission", "transmission", transmission, [
                "Automatic",
                "Manual",
              ])}
              {renderEditField("Body Type", "bodyType", bodyType)}
              {renderEditField("Color", "color", color)}
            </>,
          )}

          {/* WHEELS & KEYS */}
          {renderSection(
            "Wheels & Keys",
            <>
              {renderEditField(
                "Front Wheel Diameter",
                "frontWheelDiameter",
                frontWheelDiameter,
              )}
              {renderEditField(
                "Rear Wheel Diameter",
                "rearWheelDiameter",
                rearWheelDiameter,
              )}
              {renderToggleField("Keys Present", "keysPresent", keysPresent, [
                "1",
                "2",
                "3",
              ])}
            </>,
          )}

          {/* TYRE CONDITION */}
          {/* {renderSection(
            "Tyre Condition",
            <>
              {renderToggleField(
                "Front Left",
                "tyreConditionFrontLeft",
                tyreConditionFrontLeft,
              )}
              {renderToggleField(
                "Front Right",
                "tyreConditionFrontRight",
                tyreConditionFrontRight,
              )}
              {renderToggleField(
                "Rear Right",
                "tyreConditionRearRight",
                tyreConditionRearRight,
              )}
              {renderToggleField(
                "Rear Left",
                "tyreConditionRearLeft",
                tyreConditionRearLeft,
              )}
            </>,
          )} */}

          {/* WHEEL CONDITION */}
          {renderSection(
            "Wheel Condition",
            <>
              {renderToggleField(
                "Front Left",
                "frontLeftWheelCondition",
                frontLeftWheelCondition,
              )}
              {renderToggleField(
                "Front Right",
                "frontRightWheelCondition",
                frontRightWheelCondition,
              )}
              {renderToggleField(
                "Rear Right",
                "rearRightWheelCondition",
                rearRightWheelCondition,
              )}
              {renderToggleField(
                "Rear Left",
                "rearLeftWheelCondition",
                rearLeftWheelCondition,
              )}
            </>,
          )}

          {/* SERVICE DOCUMENTS */}
          {renderSection(
            "Service Documents",
            <>
              {renderToggleField(
                "Service Book Present",
                "serviceBookPresent",
                serviceBookPresent,
                ["Yes", "No"],
              )}
              {renderToggleField(
                "Service History Present",
                "serviceHistoryPresent",
                serviceHistoryPresent,
                ["Yes", "No"],
              )}
              <Text style={tw`text-gray-600 mt-3`}>
                Service-book photos are optional. Leaving this section empty
                does not block submission.
              </Text>
              {(inspection.bookImages || []).map((image, index) =>
                renderOptionalPhoto(
                  `Service-book photo ${index + 1}`,
                  image,
                  `book-${index}`,
                  () =>
                    dispatch(
                      setInspectionData({
                        field: "bookImages",
                        value: inspection.bookImages.filter(
                          (_, itemIndex) => itemIndex !== index,
                        ),
                      }),
                    ),
                ),
              )}
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate("InspectionWizardStepFour", {
                    returnToReview: true,
                  })
                }
                style={tw`py-3`}
              >
                <Text style={tw`text-green-800`}>
                  Add or replace service-book photos — Camera or Gallery
                </Text>
              </TouchableOpacity>
            </>,
          )}

          {/* DAMAGE & ROAD TEST */}
          {renderSection(
            "Damage & Road Test",
            <>
              {renderToggleField(
                "Damage Present",
                "damagePresent",
                damagePresent,
                ["Yes", "No"],
              )}
              {damages?.length > 0 && (
                <View style={tw`mt-2`}>
                  <Text style={tw`text-gray-600 font-medium`}>Damages:</Text>
                  <Text style={tw`text-gray-600 mb-2`}>
                    Each damage entry requires an uploaded photo and a
                    description.
                  </Text>
                  {damages.map((d, i) => (
                    <View key={d._id || i} style={tw`mb-3`}>
                      <Text style={tw`text-gray-800 mt-1`}>
                        {d.description ||
                          d.damageDescription ||
                          "Description required"}{" "}
                        ({d.severity || d.damageSeverity || "minor"})
                      </Text>
                      {isUploadedImage(d.key || d.damageImage) ? (
                        <SignedImage
                          s3Key={imageKey(d.key || d.damageImage)}
                          style={tw`w-full h-32`}
                        />
                      ) : (
                        <Text style={tw`text-red-700`}>
                          Damage photo required
                        </Text>
                      )}
                      <TouchableOpacity
                        onPress={() =>
                          dispatch(
                            setInspectionData({
                              field: "damages",
                              value: damages.filter((_, index) => index !== i),
                            }),
                          )
                        }
                        style={tw`py-2`}
                      >
                        <Text style={tw`text-red-700`}>
                          Remove damage entry
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
              <Text style={tw`text-gray-600 mt-3`}>
                Extra damage entries are optional. If you add an entry, complete
                its photo and description.
              </Text>
              <TouchableOpacity
                onPress={() => navigation.navigate("InspectionWizardStepSix")}
                style={tw`py-3`}
              >
                <Text style={tw`text-green-800`}>
                  Add or edit damage photos — Camera or Gallery
                </Text>
              </TouchableOpacity>
              {renderToggleField("Road Test", "roadTest", roadTest, [
                "Yes",
                "No",
              ])}
              {roadTest === "Yes" &&
                renderEditField(
                  "Road Test Comments",
                  "roadTestComments",
                  roadTestComments,
                )}
            </>,
          )}

          {/* GENERAL COMMENTS */}
          {renderSection(
            "General Comments",
            renderEditField("Comments", "generalComments", generalComments),
          )}

          {/* IMAGES REVIEW */}
          {renderSection(
            "Images",
            <>
              <View style={tw`mb-3`}>
                <Text style={tw`text-gray-700 font-semibold`}>
                  Optional vehicle photos: {uploadedCount} /{" "}
                  {IMAGE_FIELDS.length} uploaded
                </Text>
              </View>

              {IMAGE_FIELDS.map((img) => {
                let imageObj = images?.[img.key];
                if (!imageObj && img.key === "OdoImage") {
                  imageObj = inspection?.odometerImage;
                }
                if (!imageObj && img.key === "compliancePlateImage") {
                  imageObj = images?.VINPlate;
                }
                return renderImageCard(img.label, imageObj, img.index);
              })}
            </>,
          )}
          {renderSection(
            "Extra Vehicle Photos (Optional)",
            <>
              <Text style={tw`text-gray-600 mb-3`}>
                Extra engine, number plate and interior photos are optional.
              </Text>
              {OPTIONAL_IMAGE_KEYS.filter((key) => images[key] != null).map(
                (key) =>
                  renderOptionalPhoto(
                    IMAGE_LABELS[key],
                    images[key],
                    key,
                    () => {
                      const updated = { ...inspection.images, [key]: null };
                      if (key === "interiorFrontImage")
                        updated.InteriorFront = null;
                      if (key === "interiorBackImage")
                        updated.InteriorBack = null;
                      dispatch(setImages(updated));
                    },
                  ),
              )}
            </>,
          )}
        </ScrollView>

        {/* SUBMIT BUTTON */}
        <View
          style={tw`absolute bottom-0 left-0 right-0 px-4 pb-6 bg-white pt-4 border-t border-gray-200`}
        >
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={
              submitting || photoIssues.length > 0 || editingField !== null
            }
            style={tw`bg-green-700 py-4 rounded-xl items-center shadow-lg`}
          >
            <Text style={tw`text-white text-lg font-semibold`}>
              {submitting
                ? "Submitting..."
                : photoIssues.length
                  ? "Fix attached photos before submitting"
                  : inspection._id
                    ? "Save Changes"
                    : "Submit For Approval"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaWrapper>
  );
}
