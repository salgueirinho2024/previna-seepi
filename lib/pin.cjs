const { scryptSync, timingSafeEqual } = require("node:crypto");

function verifyPin(pin, credential) {
  if (typeof pin !== "string" || !/^\d{8,12}$/.test(pin) ||
      typeof credential !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(credential)) {
    return false;
  }
  const [salt, hash] = credential.split(":");
  return timingSafeEqual(scryptSync(pin, salt, 64), Buffer.from(hash, "hex"));
}

module.exports = { verifyPin };
