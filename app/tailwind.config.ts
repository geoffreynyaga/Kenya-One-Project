import tokens from "./src/design-tokens";

export default {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  // A tap must not leave a hover style stuck on a touch screen.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: tokens.colors,
      fontFamily: tokens.fontFamily,
      fontSize: tokens.fontSize,
      letterSpacing: tokens.letterSpacing,
      backgroundImage: tokens.backgroundImage,
      backgroundSize: tokens.backgroundSize,
      boxShadow: tokens.boxShadow,
    },
  },
  plugins: [],
};
