# Arrg

Un gioco di pirati nel browser. Il repository contiene due versioni:

- `/` è la versione attuale, a griglia, in `src/`.
- `/v2/` è il prototipo della versione 2, in `v2/`: 3D isometrico a cubetti, installabile e giocabile offline.

```bash
npm install
npm run dev    # poi apri http://localhost:5173/v2/index.html
npm test       # regole di gioco della versione 2
npm run build && npm run preview   # serve per provare l'offline, su /v2/
```

## Come è divisa la versione 2

- `v2/src/sim`: le regole, senza grafica né browser. Navi, isole e nemici sono dati in `data.ts`.
- `v2/src/render`: la grafica. Legge lo stato e gli eventi del gioco, non decide nulla.
- `v2/src/ui`: comandi, pannelli e salvataggio. Le icone sono modellini di cubetti in `iconModels.ts`.
- `v2/sw.template.js`: diventa il service worker durante la build, con l'elenco esatto dei file.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default tseslint.config({
  extends: [
    // Remove ...tseslint.configs.recommended and replace with this
    ...tseslint.configs.recommendedTypeChecked,
    // Alternatively, use this for stricter rules
    ...tseslint.configs.strictTypeChecked,
    // Optionally, add this for stylistic rules
    ...tseslint.configs.stylisticTypeChecked,
  ],
  languageOptions: {
    // other options...
    parserOptions: {
      project: ['./tsconfig.node.json', './tsconfig.app.json'],
      tsconfigRootDir: import.meta.dirname,
    },
  },
})
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default tseslint.config({
  plugins: {
    // Add the react-x and react-dom plugins
    'react-x': reactX,
    'react-dom': reactDom,
  },
  rules: {
    // other rules...
    // Enable its recommended typescript rules
    ...reactX.configs['recommended-typescript'].rules,
    ...reactDom.configs.recommended.rules,
  },
})
```
