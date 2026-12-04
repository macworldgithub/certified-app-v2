import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Modal,
  ActivityIndicator,
  Alert,
  Linking,
  AppState,
} from "react-native";
import tw from "tailwind-react-native-classnames";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useDispatch, useSelector } from "react-redux";
import { Camera, useCameraDevice } from "react-native-vision-camera";
import backArrowIcon from "../../assets/backarrow.png";
import { INSPECTION_FLOW } from "../../utils/InspectionFlowConfig";
import { REQUIRED_IMAGE_KEYS } from "../../utils/inspectionRequirements";
import { setImages, setInspectionData } from "../redux/slices/inspectionSlice";
import SafeAreaWrapper from "../components/SafeAreaWrapper";
import {
  CameraIcon,
  XMarkIcon,
  ChevronRightIcon,
} from "react-native-heroicons/outline";
import {
  pickInspectionPhotos,
  uploadInspectionPhoto,
} from "../../utils/inspectionMedia";
import SignedImage from "../components/SignedImage";
import { useIsFocused } from "@react-navigation/native";

export default function CaptureWithSilhouetteScreen({ navigation, route }) {
  const dispatch = useDispatch();
  const inspection = useSelector((state) => state.inspection);

  const stepIndex = route?.params?.stepIndex ?? 0;
  const step = INSPECTION_FLOW[stepIndex];
  const isRequired = REQUIRED_IMAGE_KEYS.includes(step.key);
  const isCompliancePlate = step.key === "compliancePlateImage";
  const isOdometer = step.key === "OdoImage";

  const isComplianceOrOdo = isCompliancePlate || isOdometer;

  const cameraRef = useRef(null);
  const device = useCameraDevice("back");

  const [hasPermission, setHasPermission] = useState(false);
  const focused = useIsFocused();
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [pendingPhoto, setPendingPhoto] = useState(null);
  const busy = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [damageModalVisible, setDamageModalVisible] = useState(false);
  const [lastUploadedKey, setLastUploadedKey] = useState(null);

  useEffect(() => {
    const requestPermissions = async () => {
      try {
        const permission = await Camera.requestCameraPermission();
        setHasPermission(
          permission === "authorized" || permission === "granted",
        );
      } catch (error) {
        setCameraError(error.message);
      }
    };
    requestPermissions();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active")
        setHasPermission(
          ["authorized", "granted"].includes(
            Camera.getCameraPermissionStatus(),
          ),
        );
    });
    return () => listener.remove();
  }, []);

  const saveOriginalToRedux = (partKey, uploadedKey) => {
    const updated = {
      ...(inspection.images || {}),
      [partKey]: {
        original: uploadedKey,
        damages: [],
      },
    };

    dispatch(setImages(updated));
    if (partKey === "OdoImage")
      dispatch(
        setInspectionData({ field: "odometerImage", value: uploadedKey }),
      );
  };

  const acquirePhoto = async (source) => {
    if (busy.current) return;
    busy.current = true;
    setUploading(true);
    try {
      let asset = pendingPhoto;
      if (source === "camera") {
        if (!cameraRef.current || !cameraReady)
          throw new Error(
            "Camera is not ready. Wait a moment or choose a photo from Gallery.",
          );
        const photo = await cameraRef.current.takePhoto({ flash: "off" });
        const uri = photo.path.startsWith("file://")
          ? photo.path
          : `file://${photo.path}`;
        asset = { uri }; // infer the actual encoding from the file extension
      } else if (source === "gallery") {
        [asset] = await pickInspectionPhotos("gallery");
        if (!asset) return;
      }
      if (!asset) return;
      setPendingPhoto(asset);
      const uploadedKey = await uploadInspectionPhoto(asset);
      saveOriginalToRedux(step.key, uploadedKey);
      setPendingPhoto(null);
      setLastUploadedKey(uploadedKey);
      setDamageModalVisible(true);
    } catch (err) {
      Alert.alert("Photo Failed", err.message);
    } finally {
      busy.current = false;
      setUploading(false);
    }
  };
  const capturePhoto = () => acquirePhoto("camera");
  const galleryButton = (
    <TouchableOpacity
      onPress={() => acquirePhoto("gallery")}
      disabled={uploading}
      style={tw`bg-green-700 py-3 px-5 rounded-xl mt-3`}
    >
      <Text style={tw`text-white text-center font-bold`}>
        Upload from Gallery / Choose Photo
      </Text>
    </TouchableOpacity>
  );
  const retryButton = pendingPhoto && (
    <TouchableOpacity
      onPress={() => acquirePhoto("retry")}
      disabled={uploading}
      style={tw`bg-gray-700 py-3 px-5 rounded-xl mt-3`}
    >
      <Text style={tw`text-white text-center font-bold`}>
        {uploading ? "Uploading..." : "Retry Photo Upload"}
      </Text>
    </TouchableOpacity>
  );

  const goNextCapture = () => {
    if (route.params?.returnToReview) {
      navigation.navigate("ReviewInspection");
      return;
    }
    const nextIndex = stepIndex + 1;

    if (nextIndex >= INSPECTION_FLOW.length) {
      Alert.alert(
        "Inspection Completed",
        "Photo steps reviewed. Missing required photos can be added from Review.",
      );
      navigation.navigate("InspectionWizardStepSix");
      return;
    }

    navigation.replace("CaptureWithSilhouette", { stepIndex: nextIndex });
  };

  const handleNoDamage = () => {
    setDamageModalVisible(false);
    setLastUploadedKey(null);
    goNextCapture();
  };

  const handleYesDamage = () => {
    setDamageModalVisible(false);

    navigation.replace("ImageReview", {
      partKey: step.key,
      title: step.title,
      stepIndex,
      returnToReview: route.params?.returnToReview,
    });
  };

  if (!device || !hasPermission || cameraError) {
    return (
      <SafeAreaWrapper>
        <View style={tw`flex-1 items-center justify-center bg-black px-6`}>
          <Text style={tw`text-white text-lg font-bold mb-3`}>
            {step.title} — {isRequired ? "Required" : "Optional"}
          </Text>
          <Text style={tw`text-gray-300 text-center mb-4`}>
            {cameraError ||
              (!hasPermission
                ? "Camera permission is required to capture photos."
                : "No camera is available on this device.")}
          </Text>
          <TouchableOpacity
            onPress={() => Linking.openSettings()}
            style={tw`p-3`}
          >
            <Text style={tw`text-white`}>Open Settings</Text>
          </TouchableOpacity>
          {galleryButton}
          {retryButton}
          <TouchableOpacity onPress={() => navigation.goBack()} style={tw`p-4`}>
            <Text style={tw`text-white`}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaWrapper>
    );
  }

  return (
    <SafeAreaWrapper>
      <View style={tw`flex-1 bg-black`}>
        {/* Header */}
        <View style={tw`flex-row items-center justify-between px-4 py-4 z-20`}>
          <TouchableOpacity
            onPress={() => {
              if (stepIndex > 0) {
                navigation.replace("CaptureWithSilhouette", {
                  stepIndex: stepIndex - 1,
                });
              } else {
                navigation.goBack();
              }
            }}
            style={tw`w-11 h-11 text-color items-center justify-center`}
          >
            {/* <Ionicons name="arrow-back" size={22} color="white" /> */}
            <Image
              source={backArrowIcon}
              style={{ width: 28, height: 28 }}
              resizeMode="contain"
              // tintColor="black"
            />
          </TouchableOpacity>

          <Text style={tw`text-white text-lg font-bold`}>{step.title}</Text>

          <View style={tw`w-10 h-10`} />
        </View>

        {/* Camera + Silhouette */}
        <View style={tw`flex-1 px-4 pb-4`}>
          <View style={tw`flex-1 rounded-3xl overflow-hidden bg-black`}>
            {/* CAMERA */}
            <Camera
              ref={cameraRef}
              style={tw`flex-1`}
              device={device}
              isActive={focused && !damageModalVisible}
              photo={true}
              onInitialized={() => setCameraReady(true)}
              onError={(error) => setCameraError(error.message)}
            />

            {/* SILHOUETTE OVERLAY */}
            <Image
              source={step.silhouette}
              style={tw`absolute inset-0 w-full h-full opacity-60`}
              resizeMode="contain"
            />

            {/* UPLOADING OVERLAY */}
            {uploading && (
              <View
                style={tw`absolute inset-0 bg-black bg-opacity-60 items-center justify-center`}
              >
                <ActivityIndicator size="large" color="#22c55e" />
                <Text style={tw`text-white mt-3 font-semibold`}>
                  Uploading...
                </Text>
              </View>
            )}
          </View>
          <Text style={tw`text-gray-300 text-center mt-4`}>
            Align the vehicle with the silhouette and capture a clear image.
          </Text>
        </View>

        {/* Bottom Capture & Skip Buttons */}
        <View style={tw`px-4 pb-6`}>
          {/* Capture Button */}
          <TouchableOpacity
            onPress={capturePhoto}
            disabled={uploading}
            style={tw.style(
              "bg-green-600 py-4 rounded-2xl flex-row items-center justify-center",
              uploading && "opacity-50",
            )}
          >
            <CameraIcon size={22} color="white" />
            <Text style={tw`text-white font-bold text-base ml-2`}>
              Capture Photo
            </Text>
          </TouchableOpacity>

          {galleryButton}
          {retryButton}
          <Text style={tw`text-white text-center mt-3`}>
            {isRequired ? "Required photo — add it before submitting." : "Optional photo — you can skip this step."}
          </Text>
          {inspection.images?.[step.key]?.original && (
            <SignedImage
              s3Key={inspection.images[step.key].original}
              style={tw`w-full h-20`}
            />
          )}
          {/* Skip Button */}
          <TouchableOpacity
            onPress={goNextCapture}
            disabled={uploading}
            style={tw`bg-gray-700 py-4 rounded-2xl flex-row items-center justify-center mt-3`}
          >
            <ChevronRightIcon size={18} color="#9ca3af" />
            <Text style={tw`text-white font-bold text-base ml-2`}>
              Add Later
            </Text>
          </TouchableOpacity>

          <Text style={tw`text-gray-400 text-center text-xs mt-4`}>
            Step {stepIndex + 1} of {INSPECTION_FLOW.length}
          </Text>
        </View>

        {/* Damage Modal */}
        <Modal visible={damageModalVisible} transparent animationType="fade">
          <View style={tw`flex-1 bg-black bg-opacity-70 justify-center px-5`}>
            <View style={tw`bg-white rounded-3xl p-6 shadow-2xl`}>
              {/* Header */}
              <View style={tw`flex-row justify-between items-center mb-3`}>
                <Text style={tw`text-lg font-bold text-gray-900`}>
                  Damage Check
                </Text>

                <TouchableOpacity onPress={() => setDamageModalVisible(false)}>
                  <XMarkIcon size={22} color="#6b7280" />
                </TouchableOpacity>
              </View>

              <Text style={tw`text-gray-600 mb-6 leading-5`}>
                {isComplianceOrOdo
                  ? "Image uploaded successfully."
                  : "Please confirm whether there is any visible damage in this photo."}
              </Text>

              {isComplianceOrOdo ? (
                <TouchableOpacity
                  onPress={() => {
                    setDamageModalVisible(false);
                    setLastUploadedKey(null);
                    goNextCapture();
                  }}
                  style={tw`bg-black py-4 rounded-2xl mb-3`}
                >
                  <Text style={tw`text-center font-bold text-white text-base`}>
                    Continue
                  </Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    onPress={handleNoDamage}
                    style={tw`bg-black py-4 rounded-2xl mb-3`}
                  >
                    <Text
                      style={tw`text-center font-bold text-white text-base`}
                    >
                      No Damage
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleYesDamage}
                    style={tw`bg-black py-4 rounded-2xl mb-3`}
                  >
                    <Text
                      style={tw`text-center font-bold text-white text-base`}
                    >
                      Yes, Damage Found
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {/* Retake */}
              <TouchableOpacity
                onPress={() => {
                  setDamageModalVisible(false);
                  setLastUploadedKey(null);
                }}
                style={tw`py-3`}
              >
                <Text style={tw`text-center text-gray-500 font-semibold`}>
                  Retake Photo
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaWrapper>
  );
}
