const { execFile } = require('node:child_process');
// Fixed Windows shortcut only. No page-supplied commands, text or file paths.
const script = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class LelekaVoiceKeys { [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra); }'; [LelekaVoiceKeys]::keybd_event(0x5B,0,0,[UIntPtr]::Zero); [LelekaVoiceKeys]::keybd_event(0x48,0,0,[UIntPtr]::Zero); [LelekaVoiceKeys]::keybd_event(0x48,0,2,[UIntPtr]::Zero); [LelekaVoiceKeys]::keybd_event(0x5B,0,2,[UIntPtr]::Zero)`;
function startWindowsDictation() {
  if (process.platform !== 'win32') return Promise.reject(new Error('Windows only'));
  return new Promise((resolve, reject) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, timeout: 10000 }, error => error ? reject(error) : resolve({ ok: true })));
}
module.exports = { startWindowsDictation };
