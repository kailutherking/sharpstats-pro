// Oxlint owns general linting. Only rules that fill a verified gap belong here.
export default [
  { ignores: ["**/dist/**", "**/coverage/**", "backend/src/generated/**"] },
  {
    files: ["**/*.cjs"],
    rules: { "no-octal": "error" },
  },
];
