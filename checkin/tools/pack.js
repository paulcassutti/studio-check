/* Builds the single HTML file Apps Script serves, and copies logic.js
   to Logic.gs. Run: node checkin/tools/pack.js
   Pass --check to fail when the packed files are stale. */
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var scriptRoot = path.join(root, 'apps-script');
var logic = fs.readFileSync(path.join(root, 'logic.js'), 'utf8');
var app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');

function guard(source) {
  return source.replace(/<\/script/gi, '<\\/script');
}

var html = '<!DOCTYPE html>\n' +
  '<html lang="en">\n<head>\n' +
  '<meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
  '<meta name="robots" content="noindex">\n' +
  '<meta name="theme-color" content="#DD1D8A">\n' +
  '<title>Pro Check-In</title>\n' +
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
  '<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800&display=swap" rel="stylesheet">\n' +
  '<style>\n' + css + '\n</style>\n</head>\n<body>\n' +
  '<div id="app"></div>\n' +
  '<script>\n' + guard(logic) + '\n</script>\n' +
  '<script>\n' + guard(app) + '\n</script>\n' +
  '</body>\n</html>\n';

var logicGs = logic;
var indexPath = path.join(scriptRoot, 'Index.html');
var logicPath = path.join(scriptRoot, 'Logic.gs');

if (process.argv.indexOf('--check') !== -1) {
  var indexOk = fs.existsSync(indexPath) && fs.readFileSync(indexPath, 'utf8') === html;
  var logicOk = fs.existsSync(logicPath) && fs.readFileSync(logicPath, 'utf8') === logicGs;
  if (!indexOk || !logicOk) {
    console.error('Packed Apps Script files are stale. Run node checkin/tools/pack.js');
    process.exit(1);
  }
  console.log('pack check ok');
  process.exit(0);
}

fs.writeFileSync(indexPath, html);
fs.writeFileSync(logicPath, logicGs);
console.log('packed Index.html and Logic.gs');
