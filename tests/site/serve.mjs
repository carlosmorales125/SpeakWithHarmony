// Serves the built site the way Cloudflare Pages does, with the headers of `_headers`, and stands
// in for the email API.
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const dist = resolve('site/dist');
const TYPES = {
  ...{ '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' },
  ...{ '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' },
  ...{ '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain' },
};
const rules = readFileSync(join(dist, '_headers'), 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .reduce((all, line) => {
    if (!line.startsWith(' ')) all.push({ path: line, headers: [] });
    else if (!line.trim().startsWith('!')) {
      all.at(-1).headers.push(line.trim().split(/: (.*)/s).slice(0, 2));
    }
    return all;
  }, []);
const matches = (pattern, path) =>
  new RegExp(`^${pattern.replaceAll('.', '\\.').replaceAll('*', '.*')}$`).test(path);

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname === '/test-email/signup') {
    let body = '';
    request.on('data', (part) => (body += part));
    request.on('end', () => {
      const { turnstile, source } = JSON.parse(body);
      response.statusCode = turnstile && source === 'site' ? 200 : 403;
      response.end('{}');
    });
    return;
  }
  for (const { path, headers } of rules) {
    // `upgrade-insecure-requests` would send this plain server's own files to https.
    for (const [name, value] of matches(path, pathname) ? headers : []) {
      response.setHeader(name, value.replace('; upgrade-insecure-requests', ''));
    }
  }
  let file = join(dist, normalize(pathname));
  if (!extname(file)) file = join(file, 'index.html');
  if (!file.startsWith(dist) || !existsSync(file)) {
    response.statusCode = 404;
    file = join(dist, '404.html');
  }
  response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(response);
}).listen(4329, '127.0.0.1');
