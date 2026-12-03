// Serve exactly the public Pages assets, with their real MIME types. Never send
// the index document for a missing script/style or an iframe URL.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assets = new Set(require('./public-assets.json'));
const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css'};
function publicServer({root = process.env.RF_PUBLIC_ROOT || path.join(__dirname, '..'), prefix = '/'} = {}) {
  return http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico' || pathname === prefix + 'favicon.ico') { res.writeHead(204); res.end(); return; }
    const asset = pathname.startsWith(prefix) ? (pathname.slice(prefix.length) || 'index.html') : '';
    if (!assets.has(asset)) { res.writeHead(404); res.end('Not found'); return; }
    const filename = path.join(root, asset);
    if (!fs.existsSync(filename)) { res.writeHead(404); res.end('Missing public asset'); return; }
    res.writeHead(200, {'Content-Type':types[path.extname(asset)]+'; charset=utf-8','X-Content-Type-Options':'nosniff'});
    res.end(fs.readFileSync(filename));
  });
}
async function startPublicServer(options = {}) {
  const server = publicServer(options);
  await new Promise((resolve,reject) => {server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  return {server,url:'http://127.0.0.1:'+server.address().port+(options.prefix || '/')};
}
module.exports = {publicServer,startPublicServer,assets};
