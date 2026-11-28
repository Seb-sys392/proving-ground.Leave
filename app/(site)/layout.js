import Nav from '@/components/Nav';

export default function SiteLayout({ children }) {
  return (
    <>
      <Nav />
      <main>{children}</main>
      <footer><div className="wrap">Proving Ground · physics: single-zone engine cycle, 7-DOF suspension rig, 6-DOF vehicle with Magic Formula tyres and bypass dampers.</div></footer>
    </>
  );
}
