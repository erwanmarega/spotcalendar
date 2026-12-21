const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const stage = fs.mkdtempSync(path.join(root, '.release-'));
const bundle = path.join(stage, 'bundle');
const archive = path.join(stage, 'spotcalendar.zip');
const run = (cmd, args, cwd = bundle) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const write = (name, value) => fs.writeFileSync(path.join(bundle, name), JSON.stringify(value, null, 2) + '\n');

try {
  fs.mkdirSync(bundle);
  const manifest = { ...require('../server/package.json'), overrides: require('../package.json').overrides };
  const { packages, lockfileVersion } = require('../package-lock.json');
  const standalone = { '': { name: manifest.name, ...packages.server } };
  for (const [key, entry] of Object.entries(packages)) {
    if (key.startsWith('node_modules/') && !entry.link) standalone[key] = entry;
    if (key.startsWith('server/node_modules/')) standalone[key.slice(7)] = entry;
  }
  write('package.json', manifest);
  write('package-lock.json', {
    name: manifest.name, version: manifest.version, lockfileVersion, requires: true, packages: standalone,
  });
  // Prune unused client packages without resolving new versions from the network.
  const flags = ['--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--workspaces=false'];
  run('npm', ['install', '--package-lock-only', ...flags]);
  run('npm', ['ci', '--dry-run', '--omit=dev', '--loglevel=error', ...flags]);
  run('npm', ['run', 'build', '-w', 'client', '--', '--outDir', path.join(bundle, 'front')], root);
  for (const name of ['server.js', 'db.js', 'routes', 'services', 'jobs', 'utils', 'scripts']) {
    fs.cpSync(path.join(root, 'server', name), path.join(bundle, name), {
      recursive: true,
      filter: (file) => {
        const stat = fs.lstatSync(file);
        return stat.isDirectory() || (stat.isFile() && file.endsWith('.js'));
      },
    });
  }
  run('zip', ['-q', '-X', '-r', archive, '.', '-x', '*.DS_Store', '*/.env*', '*.db', '*.db-*']);
  fs.renameSync(archive, path.join(root, 'spotcalendar.zip'));
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
