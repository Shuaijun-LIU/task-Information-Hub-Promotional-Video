import { scene } from './configs';

const scenes = [
  { key: 'piperAssembly1', label: '场景 1 · 装配工作台', path: '' },
  { key: 'piperTable', label: '场景 2 · 墨绿方桌', path: 'scene2/' },
];

export function SceneSwitcher() {
  return (
    <nav className="scene-switcher" aria-label="场景切换">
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
