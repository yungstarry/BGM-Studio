/* What Resolve starts. The whole app lives in a folder called "site": the website's own files plus the "resolve" folder.
   source.json can point to the project folder instead. Then an improvement to the website is in the extension the next
   time it is opened, without installing anything again. If that folder is gone, the copy in here is used. */
'use strict';
const fs = require('fs'), path = require('path');

function siteFolder() {
  const whole = (dir) => ['index.html', 'js/studio.js', 'resolve/app.js'].every((f) => fs.existsSync(path.join(dir, f)));
  try { const { folder } = JSON.parse(fs.readFileSync(path.join(__dirname, 'source.json'), 'utf8')); if (folder && whole(folder)) return folder; } catch (e) { /* no pointer: the copy is used */ }
  return path.join(__dirname, 'site');
}
const site = siteFolder();
require(path.join(site, 'resolve', 'app.js'))({ site, plugin: __dirname });
