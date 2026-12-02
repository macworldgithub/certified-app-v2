import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
} from "react-native";
import tw from "tailwind-react-native-classnames";
import { launchImageLibrary, launchCamera } from "react-native-image-picker";
import { useDispatch, useSelector } from "react-redux";
import { setImages } from "../redux/slices/inspectionSlice";
import mime from "mime";
import API_BASE_URL from "../../utils/config";
import SafeAreaWrapper from "../components/SafeAreaWrapper";
import { API_BASE_URL_Prod } from "../../utils/config";
import ImageViewing from "react-native-image-viewing";
import {
  Header,
  ImageComparison,
  ImageActions,
  LoadingIndicator,
  AnalyzeDeleteButtons,
  DamageSection,
  NextButton,
} from "../components/InspectionComponent";
import AppIcon from "../components/AppIcon";
import {
  setInspectionData,
  resetInspection,
} from "../redux/slices/inspectionSlice";

// export default function InteriorBack({ navigation }) {
//   const dispatch = useDispatch();
//   const { images: savedImages } = useSelector((state) => state.inspection);
//   const inspection = useSelector((state) => state.inspection);

//   const partKey = "InteriorBack";

//   const [previewVisible, setPreviewVisible] = useState(false);
//   const [previewUri, setPreviewUri] = useState(null);
//   const [images, setLocalImages] = useState(savedImages || {});
//   const [uploading, setUploading] = useState(false);
//   const [progress, setProgress] = useState(0);
//   const [analyzing, setAnalyzing] = useState(false);
//   const saveImagesToRedux = (updatedImages) => {
//     setLocalImages(updatedImages);
//     dispatch(setImages(updatedImages));
//   };

//   const handleBack = () => navigation.goBack();

//   return (
//     <SafeAreaWrapper>
//       <View style={tw`flex-1 bg-white`}>
//         <ScrollView style={tw`flex-1 px-4`} contentContainerStyle={tw`pb-32`}>
//           <View style={tw`flex-row items-center mb-6`}>
//             <TouchableOpacity onPress={handleBack} style={tw`mr-3`}>
//               <AppIcon name="arrow-left" size={24} color="#065f46" />
//               {/* green-800 color */}
//             </TouchableOpacity>
//             <Text style={tw`text-lg font-bold text-green-800`}>
//               Interior Back Image
//             </Text>
//           </View>

//           <ImageComparison
//             partKey={partKey}
//             images={images}
//             setPreviewUri={setPreviewUri}
//             setPreviewVisible={setPreviewVisible}
//           />

//           {uploading && <LoadingIndicator label="Uploading..." />}
//           {analyzing && <LoadingIndicator label="Analyzing..." />}

//           <ImageActions
//             partKey={partKey}
//             images={images}
//             saveImagesToRedux={saveImagesToRedux}
//             setUploading={setUploading}
//             setProgress={setProgress}
//           />

//           <AnalyzeDeleteButtons
//             partKey={partKey}
//             images={images}
//             saveImagesToRedux={saveImagesToRedux}
//             analyzing={analyzing}
//             setAnalyzing={setAnalyzing}
//           />

//           <DamageSection inspection={inspection} partKey={partKey} />
//         </ScrollView>

//         <NextButton navigation={navigation} nextScreen="ReviewInspection" />
//       </View>
//     </SafeAreaWrapper>
//   );
// }
export default function InteriorBack({ navigation }) {
  const dispatch = useDispatch();
  const inspection = useSelector((state) => state.inspection);
  const { images: savedImages } = useSelector((state) => state.inspection);

  const partKey = "InteriorBack";

  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewUri, setPreviewUri] = useState(null);
  const [images, setLocalImages] = useState(savedImages || {});
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);

  const saveImagesToRedux = (updatedImages) => {
    setLocalImages(updatedImages);
    dispatch(setImages(updatedImages));
  };

  const handleBack = () => navigation.goBack();

  const handleSubmit = () => navigation.navigate("ReviewInspection");

  return (
    <SafeAreaWrapper>
      <View style={tw`flex-1 bg-white`}>
        <ScrollView style={tw`flex-1 px-4`} contentContainerStyle={tw`pb-32`}>
          <View style={tw`flex-row items-center mb-6`}>
            <TouchableOpacity onPress={handleBack} style={tw`mr-3`}>
              <AppIcon name="arrow-left" size={24} color="#065f46" />
            </TouchableOpacity>
            <Text style={tw`text-lg font-bold text-green-800`}>
              Interior Back Image
            </Text>
          </View>

          <ImageComparison
            partKey={partKey}
            images={images}
            setPreviewUri={setPreviewUri}
            setPreviewVisible={setPreviewVisible}
          />

          {uploading && <LoadingIndicator label="Uploading..." />}
          {analyzing && <LoadingIndicator label="Analyzing..." />}

          <ImageActions
            partKey={partKey}
            images={images}
            saveImagesToRedux={saveImagesToRedux}
            setUploading={setUploading}
            setProgress={setProgress}
          />

          <AnalyzeDeleteButtons
            partKey={partKey}
            images={images}
            saveImagesToRedux={saveImagesToRedux}
            analyzing={analyzing}
            setAnalyzing={setAnalyzing}
          />

          <DamageSection inspection={inspection} partKey={partKey} />
        </ScrollView>

        <View
          style={tw`absolute bottom-0 left-0 right-0 px-4 pb-6 bg-white pt-4 border-t border-gray-200`}
        >
          <TouchableOpacity
            onPress={handleSubmit}
            style={tw`bg-green-700 py-4 rounded-xl items-center shadow-lg`}
          >
            <Text style={tw`text-white text-lg font-semibold`}>
              Review Inspection
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaWrapper>
  );
}
