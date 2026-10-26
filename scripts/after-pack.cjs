// electron-builder drops node_modules and dot-folders from extraResources,
// so the Next.js standalone server is copied into resources/server here.
const fs = require('node:fs/promises');
const path = require('node:path');

exports.default = async function afterPack(context) {
  const src = path.join(context.packager.projectDir, '.next', 'standalone');
  const resources =
    context.electronPlatformName === 'darwin'
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(context.appOutDir, 'resources');
  const dest = path.join(resources, 'server');

  await fs.access(path.join(src, 'server.js'));
  await fs.rm(dest, { recursive: true, force: true });
  await fs.cp(src, dest, { recursive: true });
  console.log(`  • copied Next.js standalone server -> ${path.relative(context.packager.projectDir, dest)}`);
};
