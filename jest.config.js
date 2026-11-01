module.exports = {
  preset: "react-native",
  testMatch: ["**/__tests__/**/*.test.{js,jsx,ts,tsx}"],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-url-polyfill)/)",
  ],
};
