import { Alert } from "react-native";

import { uploadInspectionPhoto, pickInspectionPhotos } from "./inspectionMedia";
import { inspectionJson } from "./inspectionNetwork";

export const uploadToS3 = async ({
  fileUri,
  asset,
  partKey,
  images,
  saveImagesToRedux,
  setUploading,
  setProgress,
}) => {
  try {
    setUploading(true);
    setProgress(0);
    const key = await uploadInspectionPhoto(asset || { uri: fileUri });
    saveImagesToRedux({ ...images, [partKey]: { original: key, damages: [] } });
    return key;
  } catch (error) {
    Alert.alert("Photo Upload Failed", error.message);
  } finally {
    setUploading(false);
    setProgress(0);
  }
};
const pickAndUpload = async (source, options) => {
  try {
    const [asset] = await pickInspectionPhotos(source);
    if (asset) await uploadToS3({ ...options, asset });
  } catch (error) {
    Alert.alert("Photo Failed", error.message);
  }
};
export const handlePickFromGallery = (options) =>
  pickAndUpload("gallery", options);
export const handleImageCapture = (options) => pickAndUpload("camera", options);

const deleteFileFromS3 = async (key) => {
  try {
    const data = await inspectionJson(
      `/inspections/file?key=${encodeURIComponent(key)}`,
      { method: "DELETE" },
    );
    const response = { data };

    if (response.data.status === 200) {
      console.log("✅ File deleted:", response.data);
      return response.data;
    } else {
      console.warn("⚠️ Delete failed:", response.data);
      return response.data;
    }
  } catch (error) {
    console.error(
      "❌ Error deleting file:",
      error.response?.data || error.message,
    );
    throw error;
  }
};

export const handleDeleteFromS3 = async ({
  partKey,
  images,
  saveImagesToRedux,
}) => {
  if (!images[partKey]?.original) {
    Alert.alert("No Image", "No image to delete.");
    return;
  }

  try {
    const deletePromises = [];

    // Always delete original if present
    if (images[partKey]?.original) {
      deletePromises.push(
        deleteFileFromS3(images[partKey].original).catch((err) => {
          console.error("❌ Failed to delete original from S3:", err);
          return null;
        }),
      );
    }

    // Delete analyzed if present
    if (images[partKey]?.analyzed) {
      deletePromises.push(
        deleteFileFromS3(images[partKey].analyzed).catch((err) => {
          console.error("❌ Failed to delete analyzed from S3:", err);
          return null;
        }),
      );
    }

    // Wait for all delete requests
    await Promise.all(deletePromises);

    // Update Redux
    const updated = {
      ...images,
      [partKey]: {
        original: undefined,
        analyzed: undefined,
        damages: [],
      },
    };
    saveImagesToRedux(updated);

    Alert.alert("✅ Success", "Image(s) deleted successfully.");
  } catch (err) {
    console.error("❌ Unexpected delete error:", err);
    Alert.alert("Error", "Something went wrong while deleting the image.");
  }
};

export const signUrl = async (awsKey) => {
  try {
    if (/^https?:\/\//.test(awsKey)) return awsKey;
    const data = await inspectionJson(
      `/inspections/signed-url-you?key=${encodeURIComponent(awsKey)}`,
    );
    return data.url;
  } catch (err) {
    console.error("❌ Sign URL error:", err);
    Alert.alert("Error", "Failed to get signed URL");
    return null;
  }
};

const analyzeInspection = async (key) => {
  try {
    return await inspectionJson("/inspections/analyze", {
      method: "POST",
      body: JSON.stringify({ key }),
      timeout: 150000,
      stage: "Photo analysis",
    });
  } catch (err) {
    Alert.alert("Analysis Failed", err.message);
    return null;
  }
};

export const handleAnalyzeImage = async ({
  partKey,
  images,
  saveImagesToRedux,
  setAnalyzing,
}) => {
  if (!images[partKey]?.original) {
    Alert.alert("No Image", "Please upload an image first.");
    return;
  }

  try {
    setAnalyzing(true);

    const analysis = await analyzeInspection(images[partKey].original);

    if (analysis) {
      // ✅ Store both key and URL in Redux
      const updated = {
        ...images,
        [partKey]: {
          ...images[partKey],
          analyzed: analysis.analysedImageKey,
          analyzedUrl: analysis.analysedImageUrl, // ✅ Add URL for frontend display
          damages: analysis.damages || [],
        },
      };

      saveImagesToRedux(updated);

      Alert.alert(
        "Analysis Complete",
        analysis.damages?.length
          ? `Detected damages: ${analysis.damages
              .map((d) => d.type)
              .join(", ")}`
          : "No damages found!",
      );
    }
  } catch (err) {
    console.error("❌ Analysis error:", err);
    Alert.alert("Error", "Failed to analyze image. Please try again.");
  } finally {
    setAnalyzing(false);
  }
};
