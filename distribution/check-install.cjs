const fs = require('node:fs')
const assert = require('node:assert/strict')
const build = fs.readFileSync(process.argv[2])
const installed = fs.readFileSync(process.argv[3])
// tauri-bundler 2.11.4 sets this one marker in the NSIS payload and then
// restores the original executable on disk. Check every byte of the payload.
const marker = build.indexOf('__TAURI_BUNDLE_TYPE_VAR_UNK')
assert.ok(marker >= 0, 'Tauri bundle marker not found')
build.write('__TAURI_BUNDLE_TYPE_VAR_NSS', marker, 'ascii')
assert.ok(build.equals(installed), 'Unexpected change to the installed application')
console.log('Verified NSIS payload against the build output')
