import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
for (const file of ['index.html','app.mjs','client.mjs','attendance-tools.mjs','attendance-draft.mjs','attendance-refresh.mjs','config.mjs','style.css','recovery.html','recovery.mjs']) copyFileSync(file, 'dist/'+file);
const key = process.env.NIPPUR_PUBLIC_KEY || '';
if (key && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Invalid publishable key');
if (key) {
  const config = {enabled:true,origin:'https://nippur-production-pilot.vercel.app',key,attendanceWriteEnabled:false};
  writeFileSync('dist/config.mjs','export const productionConfig=Object.freeze('+JSON.stringify(config)+');\n');
}
