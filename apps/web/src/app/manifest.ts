import type { MetadataRoute } from 'next';

/** Name, colours and icons of the shop when it is added to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MuniraMarket',
    short_name: 'MuniraMarket',
    // The proxy sends `/` to the shopper's language.
    start_url: '/',
    display: 'standalone',
    background_color: '#f5f3ef',
    theme_color: '#a8121b',
    icons: [
      { src: '/brand/munira-app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/munira-app-icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
