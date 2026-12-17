import { Link } from 'react-router-dom';
import { LogoMark } from './Icon';

export default function Footer() {
  return (
    <footer className="border-t border-[var(--edge)] bg-[var(--paper-2)]">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-4 px-4 py-8 md:flex-row md:items-center md:px-10">
        <div className="flex items-center gap-2.5">
          <LogoMark size={22} />
          <p className="text-[13px] font-bold">
            Jellykit. <span className="font-medium text-[var(--ink-3)]">Nothing leaves your device.</span>
          </p>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[var(--ink-3)] md:ms-auto">
          <Link className="font-semibold hover:underline" to="/tools/">All 551 tools</Link>
          <span>·</span>
          <Link className="font-semibold hover:underline" to="/privacy/">Privacy</Link>
        </p>
      </div>
    </footer>
  );
}
