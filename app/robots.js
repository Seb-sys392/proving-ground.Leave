export default function robots() {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/account', '/auth/'] }], sitemap: 'https://proving-ground-eight-wheat.vercel.app/sitemap.xml' };
}
