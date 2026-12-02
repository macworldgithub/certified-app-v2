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
} from "../redux/slices/inspectionSlice";
import API_BASE_URL from "../../utils/config";
import SignedImage from "../components/SignedImage";
import { inspectionFetch, newRequestId } from "../../utils/inspectionNetwork";
import { INSPECTION_FLOW } from "../../utils/InspectionFlowConfig";
import {
  inspectionImages,
  isUploadedImage,
  missingInspectionImages,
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
  const missingImages = missingInspectionImages(inspection);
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
    if (missingImages.length) {
      Alert.alert(
        "Required Photos Missing",
        "Add all required vehicle photos below before submitting.",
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
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKey,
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
    label: step.title,
    index,
  }));
  const uploadedCount = IMAGE_FIELDS.filter((img) =>
    isUploadedImage(images[img.key]),
  ).length;

  const renderImageCard = (label, imageObj, stepIndex) => {
    const s3Key =
      typeof imageObj === "string"
        ? imageObj
        : imageObj?.analyzedUrl || imageObj?.original || null;

    return (
      <View
        key={INSPECTION_FLOW[stepIndex].key}
        style={tw`w-full mb-4 bg-gray-50 border border-gray-200 rounded-xl overflow-hidden`}
      >
        <View
          style={tw`px-3 py-2 bg-white border-b border-gray-200 flex-row justify-between items-center`}
        >
          <Text style={tw`text-gray-800 font-semibold text-sm`}>
            {label} (Required)
          </Text>

          <View
            style={tw.style(
              "px-2 py-1 rounded-full",
              s3Key ? "bg-green-100" : "bg-red-100",
            )}
          >
            <Text
              style={tw.style(
                "text-xs font-semibold",
                s3Key ? "text-green-700" : "text-red-700",
              )}
            >
              {s3Key ? "Uploaded" : "Missing"}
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
      </View>
    );
  };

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
              {damagePresent === "Yes" && damages?.length > 0 && (
                <View style={tw`mt-2`}>
                  <Text style={tw`text-gray-600 font-medium`}>Damages:</Text>
                  {damages.map((d, i) => (
                    <Text key={i} style={tw`text-gray-800 mt-1`}>
                      • {d.damageDescription} ({d.damageSeverity})
                    </Text>
                  ))}
                </View>
              )}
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
                  Required vehicle photos (service-book photos are optional):
                  Uploaded Images: {uploadedCount} / {IMAGE_FIELDS.length}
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
        </ScrollView>

        {/* SUBMIT BUTTON */}
        <View
          style={tw`absolute bottom-0 left-0 right-0 px-4 pb-6 bg-white pt-4 border-t border-gray-200`}
        >
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={
              submitting || missingImages.length > 0 || editingField !== null
            }
            style={tw`bg-green-700 py-4 rounded-xl items-center shadow-lg`}
          >
            <Text style={tw`text-white text-lg font-semibold`}>
              {submitting
                ? "Submitting..."
                : missingImages.length
                  ? `Add ${missingImages.length} required photo(s)`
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
