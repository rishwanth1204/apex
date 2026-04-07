const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/;

function isNonEmptyString(value, { min = 1, max = 120 } = {}) {
  return (
    typeof value === "string" &&
    value.trim().length >= min &&
    value.trim().length <= max
  );
}

function isOptionalString(value, { max = 1000 } = {}) {
  if (value === undefined || value === null) return true;
  return typeof value === "string" && value.length <= max;
}

function isEmail(value) {
  return typeof value === "string" && EMAIL_RE.test(value.trim());
}

function isIntegerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function isPositiveInt(value) {
  return Number.isInteger(value) && value > 0;
}

function parsePositiveInt(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isHexColor(value) {
  return typeof value === "string" && HEX_COLOR_RE.test(value);
}

function badRequest(res, error) {
  return res.status(400).json({ error });
}

module.exports = {
  isNonEmptyString,
  isOptionalString,
  isEmail,
  isIntegerInRange,
  isPositiveInt,
  parsePositiveInt,
  isHexColor,
  badRequest,
};
