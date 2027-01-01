import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(path.join(distDir, 'styles'), { recursive: true });
fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });

// 1. Bundle & minify local ES modules + vendor Three.js
const result = await build({
  entryPoints: ['js/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  alias: {
    three: path.resolve('js/vendor/three.module.js')
  },
  write: false,
  banner: {
    js: '/* PIGEON SIM | Copyright (c) 2026 Ben Green. All Rights Reserved. */'
  }
});

const bundledJs = result.outputFiles[0].text;

// 2. Copy CSS stylesheets & compressed .m4a/.mp3 audio assets
for (const file of fs.readdirSync('styles')) {
  if (file.endsWith('.css')) {
    fs.copyFileSync(path.join('styles', file), path.join(distDir, 'styles', file));
  }
}

if (fs.existsSync(path.join('assets', 'dlg'))) {
  fs.mkdirSync(path.join(distDir, 'assets', 'dlg'), { recursive: true });
  for (const f of fs.readdirSync(path.join('assets', 'dlg'))) {
    if (/\.png$/i.test(f)) fs.copyFileSync(path.join('assets', 'dlg', f), path.join(distDir, 'assets', 'dlg', f));
  }
}
if (fs.existsSync(path.join('assets', 'panoramas'))) {
  fs.cpSync(path.join('assets', 'panoramas'), path.join(distDir, 'assets', 'panoramas'), { recursive: true });
}

for (const file of fs.readdirSync('assets')) {
  if (/\.(m4a|mp3|png|jpg|jpeg|webp|svg)$/i.test(file)) {
    fs.copyFileSync(path.join('assets', file), path.join(distDir, 'assets', file));
  }
}

// 3. Inline module bundle directly into dist/index.html so Intertune never hits .js MIME/hash issues
let html = fs.readFileSync('index.html', 'utf8');
html = html.replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
html = html.replace(
  /<script type="module" src="(?:\.\/)?js\/main\.js(?:\?[^"]*)?"><\/script>/,
  () => `<script type="module">\n${bundledJs}\n</script>`
);
fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');
if (fs.existsSync('favicon.png')) fs.copyFileSync('favicon.png', path.join(distDir, 'favicon.png'));
if (fs.existsSync('manifest.webmanifest')) fs.copyFileSync('manifest.webmanifest', path.join(distDir, 'manifest.webmanifest'));

// 4. Add .htaccess for proper audio/CSS MIME types on Apache/Intertune
fs.writeFileSync(
  path.join(distDir, '.htaccess'),
  `AddType text/css .css\nAddType image/svg+xml .svg\nAddType audio/mp4 .m4a\nAddType audio/mpeg .mp3\n\n<FilesMatch "\\.(html)$">\n  Header set Cache-Control "no-cache, no-store, must-revalidate"\n</FilesMatch>\n`,
  'utf8'
);

console.log(`Built self-contained dist/index.html successfully (${(html.length / 1024).toFixed(1)} KB)`);
