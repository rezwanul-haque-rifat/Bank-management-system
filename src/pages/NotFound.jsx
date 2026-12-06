import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Button } from '../components/UI.jsx';

export default function NotFound() {
  const { account } = useAuth();

  return (
    <div className="not-found">
      <div className="not-found-card">
        <span className="not-found-icon"><Compass size={30} /></span>
        <p className="page-eyebrow">404</p>
        <h1>Page not found</h1>
        <p>The page you are looking for has moved or no longer exists.</p>
        <Button as={Link} to={account ? '/dashboard' : '/'} icon={ArrowLeft}>
          {account ? 'Back to dashboard' : 'Back to sign in'}
        </Button>
      </div>
    </div>
  );
}
