const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Execute the real JS utilities with native transports mocked at their boundary.
function load(name, mocks = {}) {
  const filename = path.resolve(__dirname, "../utils", name + ".js");
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2021,
    },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", source)(
    (id) => {
      if (id in mocks) return mocks[id];
      throw new Error(`Unmocked dependency ${id}`);
    },
    module,
    module.exports,
  );
  return module.exports;
}
const requirements = load("inspectionRequirements");

test("wheel choices cover 13–24 and both front/rear selections survive payload state", () => {
  assert.equal(requirements.WHEEL_DIAMETER_OPTIONS.length, 12);
  for (const field of ["frontWheelDiameter", "rearWheelDiameter"]) {
    for (const size of [21, 22, 23, 24]) {
      const option = `${size} Inch`;
      assert.ok(requirements.WHEEL_DIAMETER_OPTIONS.includes(option));
      assert.equal(
        JSON.parse(JSON.stringify({ [field]: option }))[field],
        option,
      );
    }
  }
});
test("vehicle photos may be skipped, while attached photos must be uploaded", () => {
  const images = Object.fromEntries(
    requirements.VEHICLE_IMAGE_KEYS.map((key) => [
      key,
      { original: `car/${key}.jpg` },
    ]),
  );
  assert.deepEqual(requirements.inspectionPhotoIssues({ images }), []);
  delete images.rightImage;
  images.RightImage = { original: "car/right.jpg" };
  assert.deepEqual(requirements.inspectionPhotoIssues({ images }), []);
  images.rightImage = "car/right.jpg";
  assert.deepEqual(requirements.inspectionPhotoIssues({ images }), []);
  images.InfotainmentImage = { original: "file:///local.jpg" };
  assert.deepEqual(
    requirements.inspectionPhotoIssues({ images }).map((issue) => issue.field),
    ["InfotainmentImage"],
  );
  assert.deepEqual(requirements.inspectionPhotoIssues({ images: {} }), []);
});
test("odometer and compliance fallbacks agree with the displayed upload count", () => {
  const data = requirements.inspectionImages({
    images: { VINPlate: { original: "car/plate.jpg" } },
    odometerImage: "car/odo.jpg",
  });
  assert.equal(requirements.imageKey(data.OdoImage), "car/odo.jpg");
  assert.equal(
    requirements.imageKey(data.compliancePlateImage),
    "car/plate.jpg",
  );
  for (const value of [{}, null, "file:///local.jpg", "content://image/1"])
    assert.equal(requirements.isUploadedImage(value), false);
});
function media(overrides = {}) {
  const calls = [];
  let response = { info: () => ({ status: 200 }), text: async () => "" };
  const native = {
    fs: { stat: async () => ({ size: "2048" }) },
    wrap: (file) => `wrapped:${file}`,
    config: (options) => ({
      fetch: async (...args) => {
        calls.push({ options, args });
        return response;
      },
    }),
  };
  const network = {
    inspectionJson: async (endpoint, options) => {
      calls.push({ endpoint, options });
      return { url: "https://bucket/photo?signature=secret", key: "car/photo" };
    },
    newRequestId: () => "request-1",
    reportPhotoFailure: async (details) => calls.push({ reported: details }),
    logFailure: (details) => calls.push({ failure: details }),
    networkError: (details) =>
      Object.assign(new Error("Upload failed"), details),
    safeEndpoint: (url) => url.split("?")[0],
  };
  const picker = {
    launchCamera: async () => ({
      assets: [{ uri: "file:///photo.jpg", type: "image/jpeg" }],
    }),
    launchImageLibrary: async () => ({
      assets: [{ uri: "file:///gallery.png", type: "image/png" }],
    }),
  };
  const rn = {
    Platform: { OS: "ios" },
    PermissionsAndroid: {
      PERMISSIONS: { CAMERA: "camera" },
      RESULTS: { GRANTED: "granted" },
      request: async () => "granted",
    },
  };
  Object.assign(native, overrides.native);
  Object.assign(network, overrides.network);
  Object.assign(picker, overrides.picker);
  Object.assign(rn, overrides.rn);
  return {
    api: load("inspectionMedia", {
      "react-native-blob-util": native,
      "react-native": rn,
      "react-native-image-picker": picker,
      "./inspectionNetwork": network,
    }),
    calls,
    native,
    picker,
    rn,
    setResponse: (value) => (response = value),
  };
}
test("gallery uses actual PNG bytes/type and streams with a timeout", async () => {
  const { api, calls } = media();
  const [asset] = await api.pickInspectionPhotos("gallery");
  assert.equal(await api.uploadInspectionPhoto(asset), "car/photo");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    fileType: "image/png",
    fileSize: 2048,
  });
  assert.equal(calls[1].args[0], "PUT");
  assert.equal(calls[1].args[2]["Content-Type"], "image/png");
  assert.equal(calls[1].args[3], "wrapped:/gallery.png");
  assert.equal(calls[1].options.timeout, 120000);
  assert.equal(calls[1].args[2].Authorization, undefined);
});
test("camera handles Android permission denial before opening the camera", async () => {
  const { api } = media({
    rn: {
      Platform: { OS: "android" },
      PermissionsAndroid: {
        PERMISSIONS: { CAMERA: "camera" },
        RESULTS: { GRANTED: "granted" },
        request: async () => "denied",
      },
    },
  });
  await assert.rejects(
    api.pickInspectionPhotos("camera"),
    /permission is denied/,
  );
});
test("picker cancellation is quiet, while permission and unreadable-photo failures are explicit", async () => {
  const { api, picker } = media();
  picker.launchImageLibrary = async () => ({ didCancel: true });
  assert.deepEqual(await api.pickInspectionPhotos("gallery"), []);
  picker.launchImageLibrary = async () => ({ errorCode: "permission" });
  await assert.rejects(api.pickInspectionPhotos("gallery"), /denied/);
  picker.launchImageLibrary = async () => ({ assets: [{}] });
  await assert.rejects(
    api.pickInspectionPhotos("gallery"),
    /No readable photo/,
  );
});
test("size and encoding checks fail before requesting an upload URL", async () => {
  const { api, calls, native } = media();
  await assert.rejects(
    api.uploadInspectionPhoto({ uri: "file:///photo.unknown" }),
    /format/,
  );
  native.fs.stat = async () => ({ size: String(21 * 1024 * 1024) });
  await assert.rejects(
    api.uploadInspectionPhoto({ uri: "file:///photo.jpg" }),
    /exceeds 20 MB/,
  );
  native.fs.stat = async () => ({ size: "0" });
  await assert.rejects(
    api.uploadInspectionPhoto({ uri: "file:///photo.jpg" }),
    /empty/,
  );
  assert.equal(calls.filter((call) => call.endpoint || call.args).length, 0);
});
test("native camera extension infers HEIC, and Android content URI is preserved", async () => {
  const { api, calls } = media();
  assert.equal(api.photoType({ uri: "file:///camera.HEIC" }), "image/heic");
  await api.uploadInspectionPhoto({
    uri: "content://provider/image/1",
    type: "image/jpeg",
    fileSize: 2048,
  });
  assert.equal(calls[1].args[3], "wrapped:content://provider/image/1");
});
test("storage 403 exposes full response diagnostics without retrying", async () => {
  const { api, calls, setResponse } = media();
  setResponse({
    info: () => ({ status: 403 }),
    text: async () => "<Error>SignatureDoesNotMatch</Error>",
  });
  await assert.rejects(
    api.uploadInspectionPhoto({ uri: "file:///photo.jpg" }),
    { status: 403 },
  );
  const failure = calls.find((call) => call.failure).failure;
  assert.equal(failure.responseBody, "<Error>SignatureDoesNotMatch</Error>");
  assert.equal(failure.endpoint, "https://bucket/photo");
  assert.equal(calls.filter((call) => call.args).length, 1);
});
test("storage retries an interrupted PUT to the same key", async () => {
  let attempts = 0;
  const { api, calls } = media({
    native: {
      config: () => ({
        fetch: async () => {
          if (++attempts === 1) throw new Error("Network request failed");
          return { info: () => ({ status: 200 }) };
        },
      }),
    },
  });
  assert.equal(
    await api.uploadInspectionPhoto({ uri: "file:///photo.jpg" }),
    "car/photo",
  );
  assert.equal(attempts, 2);
  assert.equal(calls.filter((call) => call.endpoint).length, 1);
});
function network() {
  const instance = {
    interceptors: { request: { use() {} }, response: { use() {} } },
  };
  return load("inspectionNetwork", {
    axios: { create: () => instance },
    "@react-native-async-storage/async-storage": {
      getItem: async () => "session-token",
    },
    "./config": "https://api.example.com",
  });
}
test("API requests include session and correlation headers and return unread response", async () => {
  const api = network();
  const previous = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, "https://api.example.com/inspections");
      assert.equal(options.headers.Authorization, "Bearer session-token");
      assert.ok(options.headers["X-Request-ID"]);
      assert.equal(options.method, "POST");
      return new Response('{"saved":true}', {
        status: 201,
        headers: { "X-Request-ID": "server-1" },
      });
    };
    assert.deepEqual(
      await api.inspectionJson("/inspections", { method: "POST", body: "{}" }),
      { saved: true },
    );
  } finally {
    global.fetch = previous;
  }
});
test("API error body and server request ID survive without reading a response twice", async () => {
  const api = network();
  const previous = global.fetch;
  const previousError = console.error;
  const logs = [];
  try {
    console.error = (...args) => logs.push(args);
    global.fetch = async () =>
      new Response('{"message":["Required photo missing"]}', {
        status: 400,
        headers: { "X-Request-ID": "server-1" },
      });
    await assert.rejects(
      api.inspectionJson("/inspections", { method: "POST" }),
      (error) =>
        error.status === 400 &&
        error.requestId === "server-1" &&
        error.message.includes("Required photo missing"),
    );
    assert.equal(
      logs[0][1].responseBody,
      '{"message":["Required photo missing"]}',
    );
    assert.equal(logs[0][1].method, "POST");
  } finally {
    global.fetch = previous;
    console.error = previousError;
  }
});
test("timeout and network loss give an actionable error and keep submission untouched", async () => {
  const api = network();
  const previous = global.fetch;
  const previousError = console.error;
  try {
    console.error = () => {};
    global.fetch = async () => {
      throw new TypeError("Network request failed");
    };
    await assert.rejects(
      api.inspectionJson("/inspections"),
      /Check your connection/,
    );
    global.fetch = async (_, options) =>
      new Promise((resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(Object.assign(new Error("Aborted"), { name: "AbortError" })),
        ),
      );
    await assert.rejects(
      api.inspectionJson("/inspections", { timeout: 5 }),
      /timeout/,
    );
  } finally {
    global.fetch = previous;
    console.error = previousError;
  }
});
test("diagnostics redact credentials and signed URL queries", () => {
  const api = network();
  assert.deepEqual(
    api.sanitizeLog({
      token: "secret",
      response: "https://bucket/photo?signature=secret",
      nested: { password: "secret" },
    }),
    {
      token: "[REDACTED]",
      response: "https://bucket/photo?[REDACTED]",
      nested: { password: "[REDACTED]" },
    },
  );
});
test("actual review payload is stable across retries and preserves all photos and damages", () => {
  const { buildSubmissionPayload } = load("inspectionSubmission", {
    "./inspectionRequirements": requirements,
  });
  const inspection = {
    vin: "TESTVIN12345678901",
    make: "Test",
    model: "Model",
    year: 2026,
    registrationPlate: "TEST",
    images: Object.fromEntries(
      requirements.VEHICLE_IMAGE_KEYS.map((key) => [
        key,
        { original: `car/${key}.jpg` },
      ]),
    ),
    frontWheelDiameter: 24,
    rearWheelDiameter: "23 Inch",
    odometer: "54000",
    keysPresent: "2",
    buildDate: "11/2026",
    registrationExpiry: "01/12/2027",
    serviceBookPresent: "Yes",
    serviceHistoryPresent: "No",
    bookImages: [{ key: "car/book.png" }],
    damages: [
      {
        key: "car/damage.jpg",
        description: "Dent",
        severity: "minor",
        repairRequired: true,
      },
    ],
  };
  const first = buildSubmissionPayload(inspection, "tech@example.com");
  assert.equal(
    JSON.stringify(first),
    JSON.stringify(buildSubmissionPayload(inspection, "tech@example.com")),
  );
  assert.equal(first.frontWheelDiameter, "24 Inch");
  assert.equal(first.rearWheelDiameter, "23 Inch");
  assert.equal(first.year, "2026");
  assert.equal(first.odometer, 54000);
  assert.equal(first.mileAge, 54000);
  assert.equal(first.registrationExpiry, "2027-12-01");
  assert.equal(first.buildDate, "2026-11-01");
  assert.equal(first.lastServiceDate, undefined);
  assert.equal(first.inspectorEmail, "tech@example.com");
  assert.deepEqual(first.bookImages, ["car/book.png"]);
  assert.deepEqual(first.damages[0], {
    damageImage: "car/damage.jpg",
    damageDescription: "Dent",
    damageSeverity: "Minor",
    repairRequired: "Yes",
  });
  for (const key of requirements.VEHICLE_IMAGE_KEYS)
    assert.equal(first[key].original, `car/${key}.jpg`);
  assert.throws(() => buildSubmissionPayload(inspection), /sign in again/);
  assert.throws(
    () =>
      buildSubmissionPayload(
        { ...inspection, bookImages: [{ key: "file:///book.jpg" }] },
        "tech@example.com",
      ),
    /not been uploaded/,
  );
});
test("real iOS gallery JPEG metadata uploads with canonical JPEG MIME", async () => {
  const { api, picker, calls } = media();
  picker.launchImageLibrary = async () => ({
    assets: [
      {
        uri: "file:///gallery.JPG",
        fileName: "gallery.JPG",
        type: "image/jpg",
        fileSize: 2048,
      },
    ],
  });
  const [asset] = await api.pickInspectionPhotos("gallery");
  assert.equal(await api.uploadInspectionPhoto(asset), "car/photo");
  assert.equal(JSON.parse(calls[0].options.body).fileType, "image/jpeg");
  assert.equal(calls[1].args[2]["Content-Type"], "image/jpeg");
});
test("gallery MIME aliases, generic metadata, and filenames are normalized safely", () => {
  const { api } = media();
  for (const type of [
    "image/jpg",
    "IMAGE/JPEG",
    "image/jpeg; charset=binary",
    "public.jpeg",
    "jpeg",
  ])
    assert.equal(api.photoType({ type }), "image/jpeg");
  assert.equal(
    api.photoType({
      type: "application/octet-stream",
      fileName: "IMG_123.PNG",
      uri: "content://provider/1",
    }),
    "image/png",
  );
  assert.equal(
    api.photoType({ fileName: "IMG.HEIC", uri: "file:///temporary" }),
    "image/heic",
  );
  assert.throws(
    () => api.photoType({ type: "image/gif", uri: "file:///not-a-jpeg.jpg" }),
    /unsupported/,
  );
});
test("known server service failures reach the user without being mistaken for expired login", () => {
  const api = network();
  const body = JSON.stringify({
    code: "AI_BILLING_LIMIT",
    message:
      "Inspection rating is unavailable because its service account has reached its credit or spending limit.",
  });
  const error = api.networkError({
    status: 503,
    body,
    requestId: "billing-123",
    stage: "Inspection rating",
  });
  assert.match(error.message, /credit or spending limit/);
  assert.match(error.message, /billing-123/);
  assert.doesNotMatch(error.message, /session has expired/);
  const unknown = api.networkError({
    status: 500,
    body: JSON.stringify({ message: "private internal stack trace" }),
    requestId: "unknown",
  });
  assert.doesNotMatch(unknown.message, /private internal stack trace/);
});
test("submission accepts no photos or any subset without requiring AI analysis", () => {
  const images = Object.fromEntries(
    requirements.VEHICLE_IMAGE_KEYS.map((key) => [
      key,
      { original: `car/${key}.jpg` },
    ]),
  );
  assert.deepEqual(requirements.inspectionPhotoIssues({ images }), []);
  const { buildSubmissionPayload } = load("inspectionSubmission", {
    "./inspectionRequirements": requirements,
  });
  const payload = buildSubmissionPayload(
    { images, vin: "TEST" },
    "tech@example.com",
  );
  assert.deepEqual(payload.bookImages, []);
  assert.deepEqual(payload.damages, []);
  for (const key of requirements.OPTIONAL_IMAGE_KEYS)
    assert.equal(payload[key], undefined);
  for (const key of requirements.VEHICLE_IMAGE_KEYS) {
    const partial = buildSubmissionPayload(
      { images: { ...images, [key]: null } },
      "tech@example.com",
    );
    assert.equal(partial[key], undefined);
    const single = buildSubmissionPayload(
      { images: { [key]: images[key] } },
      "tech@example.com",
    );
    assert.equal(single[key].original, `car/${key}.jpg`);
  }
  const empty = buildSubmissionPayload({}, "tech@example.com");
  for (const key of [...requirements.VEHICLE_IMAGE_KEYS, ...requirements.OPTIONAL_IMAGE_KEYS])
    assert.equal(empty[key], undefined);
});
test("new submissions omit missing nested photos while edits explicitly clear them", () => {
  const { buildSubmissionPayload } = load("inspectionSubmission", {
    "./inspectionRequirements": requirements,
  });
  const inspection = {
    images: {
      frontImage: "car/front.jpg",
      leftImage: { original: "car/left.jpg", damages: [] },
    },
  };
  for (const _id of [undefined, "existing-inspection"]) {
    const body = JSON.parse(JSON.stringify(buildSubmissionPayload(
      { ...inspection, _id },
      "tech@example.com",
    )));
    assert.deepEqual(body.frontImage, { original: "car/front.jpg", damages: [] });
    assert.deepEqual(body.leftImage, { original: "car/left.jpg", damages: [] });
    for (const key of [...requirements.VEHICLE_IMAGE_KEYS, ...requirements.OPTIONAL_IMAGE_KEYS]) {
      if (key === "frontImage" || key === "leftImage") continue;
      if (_id) assert.equal(body[key], null);
      else assert.equal(Object.hasOwn(body, key), false, key);
    }
  }
});
test("optional photos may be absent but incomplete attachments and damage entries cannot be submitted", () => {
  const images = Object.fromEntries(
    requirements.VEHICLE_IMAGE_KEYS.map((key) => [
      key,
      { original: `car/${key}.jpg` },
    ]),
  );
  for (const value of [
    "file:///local.jpg",
    "content://image/1",
    "ph://1",
    "blob:local",
    "data:image/jpeg;base64,abc",
    { original: 123 },
    {},
  ])
    assert.equal(requirements.isUploadedImage(value), false);
  assert.ok(
    requirements
      .inspectionPhotoIssues({
        images,
        bookImages: [{ key: "file:///book.jpg" }],
      })
      .some((issue) => issue.field === "bookImages"),
  );
  assert.ok(
    requirements
      .inspectionPhotoIssues({
        images,
        damages: [{ key: "car/damage.jpg", description: "   " }],
      })
      .some((issue) => issue.field === "damages"),
  );
  assert.ok(
    requirements
      .inspectionPhotoIssues({ images, damages: [{ description: "Dent" }] })
      .some((issue) => issue.field === "damages"),
  );
  assert.deepEqual(
    requirements.inspectionPhotoIssues({
      images: { ...images, engineImage: { original: "car/engine.jpg" } },
      bookImages: ["car/book.jpg"],
      damages: [{ key: "car/damage.jpg", description: "Dent" }],
    }),
    [],
  );
});
test("network failure logs capture request details and redact credentials", async () => {
  const api = network(),
    oldFetch = global.fetch,
    oldError = console.error,
    logs = [];
  try {
    console.error = (...args) => logs.push(args);
    global.fetch = async () =>
      new Response('{"message":"invalid photo"}', { status: 400 });
    await assert.rejects(
      api.inspectionJson("/inspections", {
        method: "POST",
        body: JSON.stringify({
          frontImage: { original: "car/front.jpg" },
          password: "secret",
        }),
      }),
    );
    const entry = logs[0][1];
    assert.equal(entry.request.headers.Authorization, "[REDACTED]");
    assert.equal(entry.request.body.password, "[REDACTED]");
    assert.equal(entry.request.body.frontImage.original, "car/front.jpg");
    assert.match(entry.responseBody, /invalid photo/);
  } finally {
    global.fetch = oldFetch;
    console.error = oldError;
  }
});
