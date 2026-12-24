import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["out", "dist", "node_modules", "test-results", "playwright-report"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ["src/renderer/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  {
    files: ["src/core/**/*.ts"],
    rules: {
      "no-control-regex": "off",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["electron", "react", "react-dom", "react/*", "konva", "**/main/*", "**/renderer/*"],
              message: "src/core must stay pure TypeScript.",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", "window", "document"],
    },
  },
);
