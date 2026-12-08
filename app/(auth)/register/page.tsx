import {redirect} from 'next/navigation';

// New workspaces are not self-service: an administrator creates accounts under Settings.
export default function RegisterPage(){redirect('/login')}
