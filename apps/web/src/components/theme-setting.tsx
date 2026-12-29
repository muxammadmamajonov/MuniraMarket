'use client';

import { useI18n } from '@/i18n/context';
import { THEME_CHOICES, saveThemeChoice, useThemeChoice } from '@/lib/theme-choice';
import { ContrastIcon } from './icons';
import { IconTile, SettingsStaticRow } from './profile/settings-list';

/**
 * Profile › Appearance: automatic, light or dark, switched in place. Real radio buttons under a
 * segmented control, so arrow keys and screen readers work as for any choice of one.
 */
export function ThemeSetting() {
  const { dict } = useI18n();
  const t = dict.account.theme;
  const choice = useThemeChoice();
  return (
    <SettingsStaticRow className="flex-wrap">
      <IconTile tone="muted">
        <ContrastIcon />
      </IconTile>
      <span id="profile-theme" className="min-w-0 flex-1 truncate text-[17px] leading-[22px]">
        {t.label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby="profile-theme"
        className="grid w-full grid-cols-3 gap-0.5 rounded-xl bg-foreground/[0.07] p-0.5"
      >
        {THEME_CHOICES.map((option) => (
          <label
            key={option}
            className="flex min-h-10 cursor-pointer items-center justify-center rounded-[10px] px-1 text-center text-sm font-medium text-muted-foreground transition-colors duration-150 has-checked:bg-background has-checked:font-semibold has-checked:text-foreground has-checked:shadow-[0_1px_3px_rgb(0_0_0/0.14)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="theme"
              value={option}
              checked={choice === option}
              onChange={() => saveThemeChoice(option)}
              data-testid={`theme-option-${option}`}
              className="sr-only"
            />
            {t[option]}
          </label>
        ))}
      </div>
    </SettingsStaticRow>
  );
}
