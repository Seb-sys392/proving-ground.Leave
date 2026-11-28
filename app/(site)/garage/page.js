import Garage from '@/components/Garage';
export const metadata = { title: 'Garage' };
export default async function Page({ searchParams }) { const sp = await searchParams; return <Garage initialId={sp?.build || null} />; }
