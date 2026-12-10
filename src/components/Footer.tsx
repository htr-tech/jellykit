import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-[var(--edge)] bg-[var(--paper-2)] px-4 py-6 text-[12.5px] text-[var(--ink-3)]">
      <Link to="/tools/" className="font-semibold hover:underline">All tools</Link>
    </footer>
  );
}
