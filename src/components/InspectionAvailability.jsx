import React, { useCallback, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import SafeAreaWrapper from "./SafeAreaWrapper";
import { inspectionJson } from "../../utils/inspectionNetwork";

export function withInspectionAvailability(Screen) {
  return function InspectionAvailability(props) {
    const [state, setState] = useState(null);
    const [revision, setRevision] = useState(0);
    useFocusEffect(
      useCallback(() => {
        let active = true;
        setState(null);
        inspectionJson("/inspections/availability")
          .then((value) => {
            if (typeof value?.enabled !== "boolean") throw new Error("Unable to confirm inspection access. Please try again.");
            if (active) setState(value);
          })
          .catch((error) => {
            if (active)
              setState({
                enabled: false,
                reason: error.message,
                unavailable: true,
              });
          });
        return () => {
          active = false;
        };
      }, [revision]),
    );
    if (state?.enabled) return <Screen {...props} />;
    return (
      <SafeAreaWrapper>
        <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
          {!state ? (
            <>
              <ActivityIndicator />
              <Text>Checking vehicle inspection access...</Text>
            </>
          ) : (
            <>
              <Text
                style={{ fontSize: 22, fontWeight: "bold", marginBottom: 12 }}
              >
                {state.unavailable
                  ? "Unable to check inspection access"
                  : "Vehicle inspections are disabled"}
              </Text>
              <Text style={{ marginBottom: 20 }}>{state.reason}</Text>
              <TouchableOpacity
                onPress={() => setRevision((value) => value + 1)}
                style={{ padding: 16 }}
              >
                <Text>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => props.navigation.goBack()}
                style={{ padding: 16 }}
              >
                <Text>Back</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaWrapper>
    );
  };
}
