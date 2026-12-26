import type { AppNavigationItem, AppNavigationSection } from '@core/constants';

export type NavItemView = AppNavigationItem & { readonly active: boolean };
export type NavSectionView = Omit<AppNavigationSection, 'items'> & {
  readonly active: boolean;
  readonly items: readonly NavItemView[];
};

export function isActiveRoute(path: string, currentUrl: string): boolean {
  const url = currentUrl.split('?')[0];
  return url === path || url.startsWith(`${path}/`);
}

export function toSectionViews(sections: readonly AppNavigationSection[], currentUrl: string): readonly NavSectionView[] {
  return sections.map(section => {
    const items = section.items.map(item => ({ ...item, active: isActiveRoute(item.path, currentUrl) }));
    return { ...section, items, active: items.some(item => item.active) };
  });
}
