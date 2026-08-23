export const CATEGORY_THEMES = {
  AI: {
    shape: 'neural',
    motion: 'pulse',
    glow: 'radial',
    particleColor: '#E9D5FF',
    accentGradient: 'linear-gradient(135deg, #A855F7 0%, #6366F1 100%)',
    borderRadius: '38px 38px 28px 28px',
    entityClass: 'ai-entity',
  },
  Data: {
    shape: 'crystal',
    motion: 'shimmer',
    glow: 'faceted',
    particleColor: '#67E8F9',
    accentGradient: 'linear-gradient(135deg, #22D3EE 0%, #6366F1 100%)',
    borderRadius: '24px',
    entityClass: 'data-entity',
  },
  Communication: {
    shape: 'signal',
    motion: 'propagate',
    glow: 'ripple',
    particleColor: '#F9A8D4',
    accentGradient: 'linear-gradient(135deg, #EC4899 0%, #A855F7 100%)',
    borderRadius: '999px 28px 28px 28px',
    entityClass: 'communication-entity',
  },
  Logic: {
    shape: 'branch',
    motion: 'split',
    glow: 'geometric',
    particleColor: '#86EFAC',
    accentGradient: 'linear-gradient(135deg, #22C55E 0%, #14B8A6 100%)',
    borderRadius: '18px 38px 18px 38px',
    entityClass: 'logic-entity',
  },
  Automation: {
    shape: 'portal',
    motion: 'rhythm',
    glow: 'mechanical',
    particleColor: '#A5B4FC',
    accentGradient: 'linear-gradient(135deg, #6366F1 0%, #3B82F6 100%)',
    borderRadius: '28px',
    entityClass: 'automation-entity',
  },
};

export const getCategoryTheme = (category) =>
  CATEGORY_THEMES[category] || CATEGORY_THEMES.Automation;
