// electron-builder afterPack hook: gives the packaged Mac app a valid ad-hoc
// signature. Without one, Apple Silicon Macs report a downloaded copy as
// "damaged". Not tied to any Apple developer account, so a first launch still
// needs right-click > Open (or System Settings > Privacy & Security > Open Anyway).
const { execFileSync } = require("child_process");
const path = require("path");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], { stdio: "inherit" });
};
