import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  Image,
  ActivityIndicator,
  Alert,
} from "react-native";
import tw from "tailwind-react-native-classnames";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useDispatch, useSelector } from "react-redux";
import { setInspectionData } from "../redux/slices/inspectionSlice";
import AppIcon from "../components/AppIcon";
import SafeAreaWrapper from "../components/SafeAreaWrapper";
import { signUrl } from "../../utils/inspectionFunctions";
import { pickInspectionPhotos, uploadInspectionPhoto } from "../../utils/inspectionMedia";
import { setImages } from "../redux/slices/inspectionSlice";

const fuelOptions = ["Petrol", "Diesel", "Hybrid", "Electric", "other"];
const driveTrainOptions = ["FWD", "RWD", "AWD", "4WD"];
const transmissionOptions = ["Manual", "Automatic", "CVT"];
const bodyTypeOptions = ["Sedan", "SUV", "Hatchback", "Truck", "Van"];

export default function InspectionWizardStepTwo({ navigation }) {
  const dispatch = useDispatch();
  const images = useSelector((state) => state.inspection.images);
  const {
    odometer,
    odometerImage,
    fuelType,
    driveTrain,
    transmission,
    bodyType,
  } = useSelector((state) => state.inspection);

  const isFormComplete =
    odometer?.toString().trim() &&
    fuelType &&
    driveTrain &&
    transmission &&
    bodyType;

  const [showDropdown, setShowDropdown] = useState(null);
  const [odometerImageUrl, setOdometerImageUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const handleSelect = (field, value) => {
    dispatch(setInspectionData({ field, value }));
    setShowDropdown(null);
  };

  const handleNext = () => {
    navigation.navigate("InspectionWizardStepThree");
  };

  const handleBack = () => navigation.goBack();
  const handleCaptureOdometer = async (source = "camera") => {
    if (uploading) return;
    try {
      setUploading(true);
      const [asset] = await pickInspectionPhotos(source);
      if (!asset) return;
      const key = await uploadInspectionPhoto(asset);
      dispatch(setInspectionData({ field: "odometerImage", value: key }));
      dispatch(setImages({ ...images, OdoImage: { original: key, damages: [] } }));
    } catch (err) {
      Alert.alert("Upload Failed", err.message);
    } finally { setUploading(false); }
  };
  useEffect(() => {
    const loadSignedUrl = async () => {
      if (odometerImage) {
        const url = await signUrl(odometerImage);
        setOdometerImageUrl(url);
      }
    };

    loadSignedUrl();
  }, [odometerImage]);

  const renderDropdown = (field, options) => (
    <View>
      <TouchableOpacity
        style={tw`flex-row justify-between items-center border border-gray-300 rounded-lg p-3 mt-2`}
        onPress={() => setShowDropdown(showDropdown === field ? null : field)}
      >
        <Text style={tw`text-gray-600`}>
          {field === "fuelType" && (fuelType || "Select Fuel Type")}
          {field === "driveTrain" && (driveTrain || "Select Drive Train")}
          {field === "transmission" && (transmission || "Select Transmission")}
          {field === "bodyType" && (bodyType || "Select Body Type")}
        </Text>
        <Ionicons
          name={showDropdown === field ? "chevron-up" : "chevron-down"}
          size={20}
          color="gray"
        />
      </TouchableOpacity>

      {showDropdown === field && (
        <View style={tw`bg-white border border-gray-300 rounded-lg mt-1`}>
          {options.map((option) => (
            <TouchableOpacity
              key={option}
              style={tw`p-3 border-b border-gray-100`}
              onPress={() => handleSelect(field, option)}
            >
              <Text style={tw`text-gray-700`}>{option}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaWrapper>
      <KeyboardAvoidingView
        style={tw`flex-1`}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
      >
        <View style={tw`flex-1 bg-gray-100`}>
          {/* Header */}
          <View style={tw`flex-row items-center mb-4 px-4 pt-4`}>
            <TouchableOpacity onPress={handleBack} style={tw`mr-4`}>
              <AppIcon name="arrow-left" size={24} color="#065f46" />
            </TouchableOpacity>
            <Text style={tw`text-lg font-bold text-green-800 ml-16`}>
              Inspection Wizard
            </Text>
          </View>

          <ScrollView
            style={tw`px-4`}
            contentContainerStyle={tw`pb-40`}
            showsVerticalScrollIndicator={false}
          >
            {/* Progress Bar (matching screenshot style) */}
            <View style={tw`w-full h-1 bg-gray-200 rounded-full mb-4`}>
              <View style={tw`w-2/6 h-1 bg-green-600 rounded-full`} />
            </View>
            <View
              style={tw`mb-6 bg-white border border-gray-300 rounded-xl p-4`}
            >
              <Text style={tw`text-gray-500 mb-2`}>Odometer Image</Text>

              {odometerImageUrl && (
                <Image
                  source={{ uri: odometerImageUrl }}
                  style={tw`w-full h-48 rounded-lg mb-4`}
                  resizeMode="cover"
                />
              )}
              <TouchableOpacity
                onPress={() => handleCaptureOdometer("camera")}
                disabled={uploading}
                style={tw`border border-green-700 py-3 rounded-xl flex-row justify-center items-center mb-4`}
              >
                {uploading ? (
                  <ActivityIndicator color="#065f46" size="small" />
                ) : (
                  <>
                    <AppIcon name="camera" size={20} color="#065f46" />
                    <Text style={tw`text-green-800 ml-2 font-semibold`}>
                      {odometerImage
                        ? "Change Odometer Image"
                        : "Capture Odometer Image"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => handleCaptureOdometer("gallery")} disabled={uploading} style={tw`py-3 mb-3`}>
                <Text style={tw`text-green-800 text-center font-semibold`}>Upload from Gallery / Choose Photo</Text>
              </TouchableOpacity>
              <Text style={tw`text-gray-500 mb-3`}>Required photo</Text>
              {/* 🔢 Odometer Reading (After Image) */}
              <Text style={tw`text-gray-500 mb-1`}>Odometer Reading (KMS)</Text>
              <TextInput
                placeholder="Enter Odometer Reading"
                keyboardType="numeric"
                value={odometer}
                onChangeText={(value) =>
                  dispatch(setInspectionData({ field: "odometer", value }))
                }
                style={tw`border border-gray-300 rounded-lg p-3 bg-white mb-2`}
              />
            </View>

            <View
              style={tw` mb-2 bg-white border border-gray-300 rounded-xl p-4`}
            >
              {/* ⚙️ Fuel Type */}
              <Text style={tw`text-gray-500 mt-4 mb-1`}>Fuel Type</Text>
              {renderDropdown("fuelType", fuelOptions)}

              {/* ⚙️ Drive Train */}
              <Text style={tw`text-gray-500 mt-4 mb-1`}>Drive Train</Text>
              {renderDropdown("driveTrain", driveTrainOptions)}

              {/* ⚙️ Transmission */}
              <Text style={tw`text-gray-500 mt-4 mb-1`}>Transmission</Text>
              {renderDropdown("transmission", transmissionOptions)}

              {/* ⚙️ Body Type */}
              <Text style={tw`text-gray-500 mt-4 mb-1`}>Body Type</Text>
              {renderDropdown("bodyType", bodyTypeOptions)}
            </View>
          </ScrollView>

          {/* Next Button */}
          <View style={tw`absolute bottom-0 left-0 right-0 px-4 pb-6 bg-white`}>
            <TouchableOpacity
              style={tw`${isFormComplete ? "bg-green-700" : "bg-gray-300"} py-3 rounded-xl shadow-lg`}
              onPress={handleNext}
              disabled={!isFormComplete}
            >
              <Text
                style={tw`${isFormComplete ? "text-white" : "text-gray-500"} text-center text-lg font-semibold`}
              >
                Next
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaWrapper>
  );
}
