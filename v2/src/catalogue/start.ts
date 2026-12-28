import { ready } from './loaded'

void ready.then(() => import('./main'))
