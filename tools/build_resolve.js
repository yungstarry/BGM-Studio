/* Builds the DaVinci Resolve extension out of the website and the "resolve" folder.
     node tools/build_resolve.js             makes dist/BGM Studio, a folder that works on any computer with Resolve Studio
     node tools/build_resolve.js --install   also puts it into Resolve on this computer, linked to this project folder:
                                             after that, changes to the website or to resolve/ need no new install */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), ID = 'com.bgmstudio.resolve';
const mac = process.platform === 'darwin', support = mac ? '/Library/Application Support/Blackmagic Design/DaVinci Resolve' : path.join(process.env.PROGRAMDATA || 'C:/ProgramData', 'Blackmagic Design', 'DaVinci Resolve', 'Support');
const SHELL = ['main.js', 'manifest.xml', 'package.json'], SITE = ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons', 'samples'], PAGE = ['app.js', 'bridge.js', 'sounds.js', 'projects.js', 'cursor.js', 'hands.ps1', 'preload.js', 'page.js', 'page.css', 'levels.js', 'levels.css', 'cleanup.js', 'cleanup.css', 'library.js', 'alone.js', 'own.js', 'own-page.js', 'own-page.css', 'current.lua', 'levels.lua'];

function build(dir) {
  const mine = path.join(dir, 'manifest.xml'); // only ever clears a folder that is this extension
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) { if (!fs.existsSync(mine) || !fs.readFileSync(mine, 'utf8').includes(ID)) throw new Error(`${dir} holds something else. Nothing was changed.`); fs.rmSync(path.join(dir, 'site'), { recursive: true, force: true }); }
  fs.mkdirSync(path.join(dir, 'site', 'resolve'), { recursive: true });
  for (const f of SHELL) fs.copyFileSync(path.join(root, 'resolve', f), path.join(dir, f));
  for (const f of SITE) fs.cpSync(path.join(root, f), path.join(dir, 'site', f), { recursive: true });
  for (const f of PAGE) fs.copyFileSync(path.join(root, 'resolve', f), path.join(dir, 'site', 'resolve', f));
  fs.writeFileSync(path.join(dir, 'INSTALL.txt'), `BGM Studio for DaVinci Resolve Studio (not the free version), on Windows or Mac

1. Close DaVinci Resolve.
2. Copy this whole folder into Resolve's plugin folder:
   Windows  %PROGRAMDATA%\\Blackmagic Design\\DaVinci Resolve\\Support\\Workflow Integration Plugins\\
   Mac      /Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/
3. Open Resolve, then Workspace > Workflow Integrations > BGM Studio.

If it says it can't connect: copy WorkflowIntegration.node from your own Resolve
(Help > Documentation > Developer, then Workflow Integrations > Examples > SamplePlugin) over the one in this folder.
`);
  // the module that connects to Resolve comes with Resolve and has to fit its version
  const link = path.join(support, 'Developer', 'Workflow Integrations', 'Examples', 'SamplePlugin', 'WorkflowIntegration.node'), has = fs.existsSync(link);
  if (has) fs.copyFileSync(link, path.join(dir, 'WorkflowIntegration.node'));
  let n = 0, size = 0; (function count(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) count(p); else { n++; size += fs.statSync(p).size; } } })(dir);
  console.log(`${dir}\n  ${n} files, ${(size / 1048576).toFixed(0)} MB${has ? '' : '\n  WorkflowIntegration.node is missing: DaVinci Resolve Studio was not found here'}`);
}

if (process.argv.includes('--install')) {
  const plugins = path.join(support, 'Workflow Integration Plugins'); if (!fs.existsSync(support)) throw new Error('DaVinci Resolve was not found on this computer.');
  const dir = path.join(plugins, ID); build(dir);
  fs.writeFileSync(path.join(dir, 'source.json'), JSON.stringify({ folder: path.resolve(root) }));
  console.log(`  linked to ${path.resolve(root)}\nRestart DaVinci Resolve, then open Workspace > Workflow Integrations > BGM Studio.`);
} else build(path.join(root, 'dist', 'BGM Studio'));
