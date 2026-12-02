import React, { useEffect, useState } from "react";
import {
  View,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Text,
} from "react-native";
import tw from "tailwind-react-native-classnames";

import { signUrl } from "../../utils/inspectionFunctions";

const SignedImage = ({ s3Key, onPress, style, resizeMode = "cover" }) => {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let isMounted = true;
    setUrl(null);
    setFailed(false);

    if (s3Key) {
      if (s3Key.startsWith("http")) {
        setUrl(s3Key);
      } else {
        (async () => {
          try {
            const signed = await signUrl(s3Key);
            if (isMounted) {
              setUrl(signed);
              setFailed(!signed);
            }
          } catch (err) {
            if (isMounted) setFailed(true);
          }
        })();
      }
    }

    return () => {
      isMounted = false;
    };
  }, [s3Key, revision]);

  if (failed) {
    return (
      <TouchableOpacity
        onPress={() => setRevision((value) => value + 1)}
        style={[tw`h-32 items-center justify-center bg-gray-100`, style]}
      >
        <Text>Photo preview unavailable. Tap to retry.</Text>
      </TouchableOpacity>
    );
  }
  if (!url) {
    return (
      <View
        style={[
          tw`w-full h-32 rounded-lg mt-2 justify-center items-center bg-gray-100`,
          style,
        ]}
      >
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <TouchableOpacity onPress={() => onPress?.(url)} disabled={!onPress}>
      <Image
        source={{ uri: url }}
        style={[tw`w-full h-32 rounded-lg mt-2`, style]}
        onError={() => setFailed(true)}
        resizeMode={resizeMode as any}
      />
    </TouchableOpacity>
  );
};

export default SignedImage;
