const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
const { Provider } = require("react-redux");
const { configureStore } = require("@reduxjs/toolkit");
global.IS_REACT_ACT_ENVIRONMENT = true;

function loadFile(relative, mocks) {
  const filename = path.resolve(__dirname, "..", relative);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2021,
    },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", source)(
    (id) => {
      if (id in mocks) return mocks[id];
      if (id.startsWith("../assets") || id.startsWith("../../assets")) return 1;
      if (["react", "react-redux"].includes(id)) return require(id);
      throw new Error(`Unmocked dependency ${id}`);
    },
    module,
    module.exports,
  );
  return module.exports;
}
const native = Object.fromEntries(
  [
    "View",
    "Text",
    "TouchableOpacity",
    "TextInput",
    "ScrollView",
    "KeyboardAvoidingView",
    "Image",
    "Modal",
    "ActivityIndicator",
    "SafeAreaView",
  ].map((name) => [name, name]),
);
native.Platform = { OS: "ios" };
native.Alert = { alert() {} };
native.Linking = { openSettings() {} };
native.AppState = { addEventListener: () => ({ remove() {} }) };
const tw = () => ({});
tw.style = () => ({});
const action = ({ field, value }) => ({
  type: "set",
  payload: { field, value },
});
const setImages = (images) => ({ type: "images", payload: images });
const common = {
  "react-native": native,
  "tailwind-react-native-classnames": tw,
  "react-native-vector-icons/Ionicons": "Icon",
  "../components/AppIcon": "Icon",
  "../../utils/inspectionAccount": loadFile("utils/inspectionAccount.js", {
    "@react-native-async-storage/async-storage": {
      getItem: async () => JSON.stringify({ email: "tech@example.com" }),
    },
  }),
  "../components/SafeAreaWrapper": ({ children }) =>
    React.createElement("SafeArea", {}, children),
  "../redux/slices/inspectionSlice": {
    setInspectionData: action,
    setImages,
    resetInspection: () => ({ type: "reset" }),
  },
};
function store(initial) {
  return configureStore({
    reducer: (
      state = {
        inspection: initial,
        auth: { user: { email: "tech@example.com" } },
      },
      action,
    ) => {
      if (action.type === "images")
        return {
          ...state,
          inspection: { ...state.inspection, images: action.payload },
        };
      if (action.type === "set")
        return {
          ...state,
          inspection: {
            ...state.inspection,
            [action.payload.field]: action.payload.value,
          },
        };
      return state;
    },
  });
}

test("inspection account uses the current or persisted login and never a legacy test email", async () => {
  const saved = new Map([
    ["userData", JSON.stringify({ email: "saved@example.com" })],
    ["userEmail", "legacy@example.com"],
  ]);
  const { getInspectorEmail } = loadFile("utils/inspectionAccount.js", {
    "@react-native-async-storage/async-storage": {
      getItem: async (key) => saved.get(key),
    },
  });
  assert.equal(await getInspectorEmail("current@example.com"), "current@example.com");
  assert.equal(await getInspectorEmail(), "saved@example.com");
  saved.delete("userData");
  await assert.rejects(getInspectorEmail(), /sign in again/);
});

test("old inspections remain alongside new submissions in both lists, including after an app restart", async () => {
  for (const restarted of [false, true]) {
    const saved = new Map([
      ["userData", JSON.stringify({ email: "tech@example.com" })],
      ["userEmail", "legacy@example.com"],
    ]);
    const storage = {
      getItem: async (key) => saved.get(key),
      setItem: async (key, value) => saved.set(key, value),
      removeItem: async (key) => saved.delete(key),
    };
    const account = loadFile("utils/inspectionAccount.js", {
      "@react-native-async-storage/async-storage": storage,
    });
    const requirements = loadFile("utils/inspectionRequirements.js", {});
    const rows = [
      { _id: "old-id", vin: "OLDVIN", make: "Toyota", carModel: "Historical", year: "2025", inspectorEmail: "muhammadanasrashid18@gmail.com", createdAt: "2025-01-01T00:00:00Z" },
      { _id: "other-id", vin: "OTHERVIN", make: "Toyota", carModel: "Other account", year: "2026", inspectorEmail: "other@example.com" },
    ], requests = [], focuses = {}, navigations = [];
    let readFailure = false;
    const navigation = { reset: () => focuses.list(), navigate: (...args) => navigations.push(args) };
    const network = {
      newRequestId: () => "submit-key",
      inspectionFetch: async (url, options) => {
        if (options?.method === "POST") {
          const row = { ...JSON.parse(options.body), _id: "saved-id", createdAt: "2026-12-04T10:00:00Z" };
          rows.push(row);
          return { json: async () => row };
        }
        const params = new URL(url).searchParams;
        requests.push(params);
        if (readFailure) throw new Error("Inspection connection unavailable");
        const items = params.get("page") === "1"
          ? rows.filter((row) => row.inspectorEmail === params.get("email") ||
            (params.get("includeLegacy") === "true" && row.inspectorEmail === "muhammadanasrashid18@gmail.com"))
            .filter((row) => !params.get("q") || row.make.includes(params.get("q")))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          : [];
        return { json: async () => ({ items, total: items.length, pages: 3 }) };
      },
    };
    const mocks = {
      ...common,
      "react-native": {
        ...native,
        StatusBar: "StatusBar",
        StyleSheet: { create: (value) => value },
        FlatList: ({ data, renderItem, ...props }) =>
          React.createElement("List", props, data.map((item) =>
            React.createElement(React.Fragment, { key: item._id }, renderItem({ item })))),
      },
      "react-native-vector-icons/FontAwesome5": "Icon",
      "../components/CarCard": "CarCard",
      "../../utils/config": "https://api.example.com",
      "../../utils/inspectionNetwork": network,
      "../../utils/inspectionAccount": account,
      "@react-native-async-storage/async-storage": storage,
      "lodash.debounce": (callback) => Object.assign(callback, { cancel() {} }),
    };
    const loadReadScreen = (file, name) => loadFile(file, {
      ...mocks,
      "@react-navigation/native": {
        useNavigation: () => navigation,
        useFocusEffect: (callback) => React.useEffect(() => {
          focuses[name] = callback;
          return callback();
        }, [callback]),
      },
    }).default;
    const Home = loadReadScreen("src/Screens/Home.jsx", "home");
    const List = loadReadScreen("src/Screens/InspectionList.tsx", "list");
    const Review = loadFile("src/Screens/ReviewInspection.jsx", {
      ...mocks,
      "../components/SignedImage": "SignedImage",
      "../../utils/inspectionRequirements": requirements,
      "../../utils/InspectionFlowConfig": loadFile("utils/InspectionFlowConfig.js", {}),
      "../../utils/inspectionSubmission": loadFile("utils/inspectionSubmission.js", {
        "./inspectionRequirements": requirements,
      }),
    }).default;
    const inspection = { vin: "TESTVIN", make: "Toyota", model: "Corolla", year: "2026", images: {} };
    const state = restarted
      ? configureStore({ reducer: () => ({ inspection, auth: { user: null } }) })
      : store(inspection);
    const render = (Screen) => create(React.createElement(Provider, { store: state },
      React.createElement(Screen, { navigation })));
    let home, list, review;
    try {
      await act(async () => { home = render(Home); list = render(List); });
      assert.equal(requests.length, 2); // one request per screen on entry
      assert.ok(JSON.stringify(home.toJSON()).includes("Historical"));
      assert.equal(list.root.findByType("CarCard").props.id, "old-id");
      await act(async () => text(home, "View all inspections").parent.props.onPress());
      assert.deepEqual(navigations.at(-1), ["InspectionList"]);
      await act(async () => { review = render(Review); });
      await act(async () => { await text(review, "Submit For Approval").parent.props.onPress(); });
      assert.equal(rows.length, 3);
      assert.deepEqual(list.root.findAllByType("CarCard").map((card) => card.props.id), ["saved-id", "old-id"]);
      assert.equal(list.root.findAllByType("CarCard")[0].props.carModel, "Corolla");
      await act(async () => { focuses.home(); });
      assert.equal(text(home, "No recent inspections found."), undefined);
      assert.ok(JSON.stringify(home.toJSON()).includes("Corolla"));
      assert.ok(JSON.stringify(home.toJSON()).includes("Historical"));
      assert.ok(requests.every((params) => params.get("email") === "tech@example.com"));
      assert.ok(requests.every((params) => params.get("includeLegacy") === "true"));

      // Returning from submission/focus must reset pagination to page one.
      await act(async () => list.root.findByType("List").props.onEndReached());
      assert.equal(requests.at(-1).get("page"), "2");

      const beforeSearch = requests.length;
      await act(async () => list.root.findByType("TextInput").props.onChangeText("Toyota"));
      assert.equal(requests.length, beforeSearch + 1);
      assert.equal(requests.at(-1).get("q"), "Toyota");
      assert.equal(requests.at(-1).get("page"), "1");

      // A failed refresh must explain the error and allow retry on both screens.
      readFailure = true;
      const previousError = console.error;
      try {
        console.error = () => {};
        await act(async () => { focuses.home(); focuses.list(); });
      } finally {
        console.error = previousError;
      }
      assert.ok(text(home, "Inspection connection unavailable"));
      const listError = text(list, "Inspection connection unavailable Tap to retry.");
      assert.ok(listError);
      readFailure = false;
      await act(async () => {
        await text(home, "Tap to retry").parent.props.onPress();
        await listError.parent.props.onPress();
      });
      assert.equal(text(home, "Inspection connection unavailable"), undefined);
      assert.equal(text(list, "Inspection connection unavailable Tap to retry."), undefined);
      assert.deepEqual(list.root.findAllByType("CarCard").map((card) => card.props.id), ["saved-id", "old-id"]);
      await act(async () => focuses.list());
      assert.equal(requests.at(-1).get("page"), "1");
      await act(async () => list.root.findByType("List").props.onEndReached());
      assert.equal(requests.at(-1).get("page"), "2");
    } finally {
      await act(async () => { home?.unmount(); list?.unmount(); review?.unmount(); });
    }
  }
});
const text = (renderer, value) =>
  renderer.root
    .findAllByType("Text")
    .find((node) => [].concat(node.props.children).join("") === value);

test("front and rear dropdowns independently select and retain 24/23 inches", async () => {
  const requirements = loadFile("utils/inspectionRequirements.js", {});
  const Screen = loadFile("src/Screens/InspectionWizardStepThree.jsx", {
    ...common,
    "../../utils/inspectionRequirements": requirements,
  }).default;
  const state = store({ frontWheelDiameter: "", rearWheelDiameter: "" });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, { navigation: {} }),
      ),
    );
  });
  await act(async () =>
    text(renderer, "Select diameter").parent.props.onPress(),
  );
  await act(async () => text(renderer, "24 Inch").parent.props.onPress());
  assert.equal(state.getState().inspection.frontWheelDiameter, "24 Inch");
  assert.equal(state.getState().inspection.rearWheelDiameter, "");
  await act(async () =>
    text(renderer, "Select diameter").parent.props.onPress(),
  );
  await act(async () => text(renderer, "23 Inch").parent.props.onPress());
  assert.equal(state.getState().inspection.frontWheelDiameter, "24 Inch");
  assert.equal(state.getState().inspection.rearWheelDiameter, "23 Inch");
  assert.ok(text(renderer, "24 Inch"));
  assert.ok(text(renderer, "23 Inch"));
  await act(async () => renderer.unmount());
});

test("all 18 image steps upload from Gallery even without camera permission or hardware", async () => {
  const flow = loadFile("utils/InspectionFlowConfig.js", {});
  const Camera = Object.assign(() => null, {
    requestCameraPermission: async () => "denied",
    getCameraPermissionStatus: () => "denied",
  });
  let currentStep;
  const Screen = loadFile("src/Screens/CaptureWithSilhouetteScreen.jsx", {
    ...common,
    "../../utils/InspectionFlowConfig": flow,
    "react-native-vision-camera": { Camera, useCameraDevice: () => null },
    "../../utils/inspectionRequirements": loadFile(
      "utils/inspectionRequirements.js",
      {},
    ),
    "react-native-heroicons/outline": {
      CameraIcon: "Icon",
      XMarkIcon: "Icon",
      ChevronRightIcon: "Icon",
    },
    "@react-navigation/native": { useIsFocused: () => true },
    "../components/SignedImage": "SignedImage",
    "../../utils/inspectionMedia": {
      pickInspectionPhotos: async () => [
        { uri: "file:///gallery.png", type: "image/png" },
      ],
      uploadInspectionPhoto: async () => `car/${currentStep}.png`,
    },
  }).default;
  const state = store({ images: {} });
  for (let index = 0; index < flow.INSPECTION_FLOW.length; index++) {
    currentStep = flow.INSPECTION_FLOW[index].key;
    let renderer;
    await act(async () => {
      renderer = create(
        React.createElement(
          Provider,
          { store: state },
          React.createElement(Screen, {
            navigation: {},
            route: { params: { stepIndex: index } },
          }),
        ),
      );
    });
    const gallery = text(renderer, "Upload from Gallery / Choose Photo");
    assert.ok(gallery, `${currentStep} has a Gallery button`);
    await act(async () => gallery.parent.props.onPress());
    assert.equal(
      state.getState().inspection.images[currentStep].original,
      `car/${currentStep}.png`,
    );
    await act(async () => renderer.unmount());
  }
  assert.equal(Object.keys(state.getState().inspection.images).length, 18);
});

test("review shows uploaded thumbnails and permits skipped vehicle photos", async () => {
  const flow = loadFile("utils/InspectionFlowConfig.js", {});
  const requirements = loadFile("utils/inspectionRequirements.js", {});
  const Screen = loadFile("src/Screens/ReviewInspection.jsx", {
    ...common,
    "../../utils/config": "https://api.example.com",
    "../components/SignedImage": "SignedImage",
    "../../utils/inspectionNetwork": {
      inspectionFetch: async () => {
        throw new Error("Unexpected submit");
      },
      newRequestId: () => "test-key",
    },
    "../../utils/InspectionFlowConfig": flow,
    "../../utils/inspectionRequirements": requirements,
    "../../utils/inspectionSubmission": { buildSubmissionPayload() {} },
    "@react-native-async-storage/async-storage": {},
  }).default;
  const images = Object.fromEntries(
    requirements.VEHICLE_IMAGE_KEYS.map((key) => [
      key,
      { original: `car/${key}.jpg` },
    ]),
  );
  const state = store({ images, roadTest: "Yes" });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, { navigation: {} }),
      ),
    );
  });
  assert.equal(renderer.root.findAllByType("SignedImage").length, 18);
  assert.ok(
    renderer.root
      .findAllByType("SignedImage")
      .some((image) => image.props.s3Key === "car/rightImage.jpg"),
  );
  let button = text(renderer, "Submit For Approval").parent;
  assert.equal(button.props.disabled, false);
  // Conditional road-test editing no longer changes the number of hooks.
  await act(async () =>
    state.dispatch(action({ field: "roadTest", value: "No" })),
  );
  await act(async () =>
    state.dispatch(setImages({ ...images, InfotainmentImage: null })),
  );
  assert.equal(renderer.root.findAllByType("SignedImage").length, 17);
  button = text(renderer, "Submit For Approval").parent;
  assert.equal(button.props.disabled, false);
  assert.ok(text(renderer, "Add Photo — Camera or Gallery"));
  await act(async () => state.dispatch(setImages({})));
  assert.equal(renderer.root.findAllByType("SignedImage").length, 0);
  assert.equal(text(renderer, "Submit For Approval").parent.props.disabled, false);
  await act(async () => renderer.unmount());
});
test("availability distinguishes disabled accounts, offline errors, and enabled inspections", async () => {
  const { withInspectionAvailability } = loadFile(
    "src/components/InspectionAvailability.jsx",
    {
      ...common,
      "./SafeAreaWrapper": common["../components/SafeAreaWrapper"],
      "@react-navigation/native": {
        useFocusEffect: (callback) => React.useEffect(callback, [callback]),
      },
      "../../utils/inspectionNetwork": {
        inspectionJson: async () => {
          if (outcome instanceof Error) throw outcome;
          return outcome;
        },
      },
    },
  );
  const Guarded = withInspectionAvailability(() =>
    React.createElement("EnabledInspection"),
  );
  let outcome, renderer;
  for (const expected of [
    [
      { enabled: false, reason: "Disabled for this dealership" },
      "Vehicle inspections are disabled",
    ],
    [new Error("Connection unavailable"), "Unable to check inspection access"],
    [{}, "Unable to check inspection access"],
    [{ enabled: true }, null],
  ]) {
    outcome = expected[0];
    await act(async () => {
      renderer = create(React.createElement(Guarded, { navigation: {} }));
    });
    if (expected[1]) assert.ok(text(renderer, expected[1]));
    else
      assert.equal(renderer.root.findAllByType("EnabledInspection").length, 1);
    await act(async () => renderer.unmount());
  }
});

test("partial-photo submission omits missing photos, retains uploads on failure and retries once", async () => {
  const flow = loadFile("utils/InspectionFlowConfig.js", {});
  const requirements = loadFile("utils/inspectionRequirements.js", {});
  const submission = loadFile("utils/inspectionSubmission.js", {
    "./inspectionRequirements": requirements,
  });
  const saved = new Map([
    ["userData", JSON.stringify({ email: "tech@example.com" })],
  ]);
  const storage = {
    getItem: async (key) => saved.get(key),
    setItem: async (key, value) => saved.set(key, value),
    removeItem: async (key) => saved.delete(key),
  };
  const calls = [];
  let fail = true,
    resetCount = 0;
  const Screen = loadFile("src/Screens/ReviewInspection.jsx", {
    ...common,
    "../../utils/config": "https://api.example.com",
    "../components/SignedImage": "SignedImage",
    "../../utils/inspectionNetwork": {
      inspectionFetch: async (url, options) => {
        calls.push({ url, options });
        if (fail) throw new Error("Test network unavailable");
        return { json: async () => ({ _id: "saved" }) };
      },
      newRequestId: () => `key-${calls.length}`,
    },
    "../../utils/InspectionFlowConfig": flow,
    "../../utils/inspectionRequirements": requirements,
    "../../utils/inspectionSubmission": submission,
    "@react-native-async-storage/async-storage": storage,
  }).default;
  const images = {
    frontImage: { original: "car/frontImage.jpg" },
    leftImage: { original: "car/leftImage.jpg" },
  };
  const state = store({
    images,
    vin: "TEST",
    make: "Test",
    model: "Model",
    year: "2026",
    registrationPlate: "TEST",
  });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, {
          navigation: { reset: () => resetCount++ },
        }),
      ),
    );
  });
  const button = text(renderer, "Submit For Approval").parent;
  const previousError = console.error;
  try {
    console.error = () => {};
    await act(async () => {
      await Promise.all([button.props.onPress(), button.props.onPress()]);
    });
  } finally {
    console.error = previousError;
  }
  assert.equal(calls.length, 1);
  assert.equal(resetCount, 0);
  assert.deepEqual(state.getState().inspection.images, images);
  const submitted = JSON.parse(calls[0].options.body);
  assert.equal(submitted.frontImage.original, "car/frontImage.jpg");
  assert.equal(submitted.leftImage.original, "car/leftImage.jpg");
  for (const key of [...requirements.VEHICLE_IMAGE_KEYS, ...requirements.OPTIONAL_IMAGE_KEYS]) {
    if (key === "frontImage" || key === "leftImage") continue;
    assert.equal(Object.hasOwn(submitted, key), false, key);
  }
  fail = false;
  await act(async () => {
    await text(renderer, "Submit For Approval").parent.props.onPress();
  });
  assert.equal(calls.length, 2);
  assert.equal(resetCount, 1);
  assert.equal(
    calls[0].options.headers["X-Idempotency-Key"],
    calls[1].options.headers["X-Idempotency-Key"],
  );
  assert.equal(
    [...saved.keys()].filter((key) => key.startsWith("inspection-submission:"))
      .length,
    0,
  );
  await act(async () => renderer.unmount());
});
test("Market Value uses authenticated transport, a long timeout and the service error reference", async () => {
  const alerts = [],
    requests = [], listRequests = [];
  const row = {
    _id: "inspection-1",
    vin: "TESTVIN12345678901",
    make: "Test",
    year: "2026",
    overallRating: 8,
  };
  const Screen = loadFile("src/Screens/VehicleReport.jsx", {
    ...common,
    "react-native": {
      ...native,
      StyleSheet: { create: (value) => value },
      Alert: { alert: (...args) => alerts.push(args) },
    },
    "@react-navigation/native": {
      useNavigation: () => ({}),
      useFocusEffect() {},
    },
    "lodash.debounce": (callback) => callback,
    "react-native-fs": {},
    "react-native-file-viewer": {},
    buffer: { Buffer },
    "@react-native-async-storage/async-storage": {
      getItem: async () => null,
      setItem: async () => {},
    },
    "../../utils/config": "https://api.example.com",
    "../../utils/inspectionNetwork": {
      inspectionFetch: async (url) => {
        listRequests.push(new URL(url).searchParams);
        return { json: async () => ({ items: [row], pages: 1 }) };
      },
      inspectionAxios: {
        get: async (url, options) => {
          requests.push({ url, options });
          throw new Error(
            "Market valuation is currently unavailable. Reference: pricing-123",
          );
        },
      },
    },
  }).default;
  let renderer;
  const previousLog = console.log,
    previousError = console.error;
  try {
    console.log = () => {};
    console.error = () => {};
    await act(async () => {
      renderer = create(React.createElement(Screen));
    });
    await act(async () => {
      await text(renderer, "Market Value").parent.props.onPress();
    });
    assert.equal(
      requests[0].url,
      "https://api.example.com/inspections/inspection-1/predict-price",
    );
    assert.equal(requests[0].options.timeout, 150000);
    assert.ok(listRequests.length > 0);
    assert.ok(listRequests.every((params) => params.get("email") === "tech@example.com" && params.get("includeLegacy") === "true"));
    assert.match(alerts.at(-1)[1], /pricing-123/);
    assert.ok(text(renderer, "Market Value")); // busy state reset after failure
    await act(async () => renderer.unmount());
  } finally {
    console.log = previousLog;
    console.error = previousError;
  }
});

test("inspection rating preserves the card and displays the actual AI failure reference", async () => {
  const alerts = [],
    requests = [];
  const row = {
    _id: "inspection-1",
    vin: "TESTVIN12345678901",
    make: "Test",
    year: "2026",
    overallRating: 8,
  };
  const Screen = loadFile("src/Screens/InspectionList.tsx", {
    ...common,
    "react-native": {
      ...native,
      StyleSheet: { create: (value) => value },
      FlatList: ({ data, renderItem }) =>
        React.createElement(
          "List",
          {},
          data.map((item) =>
            React.createElement(
              React.Fragment,
              { key: item._id },
              renderItem({ item }),
            ),
          ),
        ),
    },
    "@react-navigation/native": {
      useNavigation: () => ({}),
      useFocusEffect: (callback) => React.useEffect(callback, [callback]),
    },
    "lodash.debounce": (callback) => Object.assign(callback, { cancel() {} }),
    "../components/CarCard": "CarCard",
    "../../utils/config": "https://api.example.com",
    "../../utils/inspectionNetwork": {
      inspectionFetch: async (url, options) => {
        requests.push({ url, options });
        if (options?.method === "POST")
          throw new Error(
            "Inspection rating has reached its credit or spending limit. Reference: rating-123",
          );
        return { json: async () => ({ items: [row], pages: 1 }) };
      },
    },
  }).default;
  const state = store({});
  let renderer;
  const previousAlert = global.alert,
    previousLog = console.log,
    previousError = console.error;
  try {
    global.alert = (message) => alerts.push(message);
    console.log = () => {};
    console.error = () => {};
    await act(async () => {
      renderer = create(
        React.createElement(
          Provider,
          { store: state },
          React.createElement(Screen),
        ),
      );
    });
    await act(async () => {
      await renderer.root
        .findByType("CarCard")
        .props.onRating(row._id, row.vin);
    });
    const request = requests.find(
      (request) => request.options?.method === "POST",
    );
    assert.equal(request.options.timeout, 150000);
    assert.match(alerts.at(-1), /rating-123/);
    assert.equal(renderer.root.findByType("CarCard").props.rating, 8);
    await act(async () => renderer.unmount());
  } finally {
    global.alert = previousAlert;
    console.log = previousLog;
    console.error = previousError;
  }
});
test("Review explains required/optional rules, previews optional photos, and blocks only incomplete attachments", async () => {
  const requirements = loadFile("utils/inspectionRequirements.js", {});
  const Screen = loadFile("src/Screens/ReviewInspection.jsx", {
    ...common,
    "../../utils/config": "https://api.example.com",
    "../components/SignedImage": "SignedImage",
    "../../utils/inspectionNetwork": {
      inspectionFetch: async () => {
        throw new Error("Unexpected submit");
      },
      newRequestId: () => "key",
    },
    "../../utils/InspectionFlowConfig": loadFile(
      "utils/InspectionFlowConfig.js",
      {},
    ),
    "../../utils/inspectionRequirements": requirements,
    "../../utils/inspectionSubmission": { buildSubmissionPayload() {} },
    "@react-native-async-storage/async-storage": {},
  }).default;
  const images = Object.fromEntries(
    requirements.VEHICLE_IMAGE_KEYS.map((key) => [
      key,
      { original: `car/${key}.jpg` },
    ]),
  );
  const state = store({ images, bookImages: [], damages: [] });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, { navigation: {} }),
      ),
    );
  });
  assert.ok(text(renderer, requirements.PHOTO_REQUIREMENTS_TEXT));
  assert.equal(
    text(renderer, "Submit For Approval").parent.props.disabled,
    false,
  );
  await act(async () =>
    state.dispatch(
      action({ field: "bookImages", value: [{ key: "car/book.jpg" }] }),
    ),
  );
  assert.ok(
    renderer.root
      .findAllByType("SignedImage")
      .some((node) => node.props.s3Key === "car/book.jpg"),
  );
  assert.equal(
    text(renderer, "Submit For Approval").parent.props.disabled,
    false,
  );
  await act(async () =>
    state.dispatch(
      action({ field: "bookImages", value: [{ key: "file:///book.jpg" }] }),
    ),
  );
  assert.equal(
    text(renderer, "Fix attached photos before submitting").parent.props
      .disabled,
    true,
  );
  assert.equal(renderer.root.findAllByType("SignedImage").length, 18);
  await act(async () =>
    text(renderer, "Remove optional photo").parent.props.onPress(),
  );
  assert.equal(
    text(renderer, "Submit For Approval").parent.props.disabled,
    false,
  );
  await act(async () =>
    state.dispatch(
      action({
        field: "damages",
        value: [{ key: "car/damage.jpg", description: " " }],
      }),
    ),
  );
  assert.equal(
    text(renderer, "Fix attached photos before submitting").parent.props
      .disabled,
    true,
  );
  await act(async () =>
    text(renderer, "Remove damage entry").parent.props.onPress(),
  );
  assert.equal(
    text(renderer, "Submit For Approval").parent.props.disabled,
    false,
  );
  await act(async () =>
    state.dispatch(
      setImages({
        ...images,
        InfotainmentImage: { original: "file:///not-uploaded.jpg" },
      }),
    ),
  );
  assert.equal(renderer.root.findAllByType("SignedImage").length, 17);
  assert.equal(
    text(renderer, "Fix attached photos before submitting").parent.props.disabled,
    true,
  );
  assert.ok(text(renderer, "No Image Uploaded"));
  await act(async () =>
    renderer.root.findByProps({ accessibilityLabel: "Remove Infotainment Image" }).props.onPress(),
  );
  assert.equal(text(renderer, "Submit For Approval").parent.props.disabled, false);
  await act(async () => {
    state.dispatch(action({ field: "odometerImage", value: "car/odo-fallback.jpg" }));
    state.dispatch(setImages({ VINPlate: { original: "car/vin-fallback.jpg" } }));
  });
  assert.equal(renderer.root.findAllByType("SignedImage").length, 2);
  await act(async () =>
    renderer.root.findByProps({ accessibilityLabel: "Remove Odometer Image" }).props.onPress(),
  );
  await act(async () =>
    renderer.root.findByProps({ accessibilityLabel: "Remove Compliance Plate Image" }).props.onPress(),
  );
  assert.equal(renderer.root.findAllByType("SignedImage").length, 0);
  assert.equal(text(renderer, "Submit For Approval").parent.props.disabled, false);
  await act(async () => renderer.unmount());
});
test("service-book gallery uploads show signed thumbnails, remain optional and return to Review", async () => {
  const navigationCalls = [];
  const Screen = loadFile("src/Screens/InspectionWizardStepFour.jsx", {
    ...common,
    "../components/SignedImage": "SignedImage",
    "../../utils/inspectionRequirements": loadFile(
      "utils/inspectionRequirements.js",
      {},
    ),
    "@react-native-community/datetimepicker": "DateTimePicker",
    "../../utils/inspectionMedia": {
      pickInspectionPhotos: async () => [
        { uri: "file:///book.jpg", type: "image/jpg" },
      ],
      uploadInspectionPhoto: async () => "car/book-new.jpg",
    },
  }).default;
  const state = store({
    serviceHistoryPresent: "Yes",
    bookImages: [{ key: "car/book-old.jpg" }],
  });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, {
          navigation: { navigate: (...args) => navigationCalls.push(args) },
          route: { params: { returnToReview: true } },
        }),
      ),
    );
  });
  assert.ok(text(renderer, "Service-book photos (Optional)"));
  assert.equal(
    renderer.root.findAllByType("SignedImage")[0].props.s3Key,
    "car/book-old.jpg",
  );
  await act(async () =>
    text(renderer, "Upload from Gallery / Choose Photo").parent.props.onPress(),
  );
  assert.equal(renderer.root.findAllByType("SignedImage").length, 2);
  assert.equal(
    state.getState().inspection.bookImages[1].key,
    "car/book-new.jpg",
  );
  await act(async () => text(renderer, "Next").parent.props.onPress());
  assert.equal(navigationCalls.at(-1)[0], "ReviewInspection");
  await act(async () => renderer.unmount());
});
test("damage photo batches cannot silently discard entries without descriptions", async () => {
  const alerts = [];
  const Screen = loadFile("src/Screens/InspectionWizardStepSix.jsx", {
    ...common,
    "react-native": {
      ...native,
      Alert: { alert: (...args) => alerts.push(args) },
    },
    "../../utils/config": "https://api.example.com",
    "../../utils/inspectionRequirements": loadFile(
      "utils/inspectionRequirements.js",
      {},
    ),
    "../../utils/inspectionFunctions": {
      signUrl: async (key) => `https://storage.example/${key}`,
    },
    "../../utils/inspectionNetwork": {
      inspectionFetch: async () => {
        throw new Error("Unexpected request");
      },
    },
    "../../utils/inspectionMedia": {
      pickInspectionPhotos: async () => [
        { uri: "file:///one.jpg" },
        { uri: "file:///two.jpg" },
      ],
      uploadInspectionPhoto: async (asset) =>
        asset.uri.includes("one") ? "car/one.jpg" : "car/two.jpg",
    },
  }).default;
  const state = store({ damagePresent: "Yes", damages: [] });
  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(
        Provider,
        { store: state },
        React.createElement(Screen, { navigation: {} }),
      ),
    );
  });
  await act(async () => text(renderer, "Add Damage").parent.props.onPress());
  await act(async () =>
    text(renderer, "Upload from Gallery / Choose Photo").parent.props.onPress(),
  );
  const descriptions = renderer.root
    .findAllByType("TextInput")
    .filter((node) => node.props.placeholder === "Description (required)");
  assert.equal(descriptions.length, 2);
  await act(async () => descriptions[0].props.onChangeText("Dent"));
  await act(async () => text(renderer, "Save").parent.props.onPress());
  assert.equal(state.getState().inspection.damages.length, 0);
  assert.match(alerts.at(-1)[1], /each damage entry|Each damage entry/);
  await act(async () =>
    renderer.root
      .findAllByType("TextInput")
      .filter((node) => node.props.placeholder === "Description (required)")[1]
      .props.onChangeText("Scratch"),
  );
  await act(async () => text(renderer, "Save").parent.props.onPress());
  assert.equal(state.getState().inspection.damages.length, 2);
  await act(async () => renderer.unmount());
});
