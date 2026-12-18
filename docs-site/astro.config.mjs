import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// The wiki is published below the project website:
// https://hauserhome.app/docs/
// Internal links in Markdown must therefore start with /docs/
// (Astro does not add the base path to links written in Markdown).
export default defineConfig({
  site: 'https://hauserhome.app',
  base: '/docs',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Hauser guide',
      description: 'Set up Hauser with Apple Home or Home Assistant. Guides for rooms, everyday controls, installation and development.',
      logo: {
        light: '../app/public/brand/hauser-logo-light.svg',
        dark: '../app/public/brand/hauser-logo-dark.svg',
        alt: 'Hauser',
        replacesTitle: true,
      },
      favicon: '/favicon.png',
      customCss: ['./src/styles/custom.css'],
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/ralleur/hauser' },
      ],
      editLink: { baseUrl: 'https://github.com/ralleur/hauser/edit/main/docs-site/' },
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: 'Guide home', link: '/' },
        { label: 'Getting started', items: [
          { slug: 'getting-started/requirements' },
          { slug: 'getting-started/home-assistant-app' },
          { slug: 'getting-started/docker-compose' },
          { slug: 'getting-started/first-setup' },
          { slug: 'integrations/companion-app', label: 'iPhone & iPad app' },
          { slug: 'getting-started/phones-and-panels' },
          { slug: 'getting-started/updates-and-backups' },
          { slug: 'getting-started/agent-guided-setup', label: 'Optional AI-assisted setup' },
        ] },
        { label: 'About Hauser', collapsed: true, items: [{ autogenerate: { directory: 'overview' } }] },
        { label: 'Everyday use', collapsed: true, items: [{ autogenerate: { directory: 'using' } }] },
        { label: 'Connected services', collapsed: true, items: [
          { slug: 'integrations/home-assistant' },
          { slug: 'integrations/jellyfin' },
          { slug: 'integrations/openai' },
          { slug: 'integrations/paperless' },
          { slug: 'integrations/notion' },
          { slug: 'integrations/openstreetmap' },
          { slug: 'integrations/open-meteo' },
          { slug: 'integrations/remote-access' },
        ] },
        { label: 'Reference & help', collapsed: true, items: [{ autogenerate: { directory: 'reference' } }] },
        { label: 'For developers', collapsed: true, items: [{ autogenerate: { directory: 'developers' } }] },
        { label: 'Hauser website ↗', link: 'https://hauserhome.app/' },
        { label: 'Try the interactive room ↗', link: 'https://hauserhome.app/?lang=en#try' },
        { label: 'Explore all demo rooms ↗', link: 'https://hauserhome.app/demo/#image' },
      ],
    }),
  ],
});
