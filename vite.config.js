import { defineConfig } from 'vite';

// O repositório é publicado em https://<usuario>.github.io/NEXUS/.
// A variável permite sobrescrever o prefixo caso o projeto passe a usar
// um domínio próprio ou a raiz https://<usuario>.github.io/.
export default defineConfig(({ command }) => ({
  base: process.env.PAGES_BASE || (command === 'build' ? '/NEXUS/' : '/'),
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
}));
