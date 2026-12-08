import eslintConfigPrettier from "eslint-config-prettier";
import expoConfig from "eslint-config-expo/flat.js";

const tsConfigEntry = expoConfig.find(
  (entry) => entry.plugins && "@typescript-eslint" in entry.plugins,
);

export default [
  {
    ignores: [".expo/**", "dist/**", "web-build/**", "node_modules/**", "expo-env.d.ts"],
  },
  ...expoConfig,
  {
    settings: {
      "import/resolver": {
        typescript: {
          project: "./tsconfig.json",
        },
        node: true,
      },
    },
  },
  ...(tsConfigEntry?.plugins
    ? [
        {
          files: ["**/*.ts", "**/*.tsx"],
          plugins: {
            "@typescript-eslint": tsConfigEntry.plugins["@typescript-eslint"],
          },
          rules: {
            "@typescript-eslint/no-explicit-any": "error",
          },
        },
      ]
    : []),
  eslintConfigPrettier,
];
