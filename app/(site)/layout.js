import Nav from '@/components/Nav';

export default function SiteLayout({ children }) {
  return (
    <>
      <Nav />
      <main>{children}</main>
      <footer><div className="wrap" style={{ display: 'grid', gap: 6 }}><span>Proving Ground · engine cycle and gas-turbine models, 7-DOF suspension rig, 6-DOF vehicle with Magic Formula tyres and bypass dampers, lean-balance motorcycles, 6-DOF aircraft with stability derivatives.</span><span>Vehicle names describe the real machines the models are based on; the models are approximations built from public data.</span></div></footer>
    </>
  );
}
