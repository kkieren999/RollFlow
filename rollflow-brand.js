/* School identity may add a divider accent to RollFlow's fixed navy chrome. */
(function (root) {
 'use strict';
 const chrome = '#172C3D';
 const hex = /^#[\da-f]{6}$/i;

 function luminance(colour) {
  const channels = [1, 3, 5].map(offset => {
   const srgb = parseInt(colour.slice(offset, offset + 2), 16) / 255;
   return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
 }

 function contrast(a, b) {
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
 }

 function schoolAccent(value) {
  const colour = typeof value === 'string' ? value.trim() : '';
  return hex.test(colour) && contrast(colour, chrome) >= 3 ? colour.toUpperCase() : '';
 }

 function applySchoolAccent(element, value) {
  const colour = schoolAccent(value);
  if (colour) element.style.setProperty('--rf-school-trim', colour);
  else element.style.removeProperty('--rf-school-trim');
 }

 const api = Object.freeze({contrast, schoolAccent, applySchoolAccent});
 if (typeof module !== 'undefined' && module.exports) module.exports = api;
 else root.RollFlowBrand = api;
})(typeof window === 'undefined' ? globalThis : window);
