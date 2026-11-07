const APP_URL = 'https://lelekanotes.vercel.app';
function sameApp(url, origin = APP_URL) {
  try { const value = new URL(url); return value.origin === new URL(origin).origin && !value.username && !value.password; }
  catch { return false; }
}
function externalUrl(url) {
  try { const value = new URL(url); return ['http:', 'https:'].includes(value.protocol) && !value.username && !value.password; }
  catch { return false; }
}
module.exports = { APP_URL, sameApp, externalUrl };
