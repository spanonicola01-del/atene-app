/** Tutti i valori arrivano dai token: niente colori o misure scritti a mano qui. */
module.exports = {
  presets: [require("@lex/shared/src/design/tailwind.preset.js")],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
};
