import Drive from '@/components/Drive';
export const metadata = { title: 'Drive' };
export default async function Page({ searchParams }) { const sp = await searchParams; return <Drive buildId={sp?.build || null} />; }
