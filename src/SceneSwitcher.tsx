import { scene } from './configs';

const scenes = [
  { key: 'piperAssembly1', label: 'Scene 1 · Assembly', path: '' },
  { key: 'piperTable', label: 'Scene 2 · Green Table', path: 'scene2/' },
];

export function SceneSwitcher() {
  return (
    <nav className="scene-switcher" aria-label="Scene switcher">
      {scenes.map(({ key, label, path }) => (
        <a
          key={key}
          href={`${import.meta.env.BASE_URL}${path}`}
          aria-current={scene.key === key ? 'page' : undefined}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
