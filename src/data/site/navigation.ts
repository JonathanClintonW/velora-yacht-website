export interface NavItem {
  href: string;
  label: string;
  description?: string;
}

export const PRIMARY_NAV: NavItem[] = [
  { href: '/yachts/', label: 'Collection', description: 'Six fictional VELORA concept yachts' },
  { href: '/showroom/', label: 'Showroom', description: 'Inspect every model in 3D' },
  { href: '/walkthrough/', label: 'Walkthrough', description: 'Explore interiors in first person' },
  { href: '/configurator/', label: 'Configurator', description: 'Design your yacht in real time' },
  { href: '/deck-plans/', label: 'Deck Plans', description: 'Interactive architectural plans' },
  { href: '/compare/', label: 'Compare', description: 'Up to three yachts side by side' },
];

export const STORY_NAV: NavItem[] = [
  { href: '/story/', label: 'Brand Story', description: 'The house, its founders and the ideas behind every line' },
  { href: '/craftsmanship/', label: 'Design & Craftsmanship', description: 'Materials, methods and makers' },
  { href: '/ownership/', label: 'Ownership', description: 'From first conversation to handover, and long after' },
  { href: '/charter/', label: 'Charter', description: 'A VELORA and her crew, by the week' },
];

export const EXPERIENCE_NAV: NavItem[] = [
  { href: '/sailing/', label: 'Virtual Sailing', description: 'Cruise aboard any model' },
  { href: '/photography/', label: 'Photo Studio', description: 'Compose cinematic images' },
  { href: '/finder/', label: 'Yacht Finder', description: 'Personalised recommendations' },
  { href: '/saved/', label: 'Saved', description: 'Favourites and saved designs' },
];

export const FOOTER_NAV: { title: string; items: NavItem[] }[] = [
  { title: 'Explore', items: [...PRIMARY_NAV] },
  { title: 'Experiences', items: EXPERIENCE_NAV },
  { title: 'VELORA', items: [...STORY_NAV, { href: '/contact/', label: 'Contact & Inquiry' }, { href: '/privacy/', label: 'Privacy Policy' }, { href: '/credits/', label: 'Credits & Licences' }] },
];
