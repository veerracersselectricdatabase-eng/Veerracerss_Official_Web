import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Page Not Found',
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#070709] text-white flex items-center justify-center px-4 py-24">
      <div className="max-w-lg text-center space-y-6">
        <p className="text-racing-red font-mono text-xs uppercase tracking-[0.25em] font-bold">
          404 // OFF TRACK
        </p>
        <h1 className="font-display font-black text-4xl sm:text-6xl uppercase tracking-tight">
          Page Not Found
        </h1>
        <p className="text-white/60 text-sm sm:text-base font-light leading-relaxed">
          The page you are looking for has been moved or does not exist. Return to the VeerRacerss Electric paddock to explore our Formula Student EV fleet and team.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-racing-red hover:bg-racing-red/90 text-white px-6 py-3 text-xs font-mono uppercase tracking-widest font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            href="/cars"
            className="inline-flex items-center gap-2 border border-white/15 hover:border-racing-red text-white/80 hover:text-white px-6 py-3 text-xs font-mono uppercase tracking-widest font-bold transition-colors"
          >
            <span>Explore Fleet</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
