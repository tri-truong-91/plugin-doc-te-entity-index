import { defineConfig } from "tsup"

// Các package phải là singleton — không bundle, để host project inject
const SINGLETON_EXTERNALS = [
  "preact",
  "preact/hooks",
  "preact/jsx-runtime",
  "preact/compat",
  "@jackyzha0/quartz",
  "@jackyzha0/quartz/*",
  "vfile",
  "vfile/*",
  "unified",
  "@quartz-community/types",
  "@quartz-community/utils",
]

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  noExternal: [/.*/],       // bundle tất cả dependencies
  external: SINGLETON_EXTERNALS,
  sourcemap: false,
  treeshake: true,
})
