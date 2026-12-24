# GenAI lab

Three small React demos that call Google Gemini. `src/main.jsx` chooses which one is shown.

- `AdaptiveExam.jsx`: an adaptive calculus exam followed by a teamwork report (shown by default)
- `App.jsx`: a voice assistant
- `ModelAI.jsx`: lists the models your key can use

## Run it

Requires Node.js 22.13 or newer.

1. `npm install`
2. Copy `.env.example` to `.env` and paste in your key from <https://aistudio.google.com/app/api-keys>
3. `npm run dev` (restart it whenever `.env` changes)

A brand-new key can return error 401 for about a minute.

## Keep your key safe

This version calls Gemini directly from the browser, so the key is part of the JavaScript that the browser downloads. Run it on localhost only. Do not deploy it, share `dist/`, or run `vite --host` on a shared network.

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
