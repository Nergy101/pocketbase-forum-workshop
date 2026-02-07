import PocketBase from 'pocketbase';
import { environment } from '../../environments/environment';

export const pb = new PocketBase(environment.pocketbaseUrl);
