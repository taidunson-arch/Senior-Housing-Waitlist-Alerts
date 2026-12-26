import { Link } from 'wouter';
import { StageHouse } from '@/components/house';

export default function NotFound() {
  return (
    <div className="shell flex flex-col items-start gap-5 py-20">
      <StageHouse stage="planned" className="size-24" />
      <h1 className="text-4xl">There is no page at this address</h1>
      <p className="text-lg">The housing alerts are safe and sound on the first page.</p>
      <Link href="/" className="btn btn-solid" data-testid="link-back-home">
        Back to the alerts
      </Link>
    </div>
  );
}
