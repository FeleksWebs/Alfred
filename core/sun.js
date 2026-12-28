'use strict';
// Is it dark outside? Good to about half an hour, which is enough for dimming a ring.
const R = Math.PI / 180;
function dark(d = new Date(), lat = 52, lon = null) {
  const jan = new Date(d.getFullYear(), 0, 1), std = -Math.max(jan.getTimezoneOffset(), new Date(d.getFullYear(), 6, 1).getTimezoneOffset());
  if (lon === null) lon = std / 4; // the middle of the time zone
  const day = (d - jan) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365.25), eot = 9.87 * Math.sin(4 * Math.PI * (day - 81) / 364) - 7.53 * Math.cos(2 * Math.PI * (day - 81) / 364) - 1.5 * Math.sin(2 * Math.PI * (day - 81) / 364);
  const h = (d.getUTCHours() * 60 + d.getUTCMinutes() + lon * 4 + eot) / 4 - 180;
  return Math.sin(lat * R) * Math.sin(dec * R) + Math.cos(lat * R) * Math.cos(dec * R) * Math.cos(h * R) < Math.sin(-.83 * R);
}
module.exports = { dark };
