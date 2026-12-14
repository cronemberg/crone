/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './src/**/*.{html,js,svelte,ts}',
        './src/routes/**/*.{svelte,ts}',
		'./src/routes/[[lang]]/**/*.{svelte,ts}' // Adicione esta linha para garantir
    ],
    theme: {
        extend: {}
    },
    plugins: [require('@tailwindcss/typography')]
};