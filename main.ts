// Sandbox entrypoint: copies the bind receipt to /output/PREDICTED.json.
// The live bot (node/bot.mjs) runs outside the sandbox on the entrant's machine.
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('/output', { recursive: true });
copyFileSync(new URL('./PREDICTED.json', import.meta.url), '/output/PREDICTED.json');
console.log('PREDICTED.json copied to /output');
