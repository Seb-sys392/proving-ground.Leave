import World from '@/components/World';
export const metadata = { title: 'Fly' };
export default async function Page({ searchParams }) { const sp = await searchParams; return <World opts={{ mode: 'free', kind: 'plane', ride: sp?.plane || 'spitfire' }} title="Fly · piston aircraft" />; }
