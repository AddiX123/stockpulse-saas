import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <div className="text-center">
        <div className="text-5xl font-black text-brand-700">404</div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">That page is out of stock.</h1>
        <p className="mt-2 text-slate-600">The page you were looking for does not exist or has moved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="btn-primary">Back to home</Link>
          <Link to="/dashboard" className="btn-secondary">Go to dashboard</Link>
        </div>
      </div>
    </div>
  );
}
