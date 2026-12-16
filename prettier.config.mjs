export default {
  singleQuote: true,
  semi: false,
  plugins: ['prettier-plugin-tailwindcss'],
  tailwindStylesheet: './packages/ui/src/styles.css',
  tailwindFunctions: ['cn', 'cva'],
}
