import { Config } from "@stencil/core";

export const config: Config = {
  namespace: "habitloop-component",
  outputTargets: [
    {
      type: "dist",
      esmLoaderPath: "../loader",
    },
    {
      type: "dist-custom-elements",
      customElementsExportBehavior: "single-export-module",
      externalRuntime: false,
    },
  ],
  testing: {
    browserHeadless: "shell",
  },
};
