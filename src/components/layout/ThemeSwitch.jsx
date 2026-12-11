import { ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { IconMonitor, IconMoon, IconSun } from '../common/icons.jsx';
import { useAppTheme } from './theme.js';
import { t } from '../../i18n/en.js';

const OPTIONS = [
  { id: 'light', label: t.theme.light, Icon: IconSun },
  { id: 'dark', label: t.theme.dark, Icon: IconMoon },
  { id: 'system', label: t.theme.system, Icon: IconMonitor },
];

export default function ThemeSwitch({ size = 'sm' }) {
  const { theme, setTheme } = useAppTheme();
  return (
    <ToggleButtonGroup
      aria-label={t.theme.label}
      selectionMode="single"
      disallowEmptySelection
      size={size}
      selectedKeys={new Set([theme])}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next) setTheme(String(next));
      }}
    >
      {OPTIONS.map(({ id, label, Icon }, i) => (
        <ToggleButton key={id} id={id} isIconOnly aria-label={label} size={size}>
          {i > 0 && <ToggleButtonGroup.Separator />}
          <Icon />
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
