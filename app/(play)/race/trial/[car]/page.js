import { notFound } from 'next/navigation';
import TimeTrial from '@/components/TimeTrial';
export const metadata = { title: 'Time trial' };
export default async function Page({ params, searchParams }) {
  const { car } = await params, sp = await searchParams;
  if (!['gt3', 'vy', 'tt', 'custom'].includes(car) || (car === 'custom' && !sp?.build)) notFound();
  return <TimeTrial car={car} buildId={sp?.build || null} ghostId={sp?.ghost ? Number(sp.ghost) : null} />;
}
