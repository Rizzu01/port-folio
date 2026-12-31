import { cpSync } from "node:fs";
for (const name of ["face_detection", "selfie_segmentation"]) {
  cpSync("node_modules/@mediapipe/" + name, "public/image-runtime/" + name, {
    recursive: true,
  });
}
