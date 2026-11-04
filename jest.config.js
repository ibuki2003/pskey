module.exports = {
  preset: "@react-native/jest-preset",
  testMatch: ["**/__tests__/**/*.test.{js,jsx,ts,tsx}"],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-dialog|react-native-url-polyfill)/)",
  ],
};
