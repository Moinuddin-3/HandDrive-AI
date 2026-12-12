export async function startCamera(videoElement, cameraConfig, deviceId = "") {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("This browser cannot access the camera. Please use Chrome or Edge.");
  }

  const videoConstraints = {
    width: { ideal: cameraConfig.width },
    height: { ideal: cameraConfig.height },
    frameRate: { ideal: cameraConfig.frameRate },
  };
  if (deviceId) {
    videoConstraints.deviceId = { exact: deviceId };
  } else {
    videoConstraints.facingMode = "user";
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false,
  });

  // Set the listener BEFORE attaching the stream so we never miss the event.
  const metadataReady = new Promise((resolve) => {
    videoElement.onloadedmetadata = () => resolve();
  });
  videoElement.srcObject = stream;
  await metadataReady;
  await videoElement.play();

  return stream;
}

export function stopCamera(stream, videoElement) {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  videoElement.srcObject = null;
}

// Camera names are only available after the user allows camera access.
export async function listCameras() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === "videoinput");
}

export function describeCameraError(error) {
  switch (error && error.name) {
    case "NotAllowedError":
      return "Camera permission was blocked. Click the camera icon in the address bar, choose Allow, then press Start camera again. Also check Windows Settings > Privacy & security > Camera.";
    case "NotFoundError":
      return "No camera was found. Plug in a webcam or check that your laptop camera is enabled.";
    case "NotReadableError":
      return "Another app (Zoom, Teams, Camera app, another tab) is using the camera. Close it and try again.";
    case "OverconstrainedError":
      return "This camera does not support the requested size or is no longer available. Try another camera, or lower width and height in src/config.js.";
    default:
      return (error && error.message) || "Unknown camera error.";
  }
}
