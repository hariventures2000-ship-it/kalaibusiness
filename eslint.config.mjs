import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The admin site and the driver portal are separate apps with their own checks.
    "admin/**",
    "driver/**",
    // The installable driver app shell (Capacitor), built with Android Studio and Xcode.
    "driver-app/**",
  ]),
]);

export default eslintConfig;
