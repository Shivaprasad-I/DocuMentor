import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = process.cwd();
const angularBrowserDist = resolve(rootDir, 'dist/docu-mentor/browser');
const extDist = resolve(rootDir, 'dist/docu-mentor-extension');
const esbuildBin = resolve(rootDir, 'node_modules/.bin/esbuild');
const isWatch = process.argv.includes('--watch');

function copyStaticExtensionFiles() {
  if (!existsSync(angularBrowserDist)) return;
  mkdirSync(extDist, { recursive: true });
  cpSync(angularBrowserDist, extDist, { recursive: true });
  cpSync(
    resolve(rootDir, 'extension/manifest.json'),
    resolve(extDist, 'manifest.json'),
  );
}

if (!isWatch) {
  console.log('1/3 Building Angular Side Panel app (MV3 CSP-safe)...');
  execFileSync('npx', ['ng', 'build', '--configuration', 'extension'], {
    cwd: rootDir,
    stdio: 'inherit',
  });

  if (!existsSync(angularBrowserDist)) {
    throw new Error(`Expected Angular build output at ${angularBrowserDist}`);
  }

  console.log('2/3 Assembling dist/docu-mentor-extension...');
  rmSync(extDist, { recursive: true, force: true });
  copyStaticExtensionFiles();

  console.log('3/3 Bundling background.js and content-script.js...');
  for (const entry of ['background.ts', 'content-script.ts']) {
    const outName = entry.replace(/\.ts$/, '.js');
    execFileSync(
      esbuildBin,
      [
        resolve(rootDir, 'extension', entry),
        '--bundle',
        '--format=iife',
        '--target=chrome116',
        '--minify',
        `--outfile=${resolve(extDist, outName)}`,
      ],
      { cwd: rootDir, stdio: 'inherit' },
    );
  }

  console.log(`\nExtension ready at: ${extDist}`);
  console.log(
    'Load it in Chrome/Edge via chrome://extensions -> Developer mode -> Load unpacked.',
  );
} else {
  console.log('Starting watch mode for DocuMentor extension...');
  rmSync(extDist, { recursive: true, force: true });
  mkdirSync(extDist, { recursive: true });
  cpSync(
    resolve(rootDir, 'extension/manifest.json'),
    resolve(extDist, 'manifest.json'),
  );

  const ngWatch = spawn(
    'npx',
    ['ng', 'build', '--configuration', 'extension', '--watch'],
    { cwd: rootDir, stdio: ['ignore', 'pipe', 'inherit'] },
  );

  ngWatch.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    if (text.includes('Application bundle generation complete')) {
      copyStaticExtensionFiles();
      console.log('[watch:extension] Synced Angular build -> dist/docu-mentor-extension');
    }
  });

  const esbuildProcs = ['background.ts', 'content-script.ts'].map((entry) => {
    const outName = entry.replace(/\.ts$/, '.js');
    return spawn(
      esbuildBin,
      [
        resolve(rootDir, 'extension', entry),
        '--bundle',
        '--format=iife',
        '--target=chrome116',
        '--sourcemap=inline',
        '--watch',
        `--outfile=${resolve(extDist, outName)}`,
      ],
      { cwd: rootDir, stdio: 'inherit' },
    );
  });

  const shutdown = () => {
    ngWatch.kill();
    for (const p of esbuildProcs) p.kill();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
