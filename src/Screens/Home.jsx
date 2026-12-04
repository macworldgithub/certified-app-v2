import { inspectionFetch } from "../../utils/inspectionNetwork";
// import React from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   TouchableOpacity,
//   Platform,
//   StatusBar,
// } from "react-native";
// import tw from "tailwind-react-native-classnames";
// import FontAwesome5 from "react-native-vector-icons/FontAwesome5";
// import { useNavigation } from "@react-navigation/native";
// import SafeAreaWrapper from "../components/SafeAreaWrapper";
// import { FontAwesomeIcon } from "@fortawesome/react-native-fontawesome";
// import { Ionicons } from "@expo/vector-icons";
// import AppIcon from "../components/AppIcon";

// const inspectionsSummary = [
//   { label: "Inspection", value: 247 },
//   { label: "Accuracy", value: "92%" },
//   { label: "Avg score", value: 8.4 },
// ];

// const quickActions = [
//   {
//     title: "New Inspection",
//     subtitle: "Start AI-powered walkround",
//     icon: "camera", // Ionicons name
//   },
//   {
//     title: "View Reports",
//     subtitle: "Access inspection reports",
//     icon: "document-text",
//   },
//   {
//     title: "Transport",
//     subtitle: "Coordinate vehicle movement",
//     icon: "car",
//   },
// ];

// const recentInspections = [
//   {
//     car: "2020 Toyota Camry",
//     date: "2024-01-15",
//     status: "Completed",
//     score: "8.5/10",
//   },
//   {
//     car: "2021 Honda Civic",
//     date: "2024-01-14",
//     status: "In Progress",
//     score: null,
//   },
//   {
//     car: "2022 BMW X5",
//     date: "2024-01-13",
//     status: "In Progress",
//     score: null,
//   },
// ];

// export default function Home() {
//   const navigation = useNavigation();

//   return (
//     <SafeAreaWrapper>
//       <StatusBar
//         barStyle={Platform.OS === "android" ? "dark-content" : "default"}
//         backgroundColor="#ffffff" // white background so icons visible
//         translucent={false} // false = reserve space for status bar
//       />

//       <ScrollView
//         style={tw`flex-1 bg-white  px-2`}
//         contentContainerStyle={tw`pb-20 px-4`}
//         showsVerticalScrollIndicator={true}
//       >
//         {/* Header */}
//         {/* <View style={tw`flex-row justify-between items-center`}> */}
//         <View
//           style={[
//             tw`flex-row justify-between items-center`,
//             Platform.OS === "android" ? tw`pt-6` : tw`pt-0`,
//           ]}
//         >
//           <View>
//             <Text style={tw`text-lg font-bold `}>
//               Certified Inspect
//             </Text>
//             <Text style={tw`text-gray-500`}>
//               AI-Powered Vehicle Inspections
//             </Text>
//           </View>
//           <TouchableOpacity>
//             <FontAwesome5 name="user-circle" size={24} color="#9ca3af" />
//           </TouchableOpacity>
//         </View>

//         {/* Stats */}
//         <View style={tw`flex-row justify-between mt-4`}>
//           {inspectionsSummary.map((item, index) => (
//             <View
//               key={index}
//               style={tw`items-center border border-gray-300 rounded-lg p-3 flex-1 mx-1`}
//             >
//               <Text style={tw`text-xl font-bold text-blue-600`}>
//                 {item.value}
//               </Text>
//               <Text style={tw`text-gray-500`}>{item.label}</Text>
//             </View>
//           ))}
//         </View>

//         {/* Quick Actions */}
//         <Text style={tw` font-bold text-lg mt-6`}>
//           Quick Actions
//         </Text>
//         {quickActions.map((action, index) => (
//           <TouchableOpacity
//             key={index}
//             style={tw`flex-row items-center bg-white p-4 mt-2 rounded-xl shadow`}
//             onPress={() => {
//               if (action.title === "New Inspection")
//                 navigation.navigate("InspectionDetails");
//               if (action.title === "View Reports")
//                 navigation.navigate("Report");
//               if (action.title === "Transport")
//                 navigation.navigate("TransportActive");
//             }}
//           >
//             <Ionicons
//               name={`${action.icon}-outline`}
//               size={24}
//               color="#FFC302"
//             />

//             <View style={tw`ml-4`}>
//               <Text style={tw`font-semibold text-green-500`}>
//                 {action.title}
//               </Text>
//               <Text style={tw`text-gray-500`}>{action.subtitle}</Text>
//             </View>
//           </TouchableOpacity>
//         ))}

//         {/* Recent Inspections */}
//         <Text style={tw` font-bold text-lg mt-6`}>
//           Recent Inspections
//         </Text>
//         {recentInspections.map((inspection, index) => (
//           <View key={index} style={tw`bg-white p-4 mt-3 rounded-xl shadow`}>
//             <View style={tw`flex-row justify-between`}>
//               <View>
//                 <Text style={tw`font-semibold`}>{inspection.car}</Text>
//                 <Text style={tw`text-gray-500`}>{inspection.date}</Text>
//               </View>
//               <View style={tw`items-end`}>
//                 <Text
//                   style={[
//                     tw`text-xs font-bold px-2 py-1 rounded-full`,
//                     inspection.status === "Completed"
//                       ? tw`bg-green-100 text-green-700`
//                       : tw`bg-yellow-100 text-yellow-700`,
//                   ]}
//                 >
//                   {inspection.status}
//                 </Text>
//                 {inspection.score && (
//                   <Text style={tw`text-xs text-gray-500 mt-1`}>
//                     Score: {inspection.score}
//                   </Text>
//                 )}
//               </View>
//             </View>
//           </View>
//         ))}
//       </ScrollView>
//     </SafeAreaWrapper>
//   );
// }

import React, { useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import tw from "tailwind-react-native-classnames";
import FontAwesome5 from "react-native-vector-icons/FontAwesome5";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import SafeAreaWrapper from "../components/SafeAreaWrapper";
import AppIcon from "../components/AppIcon";
import { getInspectorEmail } from "../../utils/inspectionAccount";
import API_BASE_URL from "../../utils/config";
import { useDispatch, useSelector } from "react-redux";
import { resetInspection, resetInspectionData } from "../redux/slices/inspectionSlice";

// --- DATA ---
const inspectionsSummary = [
  { label: "Inspection", value: 247 },
  { label: "Accuracy", value: "92%" },
  { label: "Avg. score", value: 8.4 },
];

const quickActions = [
  {
    title: "New Inspection",
    subtitle: "Start AI-powered walkround",
    icon: "camera",
  },
  {
    title: "View Reports",
    subtitle: "Access inspection reports",
    icon: "file",
  },
  // {
  //   title: "Transport",
  //   subtitle: "Coordinate vehicle movement",
  //   icon: "car",
  // },
];



export default function Home() {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const userEmail = useSelector((state) => state.auth.user?.email);
  const [recentInspections, setRecentInspections] = useState([]);
  const [totalInspections, setTotalInspections] = useState(0);
  const [loadingInspections, setLoadingInspections] = useState(true);
  const [inspectionError, setInspectionError] = useState(null);
  const latestRequest = useRef(0);

  const fetchRecentInspections = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      setLoadingInspections(true);
      setInspectionError(null);
      const targetEmail = await getInspectorEmail(userEmail);
      const url = `${API_BASE_URL}/inspections?email=${encodeURIComponent(
        targetEmail,
      )}&includeLegacy=true&sortBy=createdAt&sortOrder=desc&page=1&limit=5`;
      const res = await inspectionFetch(url, { headers: { accept: "application/json" } });
      const json = await res.json();
      if (request !== latestRequest.current) return;
      const items = json.items || [];
      setTotalInspections(json.total || 0);
      setRecentInspections(items);
    } catch (err) {
      if (request !== latestRequest.current) return;
      console.error("Error fetching recent inspections:", err);
      setInspectionError(err.message || "Unable to load recent inspections.");
    } finally {
      if (request === latestRequest.current) setLoadingInspections(false);
    }
  }, [userEmail]);

  // Refresh when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchRecentInspections();
      return () => { latestRequest.current += 1; };
    }, [fetchRecentInspections]),
  );


  return (
    <SafeAreaWrapper>
      <StatusBar
        barStyle={Platform.OS === "android" ? "dark-content" : "default"}
        backgroundColor="#ffffff"
        translucent={false}
      />

      <ScrollView
        style={tw`flex-1 bg-white px-2`}
        contentContainerStyle={tw`pb-20 px-4`}
        showsVerticalScrollIndicator={true}
      >
        {/* Header */}
        <View
          style={[
            tw`flex-row justify-between items-center`,
            Platform.OS === "android" ? tw`pt-6` : tw`pt-0`,
          ]}
        >
          <View>
            <Text style={tw`text-lg font-bold `}>Certified Inspect</Text>
            <Text style={tw`text-gray-500`}>
              AI-Powered Vehicle Inspections
            </Text>
          </View>
        </View>

        {/* Stats */}
        <View style={tw`flex-row justify-between mt-4`}>
          {[
            { label: "Inspection", value: totalInspections },
            { label: "Accuracy", value: "92%" },
            { label: "Avg. score", value: 8.4 },
          ].map((item, index) => (
            <View
              key={index}
              style={tw`items-center border border-gray-300 rounded-lg p-3 flex-1 mx-1`}
            >
              <Text style={tw`text-lg font-bold text-green-700`}>
                {item.value}
              </Text>
              <Text style={tw`text-gray-500 text-xs`}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* Quick Actions */}
        <Text style={tw` font-bold text-lg mt-6`}>Quick Actions</Text>
        {quickActions.map((action, index) => (
          <TouchableOpacity
            key={index}
            style={tw`flex-row items-center bg-white p-4 mt-2 rounded-xl shadow text-gray-900`}
            onPress={() => {
              if (action.title === "New Inspection") {
                dispatch(resetInspection());
                navigation.navigate("InspectionWizardStepOne");
              }
              if (action.title === "View Reports")
                navigation.navigate("Report");
              // if (action.title === "Transport")
              //   navigation.navigate("TransportActive");
            }}
          >
            {/* ✅ CHANGED: replaced Ionicons with AppIcon (FontAwesome) */}
            <AppIcon name={action.icon} size={22} color="#2f855a" />

            <View style={tw`ml-4`}>
              <Text style={tw`font-semibold`}>{action.title}</Text>
              <Text style={tw`text-gray-500`}>{action.subtitle}</Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Recent Inspections */}
        <View style={tw`flex-row justify-between items-center mt-6`}>
          <Text style={tw`font-bold text-lg`}>Recent Inspections</Text>
          <TouchableOpacity onPress={() => navigation.navigate("InspectionList")}>
            <Text style={tw`text-green-700`}>View all inspections</Text>
          </TouchableOpacity>
        </View>
        {loadingInspections ? (
          <ActivityIndicator
            size="small"
            color="#22c55e"
            style={tw`mt-4`}
          />
        ) : inspectionError ? (
          <TouchableOpacity onPress={fetchRecentInspections} style={tw`mt-3`}>
            <Text style={tw`text-red-600 text-sm`}>{inspectionError}</Text>
            <Text style={tw`text-green-700 mt-2`}>Tap to retry</Text>
          </TouchableOpacity>
        ) : recentInspections.length === 0 ? (
          <Text style={tw`text-gray-500 text-sm mt-3`}>
            No recent inspections found.
          </Text>
        ) : (
          recentInspections.map((item, index) => (
            <TouchableOpacity
              key={item._id || index}
              style={tw`bg-white p-4 mt-3 rounded-xl shadow`}
              onPress={() => navigation.navigate("ViewInspection", { id: item._id })}
              activeOpacity={0.75}
            >
              <View style={tw`flex-row justify-between`}>
                <View style={tw`flex-1 pr-2`}>
                  <Text style={tw`font-semibold`}>
                    {item.make} {item.carModel} ({item.year})
                  </Text>
                  <Text style={tw`text-gray-500 text-xs mt-1`}>
                    {item.createdAt?.split("T")[0]}
                  </Text>
                </View>
                <View style={tw`items-end`}>
                  <Text
                    style={[
                      tw`text-xs font-bold px-2 py-1 rounded-full`,
                      tw`bg-green-100 text-green-700`,
                    ]}
                  >
                    Completed
                  </Text>
                  {item.overallRating != null && (
                    <Text style={tw`text-xs text-gray-500 mt-1`}>
                      Score: {item.overallRating}/10
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </SafeAreaWrapper>
  );
}
