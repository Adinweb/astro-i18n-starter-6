import { getViteConfig } from 'astro/config';
import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function resolveAstroProjectConfig() {
  const astroCfgFactory = getViteConfig({
    test: {
      name: 'astro',
      environment: 'node',
      include: ['src/**/*.astro.test.ts'],
    },
  });
  const resolved =
    typeof astroCfgFactory === 'function'
      ? await astroCfgFactory({ command: 'serve', mode: 'test' })
      : astroCfgFactory;

  return {
    plugins: resolved.plugins,
    resolve: {
      ...(resolved.resolve ?? {}),
      alias: {
        ...(typeof resolved.resolve?.alias === 'object' && !Array.isArray(resolved.resolve.alias)
          ? resolved.resolve.alias
          : {}),
        '@': path.resolve(__dirname, './src'),
        '@client': path.resolve(__dirname, './client'),
        '@scripts': path.resolve(__dirname, './scripts'),
      },
    },
    test: {
      ...(resolved.test ?? {}),
      name: 'astro',
      environment: 'node',
      include: ['src/**/*.astro.test.ts'],
    },
  };
}

export default defineConfig(async () => {
  const astroProject = await resolveAstroProjectConfig();

  return {
    test: {
      projects: [
        {
          resolve: {
            alias: {
              '@': path.resolve(__dirname, './src'),
              '@client': path.resolve(__dirname, './client'),
              'astro:content': path.resolve(__dirname, './src/test/astro-content-mock.ts'),
            },
          },
          test: {
            name: 'unit',
            environment: 'node',
            include: ['src/**/*.test.ts'],
            exclude: ['src/**/*.astro.test.ts', 'node_modules/**'],
          },
        },
        astroProject,
      ],
    },
  };
});
