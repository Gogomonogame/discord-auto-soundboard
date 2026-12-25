const fs = require("fs");
const path = require("path");

const configPath = path.resolve("config/triggers.json");

function loadConfig() {
  return JSON.parse(fs.readFileSync(configPath, "utf8"));
}

function saveConfig(nextConfig) {
  const payload = JSON.stringify(nextConfig, null, 2) + "\n";
  const tmpPath = `${configPath}.tmp`;

  fs.writeFileSync(tmpPath, payload, "utf8");
  try {
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    if (err && (err.code === "EBUSY" || err.code === "EXDEV" || err.code === "EPERM")) {
      fs.writeFileSync(configPath, payload, "utf8");
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
      return;
    }
    throw err;
  }
}

module.exports = { configPath, loadConfig, saveConfig };