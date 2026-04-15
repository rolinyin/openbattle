import tseslint from "typescript-eslint";
import tsParser from "@typescript-eslint/parser";

export default [
  ...tseslint.configs.strict,
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
  },
  {
    ignores: ["node_modules/", "dist/", "*.config.mjs"],
  },
];
