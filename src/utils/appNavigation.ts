import { withLocaleForNavigation } from '@acedatacloud/core/i18n';
import { withThemeForNavigation } from '@acedatacloud/core/theme';

/** Carry explicit visitor preferences when opening another product app. */
export function withAppPreferences(url: string): string {
  return withThemeForNavigation(withLocaleForNavigation(url));
}
