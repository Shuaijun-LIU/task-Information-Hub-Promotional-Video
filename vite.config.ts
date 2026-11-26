import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fixedPhysicsControlPlugin } from './scripts/fixedPhysicsControlPlugin.mjs';

export default defineConfig({
  plugins: [react(), fixedPhysicsControlPlugin()],
  optimizeDeps: { exclude: ['mujoco-react'] },
  resolve: {
    dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
    alias: Object.fromEntries(
      ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei']
        .map((name) => [name, path.resolve('node_modules', name)]),
    ),
  },
});
