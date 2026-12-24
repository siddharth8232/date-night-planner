// Phone numbers (spec §3): stored with the country code (8–15 digits); login compares the last 10 digits.
export function digits(input) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  return d;
}

export function storedPhone(input) {
  const d = digits(input);
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

export function phoneKey(d) {
  return d.length >= 10 ? d.slice(-10) : d;
}

// Login match: the last 10 digits of what was typed equal the stored number's.
export function samePhone(input, stored) {
  const key = phoneKey(digits(input));
  return Boolean(key) && phoneKey(stored) === key;
}
