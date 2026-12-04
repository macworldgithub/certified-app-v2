import AsyncStorage from "@react-native-async-storage/async-storage";

// Sign-in persists userData; Redux may still be empty after an app restart.
export async function getInspectorEmail(currentEmail) {
  if (currentEmail) return currentEmail;
  const user = JSON.parse((await AsyncStorage.getItem("userData")) || "null");
  if (!user?.email) {
    throw new Error("Please sign in again to view your inspections.");
  }
  return user.email;
}
