// build/electron-builder.cjs
module.exports = {
  appId: 'com.yourco.yourapp',
  productName: 'YourApp',
  directories: {
    output: 'release',
    buildResources: 'resources', // put icons here (icon.icns/.ico/.png)
  },
  files: [
    'package.json',
    { from: 'dist', to: 'dist', filter: ['**/*', '!**/*.map'] },
    '!**/node_modules/.cache/**',
  ],
  extraMetadata: {
    // ensure runtime entry is the built main file
    main: 'dist/main/index.js',
  },
  asar: true,
  // Ensure native .node files are unpacked so Node can dlopen them
  asarUnpack: ['**/*.node'],
  npmRebuild: true, // let electron-builder rebuild native deps for the Electron ABI
  // ---- Targets per OS ----
  mac: {
    target: [{ target: 'dmg', arch: ['x64', 'arm64'] }], // build both if you're on a Mac; produces separate DMGs
    category: 'public.app-category.developer-tools',
    // For unsigned local builds you can omit hardened/notarize; add later when you want to ship
    // hardenedRuntime: true,
    // entitlements: "build/entitlements.mac.plist",
    // entitlementsInherit: "build/entitlements.mac.plist"
  },
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
  },
  linux: {
    target: ['AppImage', 'deb'],
    category: 'Utility',
    maintainer: 'you@example.com',
  },
  // never auto-publish; change when you want CI publishing
  publish: null,
};
